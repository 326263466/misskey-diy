/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { Readable } from 'node:stream';
import Fastify from 'fastify';
import { beforeEach, describe, expect, test, vi } from 'vitest';
import { ApiCallService } from '@/server/api/ApiCallService.js';
import Logger from '@/logger.js';
import { envOption } from '@/env.js';
import { logManager } from '@/logging/logging-runtime.js';
import { PrettyConsoleBackend } from '@/logging/PrettyConsoleBackend.js';
import type { LogBackend } from '@/logging/LogBackend.js';
import type { LogRecord } from '@/logging/types.js';
import type { MiLocalUser } from '@/models/User.js';
import type { FastifyRequest } from 'fastify';

/** API失敗ログを確認するための最小Fastify応答を作成します。 */
function createReply() {
	return {
		code: vi.fn(),
		header: vi.fn(),
		send: vi.fn(),
	};
}

/** APIサービスの依存関係を最小限の仮実装へ差し替えます。 */
function createService() {
	const authenticateService = {
		authenticate: vi.fn().mockResolvedValue([null, null]),
	};
	const telemetryService = {
		startSpan: vi.fn((_name: string, callback: () => unknown) => callback()),
		captureMessage: vi.fn(),
	};
	const apiLoggerService = { logger: new Logger('api') };

	const service = new ApiCallService(
		{} as never,
		{} as never,
		{} as never,
		authenticateService as never,
		{} as never,
		{} as never,
		apiLoggerService as never,
		telemetryService as never,
	);
	return { service, telemetryService };
}

describe('ApiCallService structured error logging', () => {
	test('redacts API credentials and serializes the endpoint error', async () => {
		const write = vi.fn<LogBackend['write']>();
		logManager.setBackend({ write });
		const previousQuiet = envOption.quiet;
		envOption.quiet = false;
		const { service, telemetryService } = createService();
		try {
			const reply = createReply();
			const endpoint = {
				name: 'notes/show',
				meta: {},
				params: {},
				exec: vi.fn().mockRejectedValue(new TypeError('broken endpoint')),
			};
			const request = {
				method: 'POST',
				body: {
					i: 'native-token',
					password: 'password',
					options: { visible: true },
				},
				query: {},
				headers: {},
				ip: '127.0.0.1',
			};

			await service.handleRequest(endpoint as never, request as never, reply as never);

			const record = write.mock.calls[0][0] as LogRecord;
			expect(record).toMatchObject({
				eventName: 'api.endpoint.failed',
				attributes: {
					'api.endpoint': 'notes/show',
					'api.params': {
						i: '[REDACTED]',
						password: '[REDACTED]',
						options: { visible: true },
					},
				},
				error: { type: 'TypeError', message: 'broken endpoint' },
			});
			expect(record.attributes?.['error.id']).toEqual(expect.any(String));
			expect(telemetryService.captureMessage.mock.calls[0][1].extra).not.toHaveProperty('ps');
		} finally {
			service.dispose();
			envOption.quiet = previousQuiet;
			logManager.setBackend(new PrettyConsoleBackend({ output: () => undefined }));
		}
	});
});

describe('ApiCallService binary responses', () => {
	test('delivers exact bytes as a private download without content sniffing or caching', async () => {
		const { service } = createService();
		const server = Fastify();
		const original = Buffer.from([0, 255, 42, 128, 13, 10]);
		const endpoint = {
			name: 'binary-test',
			meta: { responseType: 'binary' },
			params: {},
			exec: vi.fn().mockResolvedValue(Readable.from(original)),
		};
		server.post('/evidence', async (request, reply) => {
			await service.handleRequest(endpoint as never, request as never, reply);
			return reply;
		});
		try {
			const response = await server.inject({ method: 'POST', url: '/evidence', payload: {} });
			expect(response.statusCode).toBe(200);
			expect(response.rawPayload).toEqual(original);
			expect(response.headers).toMatchObject({
				'content-type': 'application/octet-stream',
				'content-disposition': 'attachment',
				'cache-control': 'private, no-store',
				'x-content-type-options': 'nosniff',
			});
		} finally {
			await server.close();
			service.dispose();
		}
	});

	test('keeps binary endpoint authentication failures as JSON errors', async () => {
		const { service } = createService();
		const server = Fastify();
		const endpoint = {
			name: 'binary-test',
			meta: { responseType: 'binary', requireCredential: true, kind: 'read:admin:abuse-user-reports' },
			params: {},
			exec: vi.fn(),
		};
		server.post('/evidence', async (request, reply) => {
			await service.handleRequest(endpoint as never, request as never, reply);
			return reply;
		});
		try {
			const response = await server.inject({ method: 'POST', url: '/evidence', payload: {} });
			expect(response.statusCode).toBe(401);
			expect(response.json()).toMatchObject({ error: { code: 'CREDENTIAL_REQUIRED' } });
			expect(response.headers['content-type']).toContain('application/json');
			expect(response.headers['content-disposition']).toBeUndefined();
			expect(endpoint.exec).not.toHaveBeenCalled();
		} finally {
			await server.close();
			service.dispose();
		}
	});
});

describe('ApiCallService IP logging', () => {
	const values = vi.fn();
	let service: ApiCallService;
	let histories: Map<string, Set<string>>;

	function logIp(userId: string, ip: string) {
		service['logIp']({ ip } as FastifyRequest, { id: userId } as MiLocalUser);
	}

	function insertedIps() {
		return values.mock.calls.map(([value]) => `${value.userId}/${value.ip}`);
	}

	beforeEach(() => {
		values.mockReset();
		histories = new Map();
		const queryBuilder = {
			insert: () => queryBuilder,
			values: (value: unknown) => {
				values(value);
				return queryBuilder;
			},
			orIgnore: () => queryBuilder,
			execute: () => Promise.resolve(),
		};
		service = Object.assign(Object.create(ApiCallService.prototype) as ApiCallService, {
			meta: { enableIpLogging: true },
			userIpHistories: histories,
			userIpsRepository: { createQueryBuilder: () => queryBuilder },
		});
	});

	test('records each IP of a user only once while it is remembered', () => {
		logIp('alice', '192.0.2.1');
		logIp('alice', '192.0.2.1');
		logIp('alice', '192.0.2.2');

		expect(insertedIps()).toEqual(['alice/192.0.2.1', 'alice/192.0.2.2']);
	});

	test('does nothing when IP logging is disabled', () => {
		Object.assign(service, { meta: { enableIpLogging: false } });

		logIp('alice', '192.0.2.1');

		expect(values).not.toHaveBeenCalled();
		expect(histories.size).toBe(0);
	});

	test('remembers at most 32 IPs per user, forgetting the oldest first', () => {
		for (let i = 0; i < 33; i++) logIp('alice', `192.0.2.${i}`);

		expect(histories.get('alice')!.size).toBe(32);
		expect(histories.get('alice')!.has('192.0.2.0')).toBe(false);

		// 忘れたIPは再度INSERTされる (ユニーク制約とorIgnoreにより記録内容は変わらない)
		logIp('alice', '192.0.2.0');
		expect(insertedIps().filter(x => x === 'alice/192.0.2.0')).toHaveLength(2);
	});

	test('remembers at most 20000 users, forgetting the oldest first', () => {
		for (let i = 0; i < 20_001; i++) logIp(`user-${i}`, '192.0.2.1');

		expect(histories.size).toBe(20_000);
		expect(histories.has('user-0')).toBe(false);
		expect(histories.has('user-20000')).toBe(true);
	});
});

describe('ApiCallService multipart requests', () => {
	function mockFile() {
		return {
			filename: 'sample.txt',
			file: Readable.from(Buffer.from('sample')),
			fields: {} as Record<string, { type: 'field'; value: string; valueTruncated?: boolean; fieldnameTruncated?: boolean }>,
		};
	}

	async function upload(files: () => AsyncIterableIterator<ReturnType<typeof mockFile>>) {
		const { service } = createService();
		const endpoint = { name: 'drive/files/create', meta: {}, exec: vi.fn() };
		const call = vi.fn().mockResolvedValue({ ok: true });
		Object.defineProperty(service, 'call', { value: call });
		const request = { files, headers: {} };
		const reply = createReply();
		try {
			await service.handleMultipartRequest(endpoint as never, request as never, reply as never);
			return { reply, call, endpoint, request };
		} finally {
			service.dispose();
		}
	}

	test('collects fields before and after the file', async () => {
		const { reply, call, endpoint, request } = await upload(async function* () {
			const part = mockFile();
			part.fields.name = { type: 'field', value: 'sample.txt' };
			yield part;
			part.fields.comment = { type: 'field', value: 'hello' };
		});
		expect(call).toHaveBeenCalledWith(endpoint, null, null, { name: 'sample.txt', comment: 'hello' }, expect.anything(), request);
		expect(reply.send).toHaveBeenCalledWith({ ok: true });
	});

	test.each(['FST_PARTS_LIMIT', 'FST_FIELDS_LIMIT', 'FST_FILES_LIMIT'])('honors parser rejection %s', async code => {
		const { reply, call } = await upload(async function* () {
			yield mockFile();
			throw Object.assign(new Error('Parser limit'), { code });
		});
		expect(reply.code).toHaveBeenCalledWith(413);
		expect(call).not.toHaveBeenCalled();
	});

	test.each(['fieldnameTruncated', 'valueTruncated'])('rejects fields marked %s', async flag => {
		const { reply, call } = await upload(async function* () {
			const part = mockFile();
			part.fields.name = { type: 'field', value: 'sample', [flag]: true };
			yield part;
		});
		expect(reply.code).toHaveBeenCalledWith(413);
		expect(call).not.toHaveBeenCalled();
	});

	test('requires a file', async () => {
		const { reply, call } = await upload(() => Readable.from([])[Symbol.asyncIterator]());
		expect(reply.code).toHaveBeenCalledWith(400);
		expect(call).not.toHaveBeenCalled();
	});

	test('accepts only one file', async () => {
		const { reply, call } = await upload(async function* () {
			yield mockFile();
			yield mockFile();
		});
		expect(reply.code).toHaveBeenCalledWith(413);
		expect(call).not.toHaveBeenCalled();
	});
});

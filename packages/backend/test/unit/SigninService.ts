/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { describe, expect, test, vi } from 'vitest';
import { SigninService } from '@/server/api/SigninService.js';

const chrome = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/129.0.0.0 Safari/537.36';

function setup(history: { ip: string; userAgent: string | null }[]) {
	const signins = {
		query: vi.fn().mockResolvedValue(history),
		insertOne: vi.fn(async (record: Record<string, unknown>) => record),
	};
	const profiles = { findOneByOrFail: vi.fn().mockResolvedValue({ email: 'user@example.com', emailVerified: true }) };
	const notifications = { createLoginNotification: vi.fn().mockResolvedValue(null) };
	const email = { sendEmail: vi.fn().mockResolvedValue(undefined) };
	const events = { publishMainStream: vi.fn() };
	const packer = { pack: vi.fn().mockResolvedValue({}) };
	const logger = { error: vi.fn(), warn: vi.fn() };
	const service = new SigninService(
		{ url: 'https://example.com' } as never,
		signins as never,
		profiles as never,
		packer as never,
		email as never,
		notifications as never,
		{ gen: () => 'signin-id' } as never,
		events as never,
		{ getLogger: () => logger } as never,
	);
	const signin = async (ip: string) => {
		const reply = { code: vi.fn() };
		const response = service.signin({ ip, headers: { 'user-agent': chrome } } as never, reply as never, { id: 'user', token: 'token' } as never);
		expect(reply.code).toHaveBeenCalledWith(200);
		expect(response).toMatchObject({ finished: true, id: 'user', i: 'token' });
		await new Promise(resolve => setImmediate(resolve));
	};
	return { signins, notifications, email, profiles, events, packer, logger, signin };
}

describe('SigninService', () => {
	test('先读取历史再写入本次记录，熟悉的设备和网络不提醒', async () => {
		const { signins, notifications, email, signin } = setup([{ ip: '203.0.113.24', userAgent: chrome }]);
		await signin('203.0.200.1');
		expect(signins.query.mock.invocationCallOrder[0]).toBeLessThan(signins.insertOne.mock.invocationCallOrder[0]);
		expect(notifications.createLoginNotification).not.toHaveBeenCalled();
		expect(email.sendEmail).not.toHaveBeenCalled();
	});

	test('首次登录不提醒', async () => {
		const { notifications, email, signin } = setup([]);
		await signin('203.0.113.24');
		expect(notifications.createLoginNotification).not.toHaveBeenCalled();
		expect(email.sendEmail).not.toHaveBeenCalled();
	});

	test('陌生网络登录时发通知和邮件，并带上规范化的 IP', async () => {
		const { notifications, email, signin } = setup([{ ip: '203.0.113.24', userAgent: chrome }]);
		await signin('::ffff:198.51.100.7');
		expect(notifications.createLoginNotification).toHaveBeenCalledExactlyOnceWith('user', {
			ip: '198.51.100.7', userAgent: chrome, newNetwork: true, newDevice: false,
		});
		expect(email.sendEmail).toHaveBeenCalledOnce();
		const text = email.sendEmail.mock.calls[0][3];
		expect(text).toContain('198.51.100.7');
		expect(text).toContain('Chrome 129 · Windows');
		expect(text).not.toContain(chrome);
	});

	test('历史读取失败仍保存成功登录，不根据缺失历史发送风险提醒', async () => {
		const { signins, notifications, email, events, logger, signin } = setup([]);
		const error = new Error('history unavailable');
		signins.query.mockRejectedValueOnce(error);
		await signin('198.51.100.7');
		expect(signins.insertOne).toHaveBeenCalledWith(expect.objectContaining({ userId: 'user', success: true }));
		expect(events.publishMainStream).toHaveBeenCalledOnce();
		expect(notifications.createLoginNotification).not.toHaveBeenCalled();
		expect(email.sendEmail).not.toHaveBeenCalled();
		expect(logger.warn).toHaveBeenCalledWith(expect.objectContaining({ eventName: 'signin.history_failed', error }));
		expect(logger.error).not.toHaveBeenCalled();
	});

	test('本次审计写入失败由后台入口捕获，登录响应仍已完成', async () => {
		const { signins, events, logger, signin } = setup([]);
		const error = new Error('insert unavailable');
		signins.insertOne.mockRejectedValueOnce(error);
		await signin('198.51.100.7');
		expect(events.publishMainStream).not.toHaveBeenCalled();
		expect(logger.error).toHaveBeenCalledWith(expect.objectContaining({ eventName: 'signin.audit_failed', error }));
	});

	test('打包事件失败不阻止已有审计后的风险提醒', async () => {
		const { signins, notifications, email, packer, logger, signin } = setup([{ ip: '203.0.113.24', userAgent: chrome }]);
		const error = new Error('packing unavailable');
		packer.pack.mockRejectedValueOnce(error);
		await signin('198.51.100.7');
		expect(signins.insertOne).toHaveBeenCalledOnce();
		expect(notifications.createLoginNotification).toHaveBeenCalledOnce();
		expect(email.sendEmail).toHaveBeenCalledOnce();
		expect(logger.warn).toHaveBeenCalledWith(expect.objectContaining({ eventName: 'signin.stream_failed', error }));
	});

	test('登录通知存储拒绝会被捕获，邮件提醒仍可发送', async () => {
		const { notifications, email, logger, signin } = setup([{ ip: '203.0.113.24', userAgent: chrome }]);
		const error = new Error('notification unavailable');
		notifications.createLoginNotification.mockRejectedValueOnce(error);
		await signin('198.51.100.7');
		expect(email.sendEmail).toHaveBeenCalledOnce();
		expect(logger.warn).toHaveBeenCalledWith(expect.objectContaining({ eventName: 'signin.notification_failed', error }));
		expect(logger.error).not.toHaveBeenCalled();
	});

	test('邮件拒绝由后台入口捕获且审计记录已保存', async () => {
		const { signins, email, logger, signin } = setup([{ ip: '203.0.113.24', userAgent: chrome }]);
		const error = new Error('email unavailable');
		email.sendEmail.mockRejectedValueOnce(error);
		await signin('198.51.100.7');
		expect(signins.insertOne).toHaveBeenCalledOnce();
		expect(logger.error).toHaveBeenCalledWith(expect.objectContaining({ eventName: 'signin.audit_failed', error }));
	});
});

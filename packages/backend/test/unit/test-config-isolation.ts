/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';

const fixture = vi.hoisted(() => ({ testConfig: true, database: 'test-isolated', options: {} as Record<string, unknown>, reads: [] as string[] }));
vi.mock('node:fs', async importOriginal => {
	const actual = await importOriginal<typeof import('node:fs')>();
	return {
		...actual,
		readFileSync: (path: string, ...args: unknown[]) => {
			if (path.endsWith('.yml')) {
				fixture.reads.push(path);
				if (path.endsWith('test.yml') && !fixture.testConfig) throw new Error('Test configuration file not found');
				return JSON.stringify({ url: 'http://localhost:61812', db: { db: path.endsWith('default.yml') ? 'development' : fixture.database }, redis: {}, ...fixture.options });
			}
			return Reflect.apply(actual.readFileSync, actual, [path, ...args]);
		},
	};
});

beforeEach(() => {
	vi.resetModules();
	vi.stubEnv('MISSKEY_CONFIG_YML', '');
	fixture.testConfig = true;
	fixture.database = 'test-isolated';
	fixture.options = {};
	fixture.reads = [];
});
afterEach(() => vi.unstubAllEnvs());

describe('test configuration isolation', () => {
	test('test runtime never reads the development configuration', async () => {
		vi.stubEnv('NODE_ENV', 'test');
		const { loadConfig } = await import('@/config.js');
		expect(loadConfig().db.db).toBe('test-isolated');
		expect(fixture.reads).toHaveLength(1);
		expect(fixture.reads[0]).toMatch(/[\\/]\.config[\\/]test\.yml$/);
	});

	test('missing test configuration fails closed instead of falling back to development', async () => {
		vi.stubEnv('NODE_ENV', 'test');
		fixture.testConfig = false;
		const { loadConfig } = await import('@/config.js');
		expect(() => loadConfig()).toThrow('Test configuration file not found');
		expect(fixture.reads).toHaveLength(1);
		expect(fixture.reads[0]).toMatch(/[\\/]\.config[\\/]test\.yml$/);
	});

	test('an explicit YAML configuration retains precedence in the test runtime', async () => {
		vi.stubEnv('NODE_ENV', 'test');
		vi.stubEnv('MISSKEY_CONFIG_YML', 'federation.test.yml');
		const { loadConfig } = await import('@/config.js');
		expect(loadConfig().db.db).toBe('test-isolated');
		expect(fixture.reads).toHaveLength(1);
		expect(fixture.reads[0]).toMatch(/[\\/]\.config[\\/]federation\.test\.yml$/);
	});

	test('ordinary runtime retains its existing configuration path', async () => {
		vi.stubEnv('NODE_ENV', 'production');
		const { loadConfig } = await import('@/config.js');
		expect(loadConfig().db.db).toBe('development');
		expect(fixture.reads).toHaveLength(1);
		expect(fixture.reads[0]).toMatch(/[\\/]\.config[\\/]default\.yml$/);
	});

	test.each(['misskey', 'latest'])('database reset refuses %s before opening a connection', async database => {
		vi.stubEnv('NODE_ENV', 'test');
		fixture.database = database;
		const { initTestDb } = await import('../utils.js');
		await expect(initTestDb()).rejects.toThrow('not explicitly named for testing');
	});

	test('SDK configuration loading does not change the next test runtime configuration', async () => {
		vi.stubEnv('NODE_ENV', 'production');
		const production = await import('@/config.js');
		expect(production.loadConfig().db.db).toBe('development');
		vi.resetModules();
		vi.stubEnv('NODE_ENV', 'test');
		const testing = await import('@/config.js');
		expect(testing.loadConfig().db.db).toBe('test-isolated');
		expect(fixture.reads).toHaveLength(2);
		expect(fixture.reads[0]).toMatch(/[\\/]\.config[\\/]default\.yml$/);
		expect(fixture.reads[1]).toMatch(/[\\/]\.config[\\/]test\.yml$/);
	});
});

describe('job concurrency configuration', () => {
	test.each(['deliverJobConcurrency', 'inboxJobConcurrency', 'relationshipJobConcurrency'])('rejects invalid %s before creating queue workers', async key => {
		const { loadConfig } = await import('@/config.js');
		for (const value of [0, -1, '2', 'invalid']) {
			fixture.options = { [key]: value };
			expect(() => loadConfig()).toThrow(`${key}=${JSON.stringify(value)} is invalid`);
		}
	});

	test('retains unspecified defaults and valid positive concurrency values', async () => {
		const { loadConfig } = await import('@/config.js');
		expect(loadConfig().deliverJobConcurrency).toBeUndefined();
		fixture.options = { deliverJobConcurrency: 1, inboxJobConcurrency: 2, relationshipJobConcurrency: 3 };
		expect(loadConfig()).toMatchObject(fixture.options);
	});
});

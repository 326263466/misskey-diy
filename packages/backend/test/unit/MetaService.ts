/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

process.env.NODE_ENV = 'test';

import { afterAll, beforeAll, describe, test, expect, vi } from 'vitest';
import { Test } from '@nestjs/testing';
import { GlobalModule } from '@/GlobalModule.js';
import { DI } from '@/di-symbols.js';
import { MetaService } from '@/core/MetaService.js';
import { CoreModule } from '@/core/CoreModule.js';
import { MiMeta } from '@/models/Meta.js';
import { MiPage } from '@/models/Page.js';
import UpdateMeta from '@/server/api/endpoints/admin/update-meta.js';
import type { MiLocalUser } from '@/models/User.js';
import type { TestingModule } from '@nestjs/testing';
import type { DataSource, EntityManager, FindOperator } from 'typeorm';

describe('MetaService', () => {
	let app: TestingModule;
	let metaService: MetaService;

	beforeAll(async () => {
		app = await Test.createTestingModule({
			imports: [
				GlobalModule,
				CoreModule,
			],
		}).compile();

		app.enableShutdownHooks();

		metaService = app.get<MetaService>(MetaService, { strict: false });

		// Make it cached
		await metaService.fetch();
	});

	afterAll(async () => {
		await app.close();
	});

	test('fetch (cache)', async () => {
		const db = app.get<DataSource>(DI.db);
		const spy = vi.spyOn(db, 'transaction');

		const result = await metaService.fetch();

		expect(result.id).toBe('x');
		expect(spy).toHaveBeenCalledTimes(0);
	});

	test('fetch (force)', async () => {
		const db = app.get<DataSource>(DI.db);
		const spy = vi.spyOn(db, 'transaction');

		const result = await metaService.fetch(true);

		expect(result.id).toBe('x');
		expect(spy).toHaveBeenCalledTimes(1);
	});
});

function categoryFixture() {
	const original = [{ id: 'category-one', name: '分类一' }, { id: 'category-two', name: '分类二' }];
	let current = { id: 'x', name: 'original', articleCategories: structuredClone(original), articleTags: [], hiddenTags: [] } as unknown as MiMeta;
	let pages = [{ id: 'page-one', articleCategoryId: 'category-one' as string | null }, { id: 'page-two', articleCategoryId: 'category-two' as string | null }];
	const managers: { findOne: ReturnType<typeof vi.fn>; update: ReturnType<typeof vi.fn> }[] = [];
	let queue: Promise<unknown> = Promise.resolve();
	const db = {
		transaction: vi.fn((callback: (manager: EntityManager) => Promise<unknown>) => {
			// 每笔事务从前一次提交后读取，失败时不提交配置或 Page 关联。
			const transaction = queue.then(async () => {
				const draft = structuredClone(current);
				const draftPages = structuredClone(pages);
				const manager = {
					findOne: vi.fn(async () => structuredClone(draft)),
					find: vi.fn(async () => [structuredClone(draft)]),
					update: vi.fn(async (entity: unknown, where: unknown, patch: Partial<MiMeta> | Partial<MiPage>) => {
						if (entity === MiMeta) Object.assign(draft, structuredClone(patch));
						else if (entity === MiPage) {
							const ids = (where as { articleCategoryId: FindOperator<string[]> }).articleCategoryId.value;
							for (const page of draftPages) if (page.articleCategoryId != null && ids.includes(page.articleCategoryId)) Object.assign(page, patch);
						} else throw new Error('Unexpected transaction write');
					}),
				};
				managers.push(manager);
				const result = await callback(manager as unknown as EntityManager);
				current = draft;
				pages = draftPages;
				return result;
			});
			queue = transaction.catch(() => {});
			return transaction;
		}),
	};
	const events = { publishInternalEvent: vi.fn() };
	const service = new MetaService({ on: vi.fn(), off: vi.fn() } as never, db as never, {} as never, {} as never, events as never, {} as never);
	return { service, original, managers, events, current: () => structuredClone(current), pages: () => structuredClone(pages) };
}

describe('article category snapshot writes', () => {
	test('two writes based on the same snapshot commit only the first and preserve the other category and Page links', async () => {
		const fixture = categoryFixture();
		const accepted = [{ id: 'category-one', name: '管理员一' }];
		const results = await Promise.allSettled([
			fixture.service.update({ articleCategories: accepted, name: 'first' }, fixture.original),
			fixture.service.update({ articleCategories: [{ id: 'category-two', name: '管理员二' }], name: 'stale' }, fixture.original),
		]);
		expect(results[0].status).toBe('fulfilled');
		expect(results[1]).toMatchObject({ status: 'rejected', reason: expect.any(MetaService.ArticleCategoriesConflictError) });
		expect(fixture.current()).toMatchObject({ articleCategories: accepted, name: 'first' });
		expect(fixture.pages()).toEqual([{ id: 'page-one', articleCategoryId: 'category-one' }, { id: 'page-two', articleCategoryId: null }]);
		const locked = fixture.managers.filter(manager => manager.findOne.mock.calls.length > 0);
		expect(locked).toHaveLength(2);
		for (const manager of locked) expect(manager.findOne).toHaveBeenCalledWith(MiMeta, expect.objectContaining({ lock: { mode: 'pessimistic_write' } }));
		expect(locked[1].update).not.toHaveBeenCalled();
		expect(fixture.events.publishInternalEvent).toHaveBeenCalledOnce();
		fixture.service.dispose();
	});

	test.each(['name', 'order', 'id', 'missing'] as const)('a mismatched %s snapshot rejects before any metadata or Page update', async mismatch => {
		const fixture = categoryFixture();
		let expected: MiMeta['articleCategories'] | undefined = structuredClone(fixture.original);
		if (mismatch === 'name') expected[0].name = '旧名称';
		if (mismatch === 'order') expected.reverse();
		if (mismatch === 'id') expected[0].id = 'removed-category';
		if (mismatch === 'missing') expected = undefined;
		await expect(fixture.service.update({ articleCategories: [], name: 'stale' }, expected)).rejects.toBeInstanceOf(MetaService.ArticleCategoriesConflictError);
		for (const manager of fixture.managers) expect(manager.update).not.toHaveBeenCalled();
		expect(fixture.current()).toMatchObject({ articleCategories: fixture.original, name: 'original' });
		expect(fixture.pages()).toEqual([{ id: 'page-one', articleCategoryId: 'category-one' }, { id: 'page-two', articleCategoryId: 'category-two' }]);
		expect(fixture.events.publishInternalEvent).not.toHaveBeenCalled();
		fixture.service.dispose();
	});

	test('the endpoint requires a snapshot only for category writes and never starts a write when it is missing', async () => {
		const service = { fetch: vi.fn().mockResolvedValue({}), update: vi.fn().mockResolvedValue({}) };
		const log = { log: vi.fn() };
		const endpoint = new UpdateMeta({} as MiMeta, service as never, log as never);
		const account = { id: 'admin' } as MiLocalUser;
		await expect(endpoint.exec({ articleCategories: [], name: 'stale' }, account, null)).rejects.toMatchObject({ code: 'INVALID_PARAM' });
		expect(service.fetch).not.toHaveBeenCalled();
		expect(service.update).not.toHaveBeenCalled();
		await endpoint.exec({ name: 'ordinary setting' }, account, null);
		expect(service.update).toHaveBeenCalledExactlyOnceWith({ name: 'ordinary setting' }, undefined);
	});

	test('the endpoint passes the original snapshot separately and maps conflicts without logging success', async () => {
		const service = { fetch: vi.fn().mockResolvedValue({}), update: vi.fn().mockRejectedValue(new MetaService.ArticleCategoriesConflictError()) };
		const log = { log: vi.fn() };
		const endpoint = new UpdateMeta({} as MiMeta, service as never, log as never);
		const expected = [{ id: 'category-one', name: ' 历史分类 ' }];
		await expect(endpoint.exec({ articleCategories: [{ id: 'category-one', name: ' 新分类 ' }], expectedArticleCategories: expected }, { id: 'admin' } as MiLocalUser, null)).rejects.toMatchObject({ code: 'ARTICLE_CATEGORIES_CONFLICT', httpStatusCode: 409 });
		expect(service.update).toHaveBeenCalledExactlyOnceWith({ articleCategories: [{ id: 'category-one', name: '新分类' }] }, expected);
		expect(service.fetch).toHaveBeenCalledOnce();
		expect(log.log).not.toHaveBeenCalled();
	});
});

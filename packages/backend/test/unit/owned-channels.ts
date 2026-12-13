/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { expect, test, vi } from 'vitest';
import OwnedChannels from '@/server/api/endpoints/channels/owned.js';

function endpoint() {
	const channels = [
		{ id: 'c4', userId: 'alice', isArchived: true },
		{ id: 'c3', userId: 'bob', isArchived: true },
		{ id: 'c2', userId: 'alice', isArchived: true },
		{ id: 'c1', userId: 'alice', isArchived: false },
	];
	const query = {
		conditions: [] as Record<string, unknown>[],
		count: 20,
		offset: 0,
		andWhere(condition: Record<string, unknown>) { this.conditions.push(condition); return this; },
		orderBy() { return this; },
		clone() { return this; },
		skip(offset: number) { this.offset = offset; return this; },
		take(count: number) { this.count = count; return this; },
		matching() { return channels.filter(channel => this.conditions.every(condition => Object.entries(condition).every(([key, value]) => channel[key as keyof typeof channel] === value))); },
		async getCount() { return this.matching().length; },
		async getMany() {
			return this.matching().slice(this.offset, this.offset + this.count);
		},
	};
	const instance = new OwnedChannels(
		{ createQueryBuilder: () => query } as never,
		{ packMany: vi.fn(async values => values) } as never,
		{} as never,
	);
	return instance;
}

test('owned channels defaults to unarchived and only returns the current owner', async () => {
	const result = await endpoint().exec({}, { id: 'alice' } as never, null);
	expect(result.items.map((item: { id: string }) => item.id)).toEqual(['c1']);
	expect(result).toMatchObject({ total: 1, page: 1, pageSize: 20 });
});

test('archived owned channels remain discoverable with owner-scoped pagination', async () => {
	const first = await endpoint().exec({ isArchived: true, page: 1, pageSize: 1 }, { id: 'alice' } as never, null);
	expect(first.items.map((item: { id: string }) => item.id)).toEqual(['c4']);
	expect(first).toMatchObject({ total: 2, page: 1, pageSize: 1 });
	const second = await endpoint().exec({ isArchived: true, page: 2, pageSize: 1 }, { id: 'alice' } as never, null);
	expect(second.items.map((item: { id: string }) => item.id)).toEqual(['c2']);
	expect(second).toMatchObject({ total: 2, page: 2, pageSize: 1 });
});

test('includeArchived returns both active and archived channels for the current owner', async () => {
	const result = await endpoint().exec({ includeArchived: true }, { id: 'alice' } as never, null);
	expect(result.items.map((item: { id: string }) => item.id)).toEqual(['c4', 'c2', 'c1']);
	expect(result).toMatchObject({ total: 3, page: 1, pageSize: 20 });
});

test('rejects non-boolean archive filters', async () => {
	await expect(endpoint().exec({ isArchived: 'true' }, { id: 'alice' } as never, null)).rejects.toMatchObject({ code: 'INVALID_PARAM' });
});

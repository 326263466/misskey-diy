/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { DataSource } from 'typeorm';
import { describe, expect, test, vi } from 'vitest';
import AdminAdListEndpoint from '@/server/api/endpoints/admin/ad/list.js';

function createEndpoint() {
	const dataSource = new DataSource({ type: 'postgres', entities: [] });
	const query = dataSource.createQueryBuilder().select('ad.*').from('ad', 'ad');
	vi.spyOn(query, 'getMany').mockResolvedValue([]);
	const clone = query.clone.bind(query);
	vi.spyOn(query, 'clone').mockImplementation(() => {
		const countQuery = clone();
		vi.spyOn(countQuery, 'getCount').mockResolvedValue(100);
		return countQuery;
	});

	const repository = { createQueryBuilder: vi.fn(() => query) };
	const endpoint = new AdminAdListEndpoint(repository as never);

	return { endpoint, query, repository };
}

describe('admin/ad/list publishing filter', () => {
	test.each([
		[1, 10, 0],
		[2, 10, 10],
		[3, 20, 40],
	] as const)('keeps publishing filters when paging to page %s with %s items', async (page, pageSize, offset) => {
		const { endpoint, query } = createEndpoint();

		const result = await endpoint.exec({ page, pageSize, publishing: false }, { id: 'moderator' } as never, null);

		const sql = query.getQuery();
		expect(sql).toMatch(/WHERE \(ad\.expiresAt <= :now OR ad\.startsAt > :now\)/);
		expect(query.getParameters()).toMatchObject({ now: expect.any(Date) });
		expect(query.expressionMap.offset).toBe(offset);
		expect(query.expressionMap.limit).toBe(pageSize);
		expect(result).toEqual({ items: [], total: 100, page, pageSize });
	});
});

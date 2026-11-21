/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import type { ObjectLiteral, SelectQueryBuilder } from 'typeorm';
import type { IdService } from '@/core/IdService.js';

export const paginationControlParams = {
	sort: { type: 'string', enum: ['newest', 'oldest'], default: 'newest' },
	date: { type: 'integer', minimum: 0 },
} as const;

export function applyPaginationControls<T extends ObjectLiteral>(
	query: SelectQueryBuilder<T>,
	params: { sort: 'newest' | 'oldest'; date?: number },
	idService: IdService,
	column = 'id',
): SelectQueryBuilder<T> {
	if (params.date != null) {
		// date 为本地所选日期的次日零点，排序方向不改变排他截止范围。
		query.andWhere(`${query.alias}.${column} < :paginationDateId`, { paginationDateId: idService.getTimeBoundary(params.date) });
	}
	return query.orderBy(`${query.alias}.${column}`, params.sort === 'oldest' ? 'ASC' : 'DESC');
}

export async function paginateQuery<T extends ObjectLiteral>(query: SelectQueryBuilder<T>, params: { page: number; pageSize: number }) {
	const total = await query.clone().getCount();
	const page = Math.min(params.page, Math.max(1, Math.ceil(total / params.pageSize)));
	const items = await query.skip((page - 1) * params.pageSize).take(params.pageSize).getMany();
	return { items, total, page, pageSize: params.pageSize };
}

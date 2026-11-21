/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { ApiError } from '@/server/api/error.js';
import type { ObjectLiteral, SelectQueryBuilder } from 'typeorm';

export const searchTimeoutError = {
	message: 'Search took too long. Refine the query and try again.',
	code: 'SEARCH_TIMEOUT',
	id: 'ba0473a0-5a82-431a-bf14-4b8145756bd5',
	kind: 'server',
	httpStatusCode: 503,
} as const;

export const searchProviderErrors = {
	searchUnavailable: {
		message: 'Search is temporarily unavailable. Please try again later.',
		code: 'SEARCH_UNAVAILABLE',
		id: '8d0ad6de-f1e2-4f89-9bdc-2bf493473ca2',
		kind: 'server',
		httpStatusCode: 503,
	},
} as const;

export type DatabaseSearchProvider = 'sqlLike' | 'sqlPgroonga';
export type SearchPage<T> = { items: T[]; total: number; page: number; pageSize: number };

export async function runSearchPage<T extends ObjectLiteral>(query: SelectQueryBuilder<T>, requestedPage: number, pageSize: number, options: { deadline?: number; master?: boolean } = {}): Promise<SearchPage<T>> {
	const deadline = options.deadline ?? Date.now() + 2500;
	const timeout = Math.min(2500, deadline - Date.now());
	if (timeout <= 0) throw new ApiError(searchTimeoutError);
	const runner = query.connection.createQueryRunner(options.master ? 'master' : 'slave');
	try {
		await runner.startTransaction('REPEATABLE READ');
		await runner.query("SELECT set_config('statement_timeout', $1, true)", [`${timeout}ms`]);
		const scopedQuery = query.clone().setQueryRunner(runner).limit(undefined).offset(undefined).skip(undefined).take(undefined);
		const total = await scopedQuery.clone().getCount();
		const page = Math.min(requestedPage, Math.max(1, Math.ceil(total / pageSize)));
		const remaining = Math.min(timeout, deadline - Date.now());
		if (remaining <= 0) throw new ApiError(searchTimeoutError);
		await runner.query("SELECT set_config('statement_timeout', $1, true)", [`${remaining}ms`]);
		const items = await scopedQuery.offset((page - 1) * pageSize).limit(pageSize).getMany();
		await runner.commitTransaction();
		return { items, total, page, pageSize };
	} catch (error) {
		if (runner.isTransactionActive) await runner.rollbackTransaction();
		if ((error as { driverError?: { code?: string } }).driverError?.code === '57014') throw new ApiError(searchTimeoutError);
		throw error;
	} finally {
		await runner.release();
	}
}

export function runSearchQuery<R extends ObjectLiteral>(query: SelectQueryBuilder<ObjectLiteral>, options: { deadline?: number; master?: boolean; raw: true }): Promise<R[]>;
export function runSearchQuery<T extends ObjectLiteral>(query: SelectQueryBuilder<T>, options?: { deadline?: number; master?: boolean }): Promise<T[]>;
export async function runSearchQuery(query: SelectQueryBuilder<ObjectLiteral>, options: { deadline?: number; master?: boolean; raw?: boolean } = {}): Promise<ObjectLiteral[]> {
	const timeout = Math.min(2500, options.deadline == null ? 2500 : options.deadline - Date.now());
	if (timeout <= 0) throw new ApiError(searchTimeoutError);
	const runner = query.connection.createQueryRunner(options.master ? 'master' : 'slave');
	try {
		await runner.startTransaction();
		// SET LOCAL 不泄漏到连接池中的下一个请求；由数据库真正取消查询，而非仅让 HTTP 超时。
		await runner.query("SELECT set_config('statement_timeout', $1, true)", [`${timeout}ms`]);
		const scopedQuery = query.clone().setQueryRunner(runner);
		const rows = options.raw ? await scopedQuery.getRawMany() : await scopedQuery.getMany();
		await runner.commitTransaction();
		return rows;
	} catch (error) {
		if (runner.isTransactionActive) await runner.rollbackTransaction();
		if ((error as { driverError?: { code?: string } }).driverError?.code === '57014') {
			throw new ApiError(searchTimeoutError);
		}
		throw error;
	} finally {
		await runner.release();
	}
}

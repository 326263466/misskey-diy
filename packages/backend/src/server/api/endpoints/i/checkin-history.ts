/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { Inject, Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { DI } from '@/di-symbols.js';
import { Endpoint } from '@/server/api/endpoint-base.js';
import { paginationParams, paginationResponse } from '@/server/api/pagination-response.js';

export const meta = {
	tags: ['account'], requireCredential: true, kind: 'read:account',
	limit: { duration: 60000, max: 120 },
	description: '查询当前账户的补签卡获得或使用记录。',
	res: paginationResponse({
		type: 'array', optional: false, nullable: false,
		items: {
			type: 'object', optional: false, nullable: false,
			properties: {
				id: { type: 'string', optional: false, nullable: false },
				createdAt: { type: 'string', format: 'date-time', optional: false, nullable: false },
				source: { type: 'string', enum: ['reward', 'redemption', 'legacy'], optional: false, nullable: true },
				amount: { type: 'integer', optional: false, nullable: false },
				used: { type: 'integer', optional: false, nullable: true },
				remaining: { type: 'integer', optional: false, nullable: true },
				revoked: { type: 'integer', optional: false, nullable: true },
				date: { type: 'string', optional: false, nullable: true },
			},
		},
	}),
} as const;

export const paramDef = {
	type: 'object',
	properties: {
		...paginationParams,
		type: { type: 'string', enum: ['earned', 'use'], default: 'earned' },
	},
	required: [],
} as const;

type HistoryRow = {
	id: string;
	createdAt: Date;
	source: 'reward' | 'redemption' | 'legacy' | null;
	amount: number;
	used: number | null;
	remaining: number | null;
	revoked: number | null;
	date: string | null;
};

@Injectable()
export default class extends Endpoint<typeof meta, typeof paramDef> { // eslint-disable-line import/no-default-export
	constructor(@Inject(DI.db) private db: DataSource) {
		super(meta, paramDef, async (ps, me) => {
			const source = {
				earned: {
					from: 'user_checkin_card_batch WHERE "userId" = $1',
					select: 'id, "createdAt", source, amount, used, remaining, revoked, NULL::text AS date',
					order: '"createdAt" DESC, id DESC',
				},
				use: {
					from: 'user_checkin c LEFT JOIN user_checkin_card_batch b ON b.id = c."cardBatchId" AND b."userId" = c."userId" WHERE c."userId" = $1 AND c."isMakeup" = TRUE',
					select: `c.date::text AS id, c."createdAt", b.source, 1 AS amount, NULL::integer AS used,
						NULL::integer AS remaining, NULL::integer AS revoked, c.date::text AS date`,
					order: 'c."createdAt" DESC, c.date DESC',
				},
			}[ps.type];
			return this.db.transaction('REPEATABLE READ', async manager => {
				// 只按登录账户筛选，防止额外传入的账号标识越过权限范围。
				const [count] = await manager.query<{ total: string }[]>(`SELECT COUNT(*) AS total FROM ${source.from}`, [me.id]);
				const total = Number(count.total);
				const page = Math.min(ps.page, Math.max(1, Math.ceil(total / ps.pageSize)));
				const rows = await manager.query<HistoryRow[]>(`SELECT ${source.select} FROM ${source.from} ORDER BY ${source.order} OFFSET $2 LIMIT $3`, [me.id, (page - 1) * ps.pageSize, ps.pageSize]);
				return { items: rows.map(row => ({ ...row, createdAt: row.createdAt.toISOString() })), total, page, pageSize: ps.pageSize };
			});
		});
	}
}

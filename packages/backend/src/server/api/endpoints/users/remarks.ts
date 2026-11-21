/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { Inject, Injectable } from '@nestjs/common';
import { Endpoint } from '@/server/api/endpoint-base.js';
import type { UserRemarksRepository } from '@/models/_.js';
import { DI } from '@/di-symbols.js';
import { QueryService } from '@/core/QueryService.js';

export const meta = {
	tags: ['account'],
	requireCredential: true,
	kind: 'read:account',
	res: {
		type: 'array',
		optional: false, nullable: false,
		items: {
			type: 'object',
			optional: false, nullable: false,
			properties: {
				id: { type: 'string', optional: false, nullable: false, format: 'id' },
				targetUserId: { type: 'string', optional: false, nullable: false, format: 'id' },
				remarkName: { type: 'string', optional: false, nullable: false, maxLength: 64 },
			},
		},
	},
} as const;

export const paramDef = {
	type: 'object',
	properties: {
		userId: { type: 'string', format: 'misskey:id' },
		limit: { type: 'integer', minimum: 1, maximum: 100, default: 100 },
		sinceId: { type: 'string', format: 'misskey:id' },
		untilId: { type: 'string', format: 'misskey:id' },
	},
	required: [],
} as const;

@Injectable()
export default class extends Endpoint<typeof meta, typeof paramDef> { // eslint-disable-line import/no-default-export
	constructor(
		@Inject(DI.userRemarksRepository)
		private userRemarksRepository: UserRemarksRepository,
		private queryService: QueryService,
	) {
		super(meta, paramDef, async (ps, me) => {
			const query = this.queryService.makePaginationQuery(this.userRemarksRepository.createQueryBuilder('remark'), ps.sinceId, ps.untilId)
				.andWhere('remark.userId = :meId', { meId: me.id });
			if (ps.userId != null) query.andWhere('remark.targetUserId = :targetUserId', { targetUserId: ps.userId });
			const remarks = await query.limit(ps.limit).getMany();
			return remarks.map(remark => ({ id: remark.id, targetUserId: remark.targetUserId, remarkName: remark.remarkName }));
		});
	}
}

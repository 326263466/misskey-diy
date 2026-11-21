/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { Inject, Injectable } from '@nestjs/common';
import { Endpoint } from '@/server/api/endpoint-base.js';
import { paginationParams, paginationResponse } from '@/server/api/pagination-response.js';
import type { BlockingsRepository } from '@/models/_.js';
import { IdService } from '@/core/IdService.js';
import { BlockingEntityService } from '@/core/entities/BlockingEntityService.js';
import { DI } from '@/di-symbols.js';

export const meta = {
	tags: ['account'],

	requireCredential: true,

	kind: 'read:blocks',

	res: paginationResponse({
		type: 'array',
		optional: false, nullable: false,
		items: {
			type: 'object',
			optional: false, nullable: false,
			ref: 'Blocking',
		},
	}),
} as const;

export const paramDef = {
	type: 'object',
	properties: {
		...paginationParams,
		sort: { type: 'string', enum: ['newest', 'oldest'], default: 'newest' },
		date: { type: 'integer', nullable: true, description: 'Exclusive cutoff at the start of the day after the selected date, in milliseconds.' },
	},
	required: [],
} as const;

@Injectable()
export default class extends Endpoint<typeof meta, typeof paramDef> { // eslint-disable-line import/no-default-export
	constructor(
		@Inject(DI.blockingsRepository)
		private blockingsRepository: BlockingsRepository,

		private blockingEntityService: BlockingEntityService,
		private idService: IdService,
	) {
		super(meta, paramDef, async (ps, me) => {
			const query = this.blockingsRepository.createQueryBuilder('blocking')
				.andWhere('blocking.blockerId = :meId', { meId: me.id });

			if (ps.date != null) {
				query.andWhere('blocking.id < :dateBoundary', { dateBoundary: this.idService.getTimeBoundary(ps.date) });
			}

			const total = await query.clone().getCount();
			const page = Math.min(ps.page, Math.max(1, Math.ceil(total / ps.pageSize)));
			const blockings = await query
				.orderBy('blocking.id', ps.sort === 'oldest' ? 'ASC' : 'DESC')
				.skip((page - 1) * ps.pageSize).take(ps.pageSize)
				.getMany();

			const items = await this.blockingEntityService.packMany(blockings, me);
			return { items, total, page, pageSize: ps.pageSize };
		});
	}
}

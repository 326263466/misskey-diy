/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { Inject, Injectable } from '@nestjs/common';
import { FollowingEntityService } from '@/core/entities/FollowingEntityService.js';
import type { FollowingsRepository } from '@/models/_.js';
import { Endpoint } from '@/server/api/endpoint-base.js';
import { paginationParams, paginationResponse } from '@/server/api/pagination-response.js';
import { IdService } from '@/core/IdService.js';
import { DI } from '@/di-symbols.js';

export const meta = {
	tags: ['users'],

	requireCredential: true,
	kind: 'read:following',
	description: 'List of following users',

	res: paginationResponse({
		type: 'array',
		optional: false, nullable: false,
		items: {
			type: 'object',
			optional: false, nullable: false,
			ref: 'Following',
		},
	}),
} as const;

export const paramDef = {
	type: 'object',
	properties: {
		...paginationParams,
		notification: { type: 'boolean', default: false },
		sort: { type: 'string', enum: ['newest', 'oldest'], default: 'newest' },
		date: { type: 'integer', nullable: true, description: 'Exclusive cutoff at the start of the day after the selected date, in milliseconds.' },
	},
} as const;

@Injectable()
export default class extends Endpoint<typeof meta, typeof paramDef> { // eslint-disable-line import/no-default-export
	constructor(
		@Inject(DI.followingsRepository)
		private followingsRepository: FollowingsRepository,

		private followingEntityService: FollowingEntityService,
		private idService: IdService,
	) {
		super(meta, paramDef, async (ps, me) => {
			const query = this.followingsRepository.createQueryBuilder('following')
				.andWhere('following.followerId = :userId', { userId: me.id });

			if (ps.notification) {
				query.andWhere('following.notify IS NOT NULL');
			}

			query.innerJoinAndSelect('following.followee', 'followee');

			if (ps.date != null) {
				query.andWhere('following.id < :dateBoundary', { dateBoundary: this.idService.getTimeBoundary(ps.date) });
			}
			const total = await query.clone().getCount();
			const page = Math.min(ps.page, Math.max(1, Math.ceil(total / ps.pageSize)));
			const followings = await query
				.orderBy('following.id', ps.sort === 'oldest' ? 'ASC' : 'DESC')
				.skip((page - 1) * ps.pageSize).take(ps.pageSize)
				.getMany();

			const items = await this.followingEntityService.packMany(followings, me, { populateFollowee: true });
			return { items, total, page, pageSize: ps.pageSize };
		});
	}
}

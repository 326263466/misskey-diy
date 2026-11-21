/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { Inject, Injectable } from '@nestjs/common';
import { Endpoint } from '@/server/api/endpoint-base.js';
import { paginationParams, paginationResponse } from '@/server/api/pagination-response.js';
import type { SigninsRepository } from '@/models/_.js';
import { IdService } from '@/core/IdService.js';
import { SigninEntityService } from '@/core/entities/SigninEntityService.js';
import { DI } from '@/di-symbols.js';

export const meta = {
	requireCredential: true,
	secure: true,

	res: paginationResponse({
		type: 'array',
		optional: false, nullable: false,
		items: {
			type: 'object',
			optional: false, nullable: false,
			ref: 'Signin',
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
		@Inject(DI.signinsRepository)
		private signinsRepository: SigninsRepository,

		private signinEntityService: SigninEntityService,
		private idService: IdService,
	) {
		super(meta, paramDef, async (ps, me) => {
			const query = this.signinsRepository.createQueryBuilder('signin')
				.andWhere('signin.userId = :meId', { meId: me.id });

			if (ps.date != null) {
				query.andWhere('signin.id < :dateBoundary', { dateBoundary: this.idService.getTimeBoundary(ps.date) });
			}

			const total = await query.clone().getCount();
			const page = Math.min(ps.page, Math.max(1, Math.ceil(total / ps.pageSize)));
			const history = await query.orderBy('signin.id', ps.sort === 'oldest' ? 'ASC' : 'DESC')
				.skip((page - 1) * ps.pageSize).take(ps.pageSize).getMany();

			const items = await Promise.all(history.map(record => this.signinEntityService.pack(record)));
			return { items, total, page, pageSize: ps.pageSize };
		});
	}
}

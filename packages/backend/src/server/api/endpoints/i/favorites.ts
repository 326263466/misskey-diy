/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { Inject, Injectable } from '@nestjs/common';
import { Endpoint } from '@/server/api/endpoint-base.js';
import type { NoteFavoritesRepository } from '@/models/_.js';
import { NoteFavoriteEntityService } from '@/core/entities/NoteFavoriteEntityService.js';
import { DI } from '@/di-symbols.js';
import { paginationParams, paginationResponse } from '@/server/api/pagination-response.js';
import { applyPaginationControls, paginateQuery, paginationControlParams } from '@/server/api/pagination-query.js';
import { IdService } from '@/core/IdService.js';

export const meta = {
	tags: ['account', 'notes', 'favorites'],

	requireCredential: true,

	kind: 'read:favorites',

	res: paginationResponse({
		type: 'array',
		optional: false, nullable: false,
		items: {
			type: 'object',
			optional: false, nullable: false,
			ref: 'NoteFavorite',
		},
	}),
} as const;

export const paramDef = {
	type: 'object',
	properties: {
		...paginationParams,
		...paginationControlParams,
	},
	required: [],
} as const;

@Injectable()
export default class extends Endpoint<typeof meta, typeof paramDef> { // eslint-disable-line import/no-default-export
	constructor(
		@Inject(DI.noteFavoritesRepository)
		private noteFavoritesRepository: NoteFavoritesRepository,

		private noteFavoriteEntityService: NoteFavoriteEntityService,
		private idService: IdService,
	) {
		super(meta, paramDef, async (ps, me) => {
			const query = applyPaginationControls(this.noteFavoritesRepository.createQueryBuilder('favorite'), ps, this.idService)
				.andWhere('favorite.userId = :meId', { meId: me.id })
				.leftJoinAndSelect('favorite.note', 'note');

			const result = await paginateQuery(query, ps);
			return { ...result, items: await this.noteFavoriteEntityService.packMany(result.items, me) };
		});
	}
}

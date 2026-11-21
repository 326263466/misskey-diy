/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { Inject, Injectable } from '@nestjs/common';
import type { PagesRepository } from '@/models/_.js';
import { Endpoint } from '@/server/api/endpoint-base.js';
import { PageEntityService } from '@/core/entities/PageEntityService.js';
import { notArticleCondition } from '@/misc/article-access.js';
import { DI } from '@/di-symbols.js';
import { paginationParams, paginationResponse } from '@/server/api/pagination-response.js';
import { paginateQuery } from '@/server/api/pagination-query.js';

export const meta = {
	tags: ['pages'],

	requireCredential: false,

	res: paginationResponse({
		type: 'array',
		optional: false, nullable: false,
		items: {
			type: 'object',
			optional: false, nullable: false,
			ref: 'Page',
		},
	}),
} as const;

export const paramDef = {
	type: 'object',
	properties: {
		...paginationParams,
	},
	required: [],
} as const;

@Injectable()
export default class extends Endpoint<typeof meta, typeof paramDef> { // eslint-disable-line import/no-default-export
	constructor(
		@Inject(DI.pagesRepository)
		private pagesRepository: PagesRepository,

		private pageEntityService: PageEntityService,
	) {
		super(meta, paramDef, async (ps, me) => {
			const query = this.pagesRepository.createQueryBuilder('page')
				.where('page.visibility = \'public\'')
				.andWhere('page.likedCount > 0')
				.andWhere(notArticleCondition('page'))
				.orderBy('page.likedCount', 'DESC')
				.addOrderBy('page.id', 'DESC');

			const result = await paginateQuery(query, ps);
			return { ...result, items: await this.pageEntityService.packMany(result.items, me) };
		});
	}
}

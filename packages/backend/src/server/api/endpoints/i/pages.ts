/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { Inject, Injectable } from '@nestjs/common';
import { Endpoint } from '@/server/api/endpoint-base.js';
import type { PagesRepository } from '@/models/_.js';
import { PageEntityService } from '@/core/entities/PageEntityService.js';
import { notArticleCondition } from '@/misc/article-access.js';
import { DI } from '@/di-symbols.js';
import { paginationParams, paginationResponse } from '@/server/api/pagination-response.js';
import { applyPaginationControls, paginateQuery, paginationControlParams } from '@/server/api/pagination-query.js';
import { IdService } from '@/core/IdService.js';

export const meta = {
	tags: ['account', 'pages'],

	requireCredential: true,

	kind: 'read:pages',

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
		...paginationControlParams,
	},
	required: [],
} as const;

@Injectable()
export default class extends Endpoint<typeof meta, typeof paramDef> { // eslint-disable-line import/no-default-export
	constructor(
		@Inject(DI.pagesRepository)
		private pagesRepository: PagesRepository,

		private pageEntityService: PageEntityService,
		private idService: IdService,
	) {
		super(meta, paramDef, async (ps, me) => {
			const query = applyPaginationControls(this.pagesRepository.createQueryBuilder('page'), ps, this.idService)
				.andWhere('page.userId = :meId', { meId: me.id })
				.andWhere(notArticleCondition('page'));

			const result = await paginateQuery(query, ps);
			return { ...result, items: await this.pageEntityService.packMany(result.items) };
		});
	}
}

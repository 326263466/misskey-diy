/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { Injectable } from '@nestjs/common';
import { CatalogService } from '@/core/shop/CatalogService.js';
import { UserEntityService } from '@/core/entities/UserEntityService.js';
import { Endpoint } from '@/server/api/endpoint-base.js';
import { productSchema } from '@/server/api/commerce-schema.js';
import { packProducts } from '@/server/api/commerce-presenter.js';
import { paginationParams, paginationResponse } from '@/server/api/pagination-response.js';

const response = paginationResponse({ type: 'array', optional: false, nullable: false, items: productSchema });

export const meta = {
	tags: ['products'], requireCredential: false, kind: 'read:account',
	limit: { duration: 60000, max: 120 },
	res: {
		...response,
		properties: {
			...response.properties,
			points: { type: 'number', optional: false, nullable: true },
			categories: { type: 'array', optional: false, nullable: false, items: { type: 'string', optional: false, nullable: false } },
		},
	},
} as const;

export const paramDef = {
	type: 'object',
	properties: {
		...paginationParams,
		query: { type: 'string', maxLength: 100 },
		type: { type: 'string', enum: ['physical', 'virtual'] },
		category: { type: 'string', maxLength: 20 },
		sort: { type: 'string', enum: ['latest', 'priceAsc', 'priceDesc'], default: 'latest' },
	},
	required: [],
} as const;

@Injectable()
export default class extends Endpoint<typeof meta, typeof paramDef> { // eslint-disable-line import/no-default-export
	constructor(
		private catalogService: CatalogService,
		private userEntityService: UserEntityService,
	) {
		super(meta, paramDef, async (ps, me) => {
			const result = await this.catalogService.list(me?.id ?? null, ps);
			return { ...result, items: await packProducts(result.items, this.catalogService, this.userEntityService, me) };
		});
	}
}

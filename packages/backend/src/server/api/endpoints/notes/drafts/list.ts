/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { Inject, Injectable } from '@nestjs/common';
import { Endpoint } from '@/server/api/endpoint-base.js';
import type { NoteDraftsRepository } from '@/models/_.js';
import { DI } from '@/di-symbols.js';
import { IdService } from '@/core/IdService.js';
import { NoteDraftEntityService } from '@/core/entities/NoteDraftEntityService.js';
import { paginationParams, paginationResponse } from '@/server/api/pagination-response.js';
import { paginationControlParams, applyPaginationControls, paginateQuery } from '@/server/api/pagination-query.js';

export const meta = {
	tags: ['notes', 'drafts'],

	requireCredential: true,

	prohibitMoved: true,

	kind: 'read:account',

	res: paginationResponse({
		type: 'array',
		optional: false, nullable: false,
		items: {
			type: 'object',
			optional: false, nullable: false,
			ref: 'NoteDraft',
		},
	}),

	errors: {
	},
} as const;

export const paramDef = {
	type: 'object',
	properties: {
		...paginationParams,
		...paginationControlParams,
		scheduled: { type: 'boolean', nullable: true },
	},
	required: [],
} as const;

@Injectable()
export default class extends Endpoint<typeof meta, typeof paramDef> { // eslint-disable-line import/no-default-export
	constructor(
		@Inject(DI.noteDraftsRepository)
		private noteDraftsRepository: NoteDraftsRepository,

		private idService: IdService,
		private noteDraftEntityService: NoteDraftEntityService,
	) {
		super(meta, paramDef, async (ps, me) => {
			const query = this.noteDraftsRepository.createQueryBuilder('drafts')
				.andWhere('drafts.userId = :meId', { meId: me.id });

			if (ps.scheduled === true) {
				query.andWhere('drafts.isActuallyScheduled = true');
			} else if (ps.scheduled === false) {
				query.andWhere('drafts.isActuallyScheduled = false');
			}

			applyPaginationControls(query, ps, this.idService);
			const result = await paginateQuery(query, ps);
			return { ...result, items: await this.noteDraftEntityService.packMany(result.items, me) };
		});
	}
}

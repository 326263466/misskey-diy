/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { Inject, Injectable } from '@nestjs/common';
import { Brackets } from 'typeorm';
import { Endpoint } from '@/server/api/endpoint-base.js';
import { IdService } from '@/core/IdService.js';
import { AnnouncementEntityService } from '@/core/entities/AnnouncementEntityService.js';
import { DI } from '@/di-symbols.js';
import type { AnnouncementsRepository } from '@/models/_.js';
import { paginationParams, paginationResponse } from '@/server/api/pagination-response.js';
import { paginationControlParams, applyPaginationControls, paginateQuery } from '@/server/api/pagination-query.js';

export const meta = {
	tags: ['meta'],

	requireCredential: false,

	res: paginationResponse({
		type: 'array',
		optional: false, nullable: false,
		items: {
			type: 'object',
			optional: false, nullable: false,
			ref: 'Announcement',
		},
	}),
} as const;

export const paramDef = {
	type: 'object',
	properties: {
		...paginationParams,
		...paginationControlParams,
		isActive: { type: 'boolean', default: true },
	},
	required: [],
} as const;

@Injectable()
export default class extends Endpoint<typeof meta, typeof paramDef> { // eslint-disable-line import/no-default-export
	constructor(
		@Inject(DI.announcementsRepository)
		private announcementsRepository: AnnouncementsRepository,

		private idService: IdService,
		private announcementEntityService: AnnouncementEntityService,
	) {
		super(meta, paramDef, async (ps, me) => {
			const now = new Date();
			const query = this.announcementsRepository.createQueryBuilder('announcement')
				.andWhere(new Brackets(qb => {
					if (me) qb.orWhere('announcement.userId = :meId', { meId: me.id });
					qb.orWhere('announcement.userId IS NULL');
				}));

			if (ps.isActive) {
				query.andWhere('announcement.isActive = true');
				query.andWhere(new Brackets(qb => {
					qb.where('announcement.autoArchiveAt IS NULL');
					qb.orWhere('announcement.autoArchiveAt > :now', { now });
				}));
			} else {
				query.andWhere(new Brackets(qb => {
					qb.where('announcement.isActive = false');
					qb.orWhere('announcement.autoArchiveAt <= :now', { now });
				}));
			}

			applyPaginationControls(query, ps, this.idService);
			const result = await paginateQuery(query, ps);
			return { ...result, items: await this.announcementEntityService.packMany(result.items, me) };
		});
	}
}

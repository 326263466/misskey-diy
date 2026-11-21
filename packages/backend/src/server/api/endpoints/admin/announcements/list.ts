/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { Inject, Injectable } from '@nestjs/common';
import { Brackets } from 'typeorm';
import type { AnnouncementsRepository, AnnouncementReadsRepository } from '@/models/_.js';
import { Endpoint } from '@/server/api/endpoint-base.js';
import { paginationParams, paginationResponse } from '@/server/api/pagination-response.js';
import { DI } from '@/di-symbols.js';
import { IdService } from '@/core/IdService.js';

export const meta = {
	tags: ['admin'],

	requireCredential: true,
	requireModerator: true,
	kind: 'read:admin:announcements',

	res: paginationResponse({
		type: 'array',
		optional: false, nullable: false,
		items: {
			type: 'object',
			optional: false, nullable: false,
			properties: {
				id: {
					type: 'string',
					optional: false, nullable: false,
					format: 'id',
					example: 'xxxxxxxxxx',
				},
				createdAt: {
					type: 'string',
					optional: false, nullable: false,
					format: 'date-time',
				},
				updatedAt: {
					type: 'string',
					optional: false, nullable: true,
					format: 'date-time',
				},
				text: {
					type: 'string',
					optional: false, nullable: false,
				},
				title: {
					type: 'string',
					optional: false, nullable: false,
				},
				icon: {
					type: 'string',
					optional: false, nullable: false,
					enum: ['info', 'warning', 'error', 'success'],
				},
				display: {
					type: 'string',
					optional: false, nullable: false,
					enum: ['normal', 'banner', 'dialog'],
				},
				isActive: {
					type: 'boolean',
					optional: false, nullable: false,
				},
				autoArchiveAt: {
					type: 'string',
					optional: false, nullable: true,
					format: 'date-time',
				},
				forExistingUsers: {
					type: 'boolean',
					optional: false, nullable: false,
				},
				silence: {
					type: 'boolean',
					optional: false, nullable: false,
				},
				needConfirmationToRead: {
					type: 'boolean',
					optional: false, nullable: false,
				},
				userId: {
					type: 'string',
					optional: false, nullable: true,
				},
				imageUrl: {
					type: 'string',
					optional: false, nullable: true,
				},
				reads: {
					type: 'number',
					optional: false, nullable: false,
				},
			},
		},
	}),
} as const;

export const paramDef = {
	type: 'object',
	properties: {
		...paginationParams,
		userId: { type: 'string', format: 'misskey:id', nullable: true },
		status: { type: 'string', enum: ['all', 'active', 'archived'], default: 'active' },
	},
	required: [],
} as const;

@Injectable()
export default class extends Endpoint<typeof meta, typeof paramDef> { // eslint-disable-line import/no-default-export
	constructor(
		@Inject(DI.announcementsRepository)
		private announcementsRepository: AnnouncementsRepository,

		@Inject(DI.announcementReadsRepository)
		private announcementReadsRepository: AnnouncementReadsRepository,

		private idService: IdService,
	) {
		super(meta, paramDef, async (ps, me) => {
			const now = new Date();
			const query = this.announcementsRepository.createQueryBuilder('announcement');

			if (ps.status === 'archived') {
				query.andWhere(new Brackets(qb => {
					qb.where('announcement.isActive = false');
					qb.orWhere('announcement.autoArchiveAt <= :now', { now });
				}));
			} else if (ps.status === 'active') {
				query.andWhere('announcement.isActive = true');
				query.andWhere(new Brackets(qb => {
					qb.where('announcement.autoArchiveAt IS NULL');
					qb.orWhere('announcement.autoArchiveAt > :now', { now });
				}));
			}

			if (ps.userId) {
				query.andWhere('announcement.userId = :userId', { userId: ps.userId });
			} else {
				query.andWhere('announcement.userId IS NULL');
			}

			const total = await query.clone().getCount();
			const page = Math.min(ps.page, Math.max(1, Math.ceil(total / ps.pageSize)));
			const announcements = await query.orderBy('announcement.id', 'DESC').offset((page - 1) * ps.pageSize).limit(ps.pageSize).getMany();

			const readCounts = announcements.length > 0
				? await this.announcementReadsRepository.createQueryBuilder('read')
					.select('read.announcementId', 'announcementId')
					.addSelect('COUNT(*)', 'count')
					.where('read.announcementId IN (:...announcementIds)', { announcementIds: announcements.map(announcement => announcement.id) })
					.groupBy('read.announcementId')
					.getRawMany<{ announcementId: string; count: string }>()
				: [];
			const reads = new Map(readCounts.map(read => [read.announcementId, Number(read.count)]));

			const items = announcements.map(announcement => ({
				id: announcement.id,
				createdAt: this.idService.parse(announcement.id).date.toISOString(),
				updatedAt: announcement.updatedAt?.toISOString() ?? null,
				title: announcement.title,
				text: announcement.text,
				imageUrl: announcement.imageUrl,
				icon: announcement.icon,
				display: announcement.display,
				isActive: announcement.isActive && (announcement.autoArchiveAt == null || announcement.autoArchiveAt > now),
				autoArchiveAt: announcement.autoArchiveAt?.toISOString() ?? null,
				forExistingUsers: announcement.forExistingUsers,
				silence: announcement.silence,
				needConfirmationToRead: announcement.needConfirmationToRead,
				userId: announcement.userId,
				reads: reads.get(announcement.id) ?? 0,
			}));
			return { total, items, page, pageSize: ps.pageSize };
		});
	}
}

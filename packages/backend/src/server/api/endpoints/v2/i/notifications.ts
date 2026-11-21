/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { Injectable } from '@nestjs/common';
import { IdService } from '@/core/IdService.js';
import { NotificationService } from '@/core/NotificationService.js';
import { Endpoint } from '@/server/api/endpoint-base.js';
import { notificationTypes, obsoleteNotificationTypes } from '@/types.js';

export const meta = {
	tags: ['account', 'notifications'],
	requireCredential: true,
	kind: 'read:notifications',
	limit: {
		duration: 30000,
		max: 30,
	},
	res: {
		type: 'object',
		optional: false,
		nullable: false,
		properties: {
			items: {
				type: 'array',
				optional: false,
				nullable: false,
				items: {
					type: 'object',
					optional: false,
					nullable: false,
					ref: 'Notification',
				},
			},
			firstCursor: { type: 'string', format: 'misskey:id', optional: false, nullable: true },
			nextCursor: { type: 'string', format: 'misskey:id', optional: false, nullable: true },
			hasMore: { type: 'boolean', optional: false, nullable: false },
		},
	},
} as const;

export const paramDef = {
	type: 'object',
	properties: {
		limit: { type: 'integer', minimum: 1, maximum: 100, default: 20 },
		sort: { type: 'string', enum: ['newest', 'oldest'], default: 'newest' },
		cursor: { type: 'string', format: 'misskey:id' },
		sinceId: { type: 'string', format: 'misskey:id' },
		untilId: { type: 'string', format: 'misskey:id' },
		sinceDate: { type: 'integer', minimum: 0 },
		untilDate: { type: 'integer', minimum: 0 },
		grouped: { type: 'boolean', default: true },
		markAsRead: { type: 'boolean', default: true },
		includeTypes: { type: 'array', items: { type: 'string', enum: [...notificationTypes, ...obsoleteNotificationTypes] } },
		excludeTypes: { type: 'array', items: { type: 'string', enum: [...notificationTypes, ...obsoleteNotificationTypes] } },
	},
	required: [],
} as const;

@Injectable()
export default class extends Endpoint<typeof meta, typeof paramDef> { // eslint-disable-line import/no-default-export
	constructor(
		private idService: IdService,
		private notificationService: NotificationService,
	) {
		super(meta, paramDef, async (ps, me) => {
			const result = await this.notificationService.getNotificationsPage(me.id, {
				limit: ps.limit,
				sort: ps.sort,
				cursor: ps.cursor,
				sinceId: ps.sinceId ?? (ps.sinceDate != null ? this.idService.getTimeBoundary(ps.sinceDate) : undefined),
				untilId: ps.untilId ?? (ps.untilDate != null ? this.idService.getTimeBoundary(ps.untilDate) : undefined),
				grouped: ps.grouped,
				includeTypes: ps.includeTypes,
				excludeTypes: ps.excludeTypes,
			});
			if (ps.markAsRead) await this.notificationService.readAllNotification(me.id);
			return result;
		});
	}
}

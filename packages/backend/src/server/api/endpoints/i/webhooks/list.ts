/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { Inject, Injectable } from '@nestjs/common';
import { Endpoint } from '@/server/api/endpoint-base.js';
import { webhookEventTypes } from '@/models/Webhook.js';
import type { WebhooksRepository } from '@/models/_.js';
import { DI } from '@/di-symbols.js';
import { IdService } from '@/core/IdService.js';
import { paginationParams, paginationResponse } from '@/server/api/pagination-response.js';
import { paginationControlParams, applyPaginationControls, paginateQuery } from '@/server/api/pagination-query.js';

// TODO: UserWebhook schemaの適用
export const meta = {
	tags: ['webhooks', 'account'],

	requireCredential: true,

	kind: 'read:account',

	res: paginationResponse({
		type: 'array',
		items: {
			type: 'object',
			optional: false, nullable: false,
			ref: 'UserWebhook',
		},
	}),
} as const;

export const paramDef = {
	type: 'object',
	properties: { ...paginationParams, ...paginationControlParams },
	required: [],
} as const;

@Injectable()
export default class extends Endpoint<typeof meta, typeof paramDef> { // eslint-disable-line import/no-default-export
	constructor(
		@Inject(DI.webhooksRepository)
		private webhooksRepository: WebhooksRepository,
		private idService: IdService,
	) {
		super(meta, paramDef, async (ps, me) => {
			const query = this.webhooksRepository.createQueryBuilder('webhook').where('webhook.userId = :userId', { userId: me.id });
			applyPaginationControls(query, ps, this.idService);
			const result = await paginateQuery(query, ps);
			return { ...result, items: result.items.map(webhook => ({
				id: webhook.id,
				userId: webhook.userId,
				name: webhook.name,
				on: webhook.on,
				url: webhook.url,
				secret: webhook.secret,
				active: webhook.active,
				latestSentAt: webhook.latestSentAt ? webhook.latestSentAt.toISOString() : null,
				latestStatus: webhook.latestStatus,
			})) };
		});
	}
}

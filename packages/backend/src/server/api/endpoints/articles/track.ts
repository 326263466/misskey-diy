/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { Injectable } from '@nestjs/common';
import { ArticleEngagementService } from '@/core/ArticleEngagementService.js';
import { Endpoint } from '@/server/api/endpoint-base.js';
import { ApiError } from '@/server/api/error.js';

export const meta = {
	tags: ['pages'],
	requireCredential: true,
	prohibitMoved: false,
	kind: 'write:account',
	limit: { duration: 60_000, max: 60 },
	errors: {
		trackingUnavailable: {
			message: 'Article tracking is temporarily unavailable.',
			code: 'ARTICLE_TRACKING_UNAVAILABLE',
			id: 'a6691949-e598-4241-a0eb-a1b38d91670a',
			kind: 'server',
			httpStatusCode: 503,
		},
	},
} as const;

export const paramDef = {
	type: 'object',
	properties: {
		events: {
			type: 'array', minItems: 1, maxItems: 20,
			items: {
				anyOf: [
					{
						type: 'object',
						properties: {
							articleId: { type: 'string', format: 'misskey:id' },
							type: { type: 'string', enum: ['exposure'] },
						},
						required: ['articleId', 'type'],
					},
					{
						type: 'object',
						properties: {
							articleId: { type: 'string', format: 'misskey:id' },
							type: { type: 'string', enum: ['read'] },
							activeMs: { type: 'integer', minimum: 0, maximum: 3_600_000 },
							progress: { type: 'number', minimum: 0, maximum: 1 },
						},
						required: ['articleId', 'type', 'activeMs', 'progress'],
					},
				],
			},
		},
	},
	required: ['events'],
} as const;

@Injectable()
export default class extends Endpoint<typeof meta, typeof paramDef> { // eslint-disable-line import/no-default-export
	constructor(private articleEngagementService: ArticleEngagementService) {
		super(meta, paramDef, async (ps, me) => {
			try {
				await this.articleEngagementService.track(me.id, ps.events);
			} catch (error) {
				if (error instanceof ArticleEngagementService.UnavailableError) throw new ApiError(meta.errors.trackingUnavailable);
				throw error;
			}
		});
	}
}

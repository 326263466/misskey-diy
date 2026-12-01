/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { Injectable } from '@nestjs/common';
import { ArticleService } from '@/core/ArticleService.js';
import { packedArticleCommentSchema } from '@/models/json-schema/article-comment.js';
import { Endpoint } from '@/server/api/endpoint-base.js';
import { articleApiErrors, throwArticleApiError } from '@/server/api/article-errors.js';
import { paginationParams, paginationResponse } from '@/server/api/pagination-response.js';

const response = paginationResponse({ type: 'array', optional: false, nullable: false, items: packedArticleCommentSchema });

export const meta = {
	tags: ['pages'], requireCredential: false, errors: articleApiErrors,
	res: {
		...response,
		properties: {
			...response.properties,
			commentsCount: { type: 'integer', optional: false, nullable: false, description: 'Total number of visible comments, including all replies.' },
			anchorRootId: { type: 'string', format: 'misskey:id', optional: false, nullable: true },
		},
	},
} as const;

export const paramDef = {
	type: 'object',
	properties: {
		articleId: { type: 'string', format: 'misskey:id' },
		replyId: { type: 'string', format: 'misskey:id', nullable: true, description: 'Omit to list all comments, use null for top-level comments, or an ID for all visible descendants.' },
		...paginationParams,
		sort: { type: 'string', enum: ['newest', 'oldest', 'hot'], default: 'newest', description: 'Hot sorts by comment likes, then newest first.' },
		anchorId: { type: 'string', format: 'misskey:id', description: 'Return the page containing this visible comment. For top-level comments, locate its visible root.' },
	},
	required: ['articleId'],
} as const;

@Injectable()
export default class extends Endpoint<typeof meta, typeof paramDef> { // eslint-disable-line import/no-default-export
	constructor(private articleService: ArticleService) {
		super(meta, paramDef, (ps, me) => this.articleService.comments(ps.articleId, me, ps).catch(throwArticleApiError));
	}
}

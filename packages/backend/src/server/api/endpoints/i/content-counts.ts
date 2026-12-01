/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { Inject, Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { DI } from '@/di-symbols.js';
import { DELETED_REPLY_THREAD_PREFIX } from '@/misc/is-reply.js';
import { Endpoint } from '@/server/api/endpoint-base.js';

export const meta = {
	tags: ['account'],
	requireCredential: true,
	kind: 'read:account',
	description: 'Get the signed-in author’s public article count and their number of article comments and post replies.',
	limit: { duration: 60_000, max: 30 },
	res: {
		type: 'object', optional: false, nullable: false,
		properties: {
			articles: { type: 'integer', optional: false, nullable: false, minimum: 0 },
			comments: { type: 'integer', optional: false, nullable: false, minimum: 0 },
		},
	},
} as const;

export const paramDef = { type: 'object', properties: {}, required: [] } as const;

@Injectable()
export default class extends Endpoint<typeof meta, typeof paramDef> { // eslint-disable-line import/no-default-export
	constructor(@Inject(DI.db) db: DataSource) {
		super(meta, paramDef, async (_ps, me) => {
			const [counts] = await db.query<{ articles: number; comments: number }[]>(`
				SELECT (
					SELECT COUNT(*) FROM "page" WHERE "userId" = $1 AND visibility = 'public'
						AND jsonb_array_length(content) = 1 AND content->0->>'type' = 'markdown'
						AND jsonb_typeof(content->0->'text') = 'string'
				)::integer AS articles, (
					(SELECT COUNT(*) FROM article_comment WHERE "userId" = $1 AND NOT "isDeleted") +
					(SELECT COUNT(*) FROM note WHERE "userId" = $1 AND "replyId" IS NOT NULL
						AND "deletedBy" IS NULL AND ("threadId" IS NULL OR "threadId" NOT LIKE $2))
				)::integer AS comments
			`, [me.id, DELETED_REPLY_THREAD_PREFIX + '%']);
			return counts;
		});
	}
}

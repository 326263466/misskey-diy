/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { Inject, Injectable } from '@nestjs/common';
import { Endpoint } from '@/server/api/endpoint-base.js';
import type { EmojisRepository } from '@/models/_.js';
import { Brackets } from 'typeorm';
import { IdService } from '@/core/IdService.js';
import { DI } from '@/di-symbols.js';
import { EmojiEntityService } from '@/core/entities/EmojiEntityService.js';
import { sqlLikeEscape } from '@/misc/sql-like-escape.js';
import { paginationParams, paginationResponse } from '@/server/api/pagination-response.js';
import { paginationControlParams, applyPaginationControls, paginateQuery } from '@/server/api/pagination-query.js';

export const meta = {
	tags: ['admin'],

	requireCredential: true,
	requiredRolePolicy: 'canManageCustomEmojis',
	kind: 'read:admin:emoji',

	res: paginationResponse({
		type: 'array',
		optional: false, nullable: false,
		items: {
			type: 'object',
			optional: false, nullable: false,
			ref: 'EmojiDetailed',
		},
	}),
} as const;

export const paramDef = {
	type: 'object',
	properties: {
		query: { type: 'string', nullable: true, default: null },
		...paginationParams,
		...paginationControlParams,
	},
	required: [],
} as const;

@Injectable()
export default class extends Endpoint<typeof meta, typeof paramDef> { // eslint-disable-line import/no-default-export
	constructor(
		@Inject(DI.emojisRepository)
		private emojisRepository: EmojisRepository,

		private emojiEntityService: EmojiEntityService,
		private idService: IdService,
	) {
		super(meta, paramDef, async (ps, me) => {
			const q = this.emojisRepository.createQueryBuilder('emoji')
				.andWhere('emoji.host IS NULL');
			if (ps.query) {
				const names = [...ps.query.matchAll(/:([a-z0-9_]*):/g)].map(match => match[1]);
				if (names.length > 0) {
					q.andWhere('emoji.name IN (:...names)', { names });
				} else {
					q.andWhere(new Brackets(builder => {
						builder.where('emoji.name LIKE :emojiQuery')
							.orWhere('emoji.category LIKE :emojiQuery')
							.orWhere('EXISTS (SELECT 1 FROM unnest(emoji.aliases) alias WHERE alias LIKE :emojiQuery)');
					}), { emojiQuery: `%${sqlLikeEscape(ps.query)}%` });
				}
			}
			applyPaginationControls(q, ps, this.idService);
			const result = await paginateQuery(q, ps);
			return { ...result, items: await this.emojiEntityService.packDetailedMany(result.items) };
		});
	}
}

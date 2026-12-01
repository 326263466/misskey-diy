/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { Inject, Injectable } from '@nestjs/common';
import { Brackets } from 'typeorm';
import { Endpoint } from '@/server/api/endpoint-base.js';
import type { ChannelsRepository } from '@/models/_.js';
import { ChannelEntityService } from '@/core/entities/ChannelEntityService.js';
import { DI } from '@/di-symbols.js';
import { sqlLikeEscape } from '@/misc/sql-like-escape.js';
import { paginationParams, paginationResponse } from '@/server/api/pagination-response.js';
import { applyPaginationControls, paginateQuery, paginationControlParams } from '@/server/api/pagination-query.js';
import { IdService } from '@/core/IdService.js';
import { MiChannelFollowing } from '@/models/ChannelFollowing.js';
import { MiChannelMembership } from '@/models/ChannelMembership.js';

export const meta = {
	tags: ['channels'],

	requireCredential: false,

	res: paginationResponse({
		type: 'array',
		optional: false, nullable: false,
		items: {
			type: 'object',
			optional: false, nullable: false,
			ref: 'Channel',
		},
	}),
} as const;

export const paramDef = {
	type: 'object',
	properties: {
		...paginationParams,
		...paginationControlParams,
		query: { type: 'string' },
		type: { type: 'string', enum: ['nameAndDescription', 'nameOnly'], default: 'nameAndDescription' },
		scope: { type: 'string', enum: ['all', 'mine', 'other'], default: 'all' },
	},
	required: ['query'],
} as const;

@Injectable()
export default class extends Endpoint<typeof meta, typeof paramDef> { // eslint-disable-line import/no-default-export
	constructor(
		@Inject(DI.channelsRepository)
		private channelsRepository: ChannelsRepository,

		private channelEntityService: ChannelEntityService,
		private idService: IdService,
	) {
		super(meta, paramDef, async (ps, me) => {
			const query = applyPaginationControls(this.channelsRepository.createQueryBuilder('channel'), ps, this.idService)
				.andWhere('channel.isArchived = FALSE');

			if (ps.scope !== 'all') {
				if (!me) {
					if (ps.scope === 'mine') query.andWhere('1 = 0');
				} else {
					const following = query.subQuery().select('1').from(MiChannelFollowing, 'pickerFollowing')
						.where('pickerFollowing.followeeId = channel.id AND pickerFollowing.followerId = :pickerUserId');
					const membership = query.subQuery().select('1').from(MiChannelMembership, 'membership')
						.where('membership.channelId = channel.id AND membership.userId = :pickerUserId AND membership.listingType = channel.listingType');
					const personal = `(channel.userId = :pickerUserId OR EXISTS ${following.getQuery()} OR EXISTS ${membership.getQuery()})`;
					query.andWhere(ps.scope === 'mine' ? personal : `NOT COALESCE(${personal}, false)`, { pickerUserId: me.id });
				}
			}

			if (ps.query !== '') {
				if (ps.type === 'nameAndDescription') {
					query.andWhere(new Brackets(qb => {
						qb
							.where('channel.name ILIKE :q', { q: `%${ sqlLikeEscape(ps.query) }%` })
							.orWhere('channel.description ILIKE :q', { q: `%${ sqlLikeEscape(ps.query) }%` });
					}));
				} else {
					query.andWhere('channel.name ILIKE :q', { q: `%${ sqlLikeEscape(ps.query) }%` });
				}
			}

			const result = await paginateQuery(query, ps);
			if (result.items.length === 0) return { ...result, items: [] };
			const packed = new Map((await this.channelEntityService.packMany(result.items, me)).map(channel => [channel.id, channel]));
			return { ...result, items: result.items.map(channel => packed.get(channel.id)!) };
		});
	}
}

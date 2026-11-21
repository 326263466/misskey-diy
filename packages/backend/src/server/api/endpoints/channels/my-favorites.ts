/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { Inject, Injectable } from '@nestjs/common';
import { Endpoint } from '@/server/api/endpoint-base.js';
import type { ChannelFavoritesRepository } from '@/models/_.js';
import { ChannelEntityService } from '@/core/entities/ChannelEntityService.js';
import { DI } from '@/di-symbols.js';
import { paginationParams, paginationResponse } from '@/server/api/pagination-response.js';
import { applyPaginationControls, paginateQuery, paginationControlParams } from '@/server/api/pagination-query.js';
import { IdService } from '@/core/IdService.js';

export const meta = {
	tags: ['channels', 'account'],

	requireCredential: true,

	kind: 'read:channels',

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
	},
	required: [],
} as const;

@Injectable()
export default class extends Endpoint<typeof meta, typeof paramDef> { // eslint-disable-line import/no-default-export
	constructor(
		@Inject(DI.channelFavoritesRepository)
		private channelFavoritesRepository: ChannelFavoritesRepository,

		private channelEntityService: ChannelEntityService,
		private idService: IdService,
	) {
		super(meta, paramDef, async (ps, me) => {
			const query = applyPaginationControls(this.channelFavoritesRepository.createQueryBuilder('favorite'), ps, this.idService)
				.andWhere('favorite.userId = :meId', { meId: me.id })
				.leftJoinAndSelect('favorite.channel', 'channel');

			const result = await paginateQuery(query, ps);
			if (result.items.length === 0) return { ...result, items: [] };
			const packed = new Map((await this.channelEntityService.packMany(result.items.map(favorite => favorite.channel!), me)).map(channel => [channel.id, channel]));
			return { ...result, items: result.items.map(favorite => packed.get(favorite.channelId)!) };
		});
	}
}

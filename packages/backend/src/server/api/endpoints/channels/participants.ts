/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { Inject, Injectable } from '@nestjs/common';
import ms from 'ms';
import { In } from 'typeorm';
import { Endpoint } from '@/server/api/endpoint-base.js';
import { paginationParams, paginationResponse } from '@/server/api/pagination-response.js';
import type { ChannelsRepository, UsersRepository } from '@/models/_.js';
import { ChannelEntityService } from '@/core/entities/ChannelEntityService.js';
import { UserEntityService } from '@/core/entities/UserEntityService.js';
import { DI } from '@/di-symbols.js';
import { ApiError } from '../../error.js';
import { channelMembershipRequired, getParticipatingChannelIds } from '@/misc/channel-membership.js';

export const meta = {
	tags: ['channels', 'users'],

	requireCredential: false,

	limit: {
		duration: ms('1min'),
		max: 30,
	},

	description: 'List users who have posted in the channel, most recently active (latest post) first.',

	res: paginationResponse({
		type: 'array',
		optional: false, nullable: false,
		items: {
			type: 'object',
			optional: false, nullable: false,
			ref: 'UserDetailed',
		},
	}),

	errors: {
		channelMembershipRequired: { ...channelMembershipRequired, id: 'a383391e-459b-433b-a794-5b827ecab25a' },
		noSuchChannel: {
			message: 'No such channel.',
			code: 'NO_SUCH_CHANNEL',
			id: 'eae2c8a5-5598-4825-94cf-82adb2a9076c',
		},
	},
} as const;

export const paramDef = {
	type: 'object',
	properties: {
		...paginationParams,
		channelId: { type: 'string', format: 'misskey:id' },
	},
	required: ['channelId'],
} as const;

@Injectable()
export default class extends Endpoint<typeof meta, typeof paramDef> { // eslint-disable-line import/no-default-export
	constructor(
		@Inject(DI.channelsRepository)
		private channelsRepository: ChannelsRepository,

		@Inject(DI.usersRepository)
		private usersRepository: UsersRepository,

		private channelEntityService: ChannelEntityService,
		private userEntityService: UserEntityService,
	) {
		super(meta, paramDef, async (ps, me) => {
			const channel = await this.channelsRepository.findOneBy({ id: ps.channelId });
			if (channel == null) {
				throw new ApiError(meta.errors.noSuchChannel);
			}

			if (channel.listingType !== 'free' && !(await getParticipatingChannelIds(this.channelsRepository.manager, [channel], me?.id)).has(channel.id)) throw new ApiError(meta.errors.channelMembershipRequired);
			// 按最近一次发帖排序，与“最近参与”一致；删帖后按剩余帖子重新计算。
			const query = this.channelEntityService.makeParticipantsQuery(channel.id);
			const count = await query.clone().select('COUNT(DISTINCT note.userId)', 'total').getRawOne<{ total: string }>();
			const total = Number(count!.total);
			const page = Math.min(ps.page, Math.max(1, Math.ceil(total / ps.pageSize)));
			const rows = await query
				.select('note.userId', 'userId')
				.addSelect('MAX(note.id)', 'lastNoteId')
				.groupBy('note.userId')
				.orderBy('"lastNoteId"', 'DESC')
				.addOrderBy('note.userId', 'DESC')
				.offset((page - 1) * ps.pageSize).limit(ps.pageSize)
				.getRawMany<{ userId: string; lastNoteId: string }>();

			if (rows.length === 0) return { items: [], total, page, pageSize: ps.pageSize };

			const users = await this.usersRepository.findBy({ id: In(rows.map(row => row.userId)) });
			const byId = new Map(users.map(user => [user.id, user]));
			const ordered = rows.map(row => byId.get(row.userId)).filter(user => user != null);

			const items = await this.userEntityService.packMany(ordered, me, { schema: 'UserDetailed' });
			return { items, total, page, pageSize: ps.pageSize };
		});
	}
}

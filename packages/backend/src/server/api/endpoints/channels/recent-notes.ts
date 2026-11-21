/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { Inject, Injectable } from '@nestjs/common';
import { In } from 'typeorm';
import ms from 'ms';
import { Endpoint } from '@/server/api/endpoint-base.js';
import type { ChannelsRepository, NotesRepository } from '@/models/_.js';
import type { MiLocalUser } from '@/models/User.js';
import type { Packed } from '@/misc/json-schema.js';
import { QueryService } from '@/core/QueryService.js';
import { NoteEntityService } from '@/core/entities/NoteEntityService.js';
import { ChannelMutingService } from '@/core/ChannelMutingService.js';
import { DI } from '@/di-symbols.js';

export const meta = {
	tags: ['channels', 'notes'],
	requireCredential: false,
	limit: {
		duration: ms('1min'),
		max: 60,
	},
	description: 'Preview up to two recent visible posts per channel. Sensitive and muted channels have no automatic post preview.',
	res: {
		type: 'array',
		optional: false, nullable: false,
		items: {
			type: 'object',
			optional: false, nullable: false,
			properties: {
				channelId: { type: 'string', optional: false, nullable: false, format: 'id' },
				notes: {
					type: 'array',
					optional: false, nullable: false,
					items: { type: 'object', ref: 'Note', optional: false, nullable: false },
				},
			},
		},
	},
} as const;

export const paramDef = {
	type: 'object',
	properties: {
		channelIds: {
			type: 'array', minItems: 1, maxItems: 40, uniqueItems: true,
			items: { type: 'string', format: 'misskey:id' },
		},
	},
	required: ['channelIds'],
} as const;

@Injectable()
export default class extends Endpoint<typeof meta, typeof paramDef> { // eslint-disable-line import/no-default-export
	constructor(
		@Inject(DI.channelsRepository)
		private channelsRepository: ChannelsRepository,
		@Inject(DI.notesRepository)
		private notesRepository: NotesRepository,
		private queryService: QueryService,
		private noteEntityService: NoteEntityService,
		private channelMutingService: ChannelMutingService,
	) {
		super(meta, paramDef, async (ps, me) => {
			const channels = await this.channelsRepository.find({
				where: { id: In(ps.channelIds) },
				select: { id: true, isSensitive: true },
			});
			const existing = new Set(channels.map(channel => channel.id));
			const notesByChannel = new Map<string, Packed<'Note'>[]>(ps.channelIds.filter(id => existing.has(id)).map(id => [id, []]));
			if (channels.length === 0) return [];

			const muted = me
				? (await this.channelMutingService.list({ requestUserId: me.id }, { idOnly: true })).map(channel => channel.id)
				: [];
			const previewIds = channels.filter(channel => !channel.isSensitive && !muted.includes(channel.id)).map(channel => channel.id);
			if (previewIds.length > 0) {
				// Limit inside each correlated query, after the same visibility and
				// author filters used by timelines. A busy channel cannot consume
				// another channel's preview slots, and hidden posts cannot fill them.
				const selection = this.makeNotesQuery(me, muted)
					.select('note.id', 'id')
					.andWhere('note.channelId = requested.id')
					.orderBy('note.id', 'DESC')
					.limit(2);
				const [sql, parameters] = selection.getQueryAndParameters();
				const rows = await this.notesRepository.query<{ id: string }[]>(
					`SELECT recent.id FROM unnest($${parameters.length + 1}::varchar[]) AS requested(id)
					CROSS JOIN LATERAL (${sql}) AS recent`,
					[...parameters, previewIds],
				);
				if (rows.length > 0) {
					// Hydrate the bounded result in one read. Recheck visibility here
					// as well, in case a post or its author changed during selection.
					const notes = await this.makeNotesQuery(me, muted)
						.andWhere('note.id IN (:...previewNoteIds)', { previewNoteIds: rows.map(row => row.id) })
						.andWhere('note.channelId IN (:...previewChannelIds)', { previewChannelIds: previewIds })
						.leftJoinAndSelect('note.channel', 'channel')
						.orderBy('note.id', 'DESC')
						.getMany();
					const packed = await this.noteEntityService.packMany(notes, me, { detail: false });
					for (const note of packed) {
						if (note.isHidden || note.isDeleted || note.channel?.isSensitive || !note.channelId) continue;
						const target = notesByChannel.get(note.channelId);
						if (target && target.length < 2) target.push(note);
					}
				}
			}

			return [...notesByChannel].map(([channelId, notes]) => ({ channelId, notes }));
		});
	}

	private makeNotesQuery(me: MiLocalUser | null, mutedChannelIds: string[]) {
		const query = this.notesRepository.createQueryBuilder('note')
			.innerJoinAndSelect('note.user', 'user')
			.leftJoinAndSelect('note.reply', 'reply')
			.leftJoinAndSelect('note.renote', 'renote')
			.leftJoinAndSelect('reply.user', 'replyUser')
			.leftJoinAndSelect('renote.user', 'renoteUser')
			.andWhere('user.isDeleted = FALSE')
			.andWhere('note.deletedBy IS NULL');
		this.queryService.generateBaseNoteFilteringQuery(query, me);
		this.queryService.generateVisibilityQuery(query, me);
		this.queryService.generateContentVisibilityQuery(query, me);
		if (me == null) this.queryService.generateUgcVisibilityQueryForVisitor(query);
		if (me) this.queryService.generateMutedNoteThreadQuery(query, me);
		if (mutedChannelIds.length > 0) {
			query.andWhere('note.channelId NOT IN (:...previewMutedChannels)', { previewMutedChannels: mutedChannelIds })
				.andWhere('(note.renoteChannelId IS NULL OR note.renoteChannelId NOT IN (:...previewMutedChannels))', { previewMutedChannels: mutedChannelIds });
		}
		return query;
	}
}

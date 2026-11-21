/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { createHash } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import type { Redis } from 'ioredis';
import type { ChannelsRepository, MiNote, NotesRepository } from '@/models/_.js';
import { MiNoteLike } from '@/models/NoteLike.js';
import { MiNoteReaction } from '@/models/NoteReaction.js';
import { Endpoint } from '@/server/api/endpoint-base.js';
import { NoteEntityService } from '@/core/entities/NoteEntityService.js';
import { DI } from '@/di-symbols.js';
import { FeaturedService } from '@/core/FeaturedService.js';
import { isUserRelated } from '@/misc/is-user-related.js';
import { CacheService } from '@/core/CacheService.js';
import { QueryService } from '@/core/QueryService.js';
import { IdService } from '@/core/IdService.js';
import { ChannelMutingService } from '@/core/ChannelMutingService.js';
import { createRecommendationBudget, getRecommendationSnapshot, recommendationErrors } from '@/core/recommendation-session.js';
import { ApiError } from '@/server/api/error.js';
import { runSearchQuery, searchTimeoutError } from '@/misc/search-query.js';
import type { SchemaType } from '@/misc/json-schema.js';

const CHANNEL_HOT_LIMIT = 500;

export const meta = {
	tags: ['notes'],

	requireCredential: false,
	allowGet: true,
	description: 'For channel hot notes, provide recommendationId and continue with the last returned ID as recommendationCursor. Each session contains up to 500 ranked notes.',
	limit: { duration: 60 * 1000, max: 60 },
	errors: {
		...recommendationErrors,
		searchTimeout: searchTimeoutError,
		noSuchChannel: {
			message: 'No such channel.',
			code: 'NO_SUCH_CHANNEL',
			id: '7ad8216c-41ab-446e-931d-7eaef911bd3c',
		},
	},

	res: {
		type: 'array',
		optional: false, nullable: false,
		items: {
			type: 'object',
			optional: false, nullable: false,
			ref: 'Note',
		},
	},
} as const;

export const paramDef = {
	type: 'object',
	properties: {
		limit: { type: 'integer', minimum: 1, maximum: 100, default: 10 },
		sinceId: { type: 'string', format: 'misskey:id' },
		untilId: { type: 'string', format: 'misskey:id' },
		sinceDate: { type: 'integer' },
		untilDate: { type: 'integer' },
		channelId: { type: 'string', nullable: true, format: 'misskey:id' },
		recommendationId: { type: 'string', pattern: '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-4[0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}$' },
		recommendationCursor: { type: 'string', format: 'misskey:id', maxLength: 32 },
	},
	required: [],
} as const;

@Injectable()
export default class extends Endpoint<typeof meta, typeof paramDef> { // eslint-disable-line import/no-default-export
	private globalNotesRankingCache: string[] = [];
	private globalNotesRankingCacheLastFetchedAt = 0;

	constructor(
		@Inject(DI.notesRepository)
		private notesRepository: NotesRepository,
		@Inject(DI.channelsRepository) private channelsRepository: ChannelsRepository,
		@Inject(DI.redis) private redisClient: Redis,

		private cacheService: CacheService,
		private noteEntityService: NoteEntityService,
		private featuredService: FeaturedService,
		private queryService: QueryService,
		private idService: IdService,
		private channelMutingService: ChannelMutingService,
	) {
		super(meta, paramDef, async (ps, me) => {
			if (ps.recommendationCursor && !ps.recommendationId) throw new ApiError(meta.errors.invalidRecommendationCursor);
			if (ps.recommendationId) {
				if (!ps.channelId) throw new ApiError(meta.errors.noSuchChannel);
				return this.channelHot(ps, me);
			}

			let noteIds: string[];
			if (ps.channelId) {
				noteIds = await this.featuredService.getInChannelNotesRanking(ps.channelId, 50);
			} else {
				if (this.globalNotesRankingCacheLastFetchedAt !== 0 && (Date.now() - this.globalNotesRankingCacheLastFetchedAt < 1000 * 60 * 30)) {
					noteIds = this.globalNotesRankingCache;
				} else {
					noteIds = await this.featuredService.getGlobalNotesRanking(100);
					this.globalNotesRankingCache = noteIds;
					this.globalNotesRankingCacheLastFetchedAt = Date.now();
				}
			}

			if (noteIds.length === 0) {
				return [];
			}

			const [
				userIdsWhoMeMuting,
				blockedUserIds,
			] = me ? await Promise.all([
				this.cacheService.userMutingsCache.fetch(me.id),
				this.cacheService.getBlockedUserIds(me.id),
			]) : [new Set<string>(), new Set<string>()];

			const loadNotes = async (rankingIds: string[]) => {
				if (rankingIds.length === 0) return [];
				const query = this.queryService.makePaginationQuery(this.notesRepository.createQueryBuilder('note'), ps.sinceId, ps.untilId, ps.sinceDate, ps.untilDate)
					.andWhere('note.id IN (:...noteIds)', { noteIds: rankingIds })
					.innerJoinAndSelect('note.user', 'user')
					.leftJoinAndSelect('note.reply', 'reply')
					.leftJoinAndSelect('note.renote', 'renote')
					.leftJoinAndSelect('reply.user', 'replyUser')
					.leftJoinAndSelect('renote.user', 'renoteUser')
					.leftJoinAndSelect('note.channel', 'channel');

				this.queryService.generateBlockedHostQueryForNote(query);
				this.queryService.generateSuspendedUserQueryForNote(query);
				if (ps.channelId) query.andWhere('note.channelId = :channelId', { channelId: ps.channelId });
				if (me == null) this.queryService.generateUgcVisibilityQueryForVisitor(query);

				return (await query.getMany()).filter(note => {
					if (me && isUserRelated(note, blockedUserIds)) return false;
					if (me && isUserRelated(note.renote, blockedUserIds)) return false;
					if (me && isUserRelated(note, userIdsWhoMeMuting)) return false;

					return true;
				});
			};

			let notes = await loadNotes(noteIds);
			// 开发环境重置数据后，缓存可能仍指向已删除的帖子；此时立即读取一次新的精选排行。
			if (notes.length === 0 && !ps.channelId && noteIds.length > 0) {
				noteIds = await this.featuredService.getGlobalNotesRanking(100);
				this.globalNotesRankingCache = noteIds;
				this.globalNotesRankingCacheLastFetchedAt = Date.now();
				notes = await loadNotes(noteIds);
			}

			return await this.noteEntityService.packMany(notes.slice(0, ps.limit), me);
		});
	}

	private async channelHot(ps: SchemaType<typeof paramDef>, me: { id: string } | null) {
		const budget = createRecommendationBudget(ps.limit);
		const channel = await budget.run(() => this.channelsRepository.findOneBy({ id: ps.channelId! }));
		if (!channel) throw new ApiError(meta.errors.noSuchChannel);
		const now = Date.now();
		const query = this.queryService.makePaginationQuery(this.notesRepository.createQueryBuilder('note'), ps.sinceId, ps.untilId, ps.sinceDate, ps.untilDate)
			.andWhere('note.channelId = :hotChannelId', { hotChannelId: channel.id })
			.andWhere("note.visibility = 'public'")
			.andWhere('note.deletedBy IS NULL')
			.andWhere("(note.replyId IS NULL OR note.renoteId IS NOT NULL OR (note.threadId IS NOT NULL AND note.threadId NOT LIKE 'reply-hidden:%'))")
			// 纯转发不另占热门名额；带独立内容的引用保留。
			.andWhere("(note.renoteId IS NULL OR note.text IS NOT NULL OR note.replyId IS NOT NULL OR note.fileIds != '{}' OR note.hasPoll = TRUE OR note.hasRedPacket = TRUE)")
			.innerJoinAndSelect('note.user', 'user')
			.leftJoinAndSelect('note.reply', 'reply')
			.leftJoinAndSelect('note.renote', 'renote')
			.leftJoinAndSelect('reply.user', 'replyUser')
			.leftJoinAndSelect('renote.user', 'renoteUser')
			.leftJoinAndSelect('note.channel', 'channel')
			.andWhere('user.isDeleted = FALSE');
		this.queryService.generateContentVisibilityQuery(query, me, now);
		this.queryService.generateBaseNoteFilteringQuery(query, me);
		if (me == null) this.queryService.generateUgcVisibilityQueryForVisitor(query);
		if (me) {
			this.queryService.generateMutedNoteThreadQuery(query, me);
			// 显式进入的频道仍可查看，引用其他被屏蔽频道的内容继续过滤。
			const muted = (await budget.run(() => this.channelMutingService.list({ requestUserId: me.id }, { idOnly: true })))
				.map(item => item.id).filter(id => id !== channel.id);
			if (muted.length > 0) query.andWhere('(note.renoteChannelId IS NULL OR note.renoteChannelId NOT IN (:...hotMutedChannels))', { hotMutedChannels: muted });
		}
		const scope = JSON.stringify([me?.id ?? null, channel.id, ps.sinceId, ps.untilId, ps.sinceDate, ps.untilDate]);
		const key = `channel:hot:v1:${createHash('sha256').update(scope).digest('hex')}:${ps.recommendationId!.toLowerCase()}`;
		const { snapshot, start } = await budget.run(() => getRecommendationSnapshot(this.redisClient, key, ps.recommendationCursor, async () => {
			const likes = query.subQuery().select('COUNT(*)').from(MiNoteLike, 'hotLike')
				.where('hotLike.noteId = note.id').andWhere('hotLike.userId <> note.userId');
			const reactions = query.subQuery().select('COUNT(DISTINCT hotReaction.userId)').from(MiNoteReaction, 'hotReaction')
				.where('hotReaction.noteId = note.id').andWhere('hotReaction.userId <> note.userId');
			// 与推荐基础热度同量级；同一人的多种表情只计一次，回复最多计 20 条。
			const engagement = `(1 + 2 * LN(1 + ${likes.getQuery()}) + LN(1 + ${reactions.getQuery()})
				+ 1.2 * LN(1 + GREATEST(0, note.renoteCount)) + 0.3 * LN(1 + LEAST(20, GREATEST(0, note.repliesCount))))`;
			const age = `GREATEST(0, :hotNow - (${this.idService.getTimeFromIdSql('note.id')})) / 604800000.0`;
			const ranking = query.clone().select('note.id', 'id')
				.addSelect(`${engagement} / POWER(1 + ${age}, 1.25)`, 'hot_score')
				.setParameter('hotNow', now).orderBy('hot_score', 'DESC').addOrderBy('note.id', 'DESC').limit(CHANNEL_HOT_LIMIT);
			const rows = await budget.run(() => runSearchQuery<{ id: string }>(ranking, { raw: true, master: true, deadline: budget.deadline }));
			const ids = rows.map(row => row.id);
			return { ids, contentIds: ids, beforeId: null, exhausted: true };
		}));
		const notes: MiNote[] = [];
		const batchSize = Math.max(50, ps.limit);
		// 快照只保存排序。每页重查权限和删除状态，补足可见条目，且不再按时间重排。
		for (let position = start; position < snapshot.ids.length && notes.length < ps.limit; position += batchSize) {
			const ids = snapshot.ids.slice(position, position + batchSize);
			const visible = await budget.run(() => runSearchQuery(query.clone().andWhere('note.id IN (:...hotNoteIds)', { hotNoteIds: ids })
				.limit(ids.length), { master: true, deadline: budget.deadline }));
			const byId = new Map(visible.map(note => [note.id, note]));
			for (const id of ids) {
				const note = byId.get(id);
				if (note) notes.push(note);
				if (notes.length === ps.limit) break;
			}
		}
		return budget.run(() => this.noteEntityService.packMany(notes, me));
	}
}

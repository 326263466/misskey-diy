/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { createHash } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import { In } from 'typeorm';
import type { ObjectLiteral, SelectQueryBuilder } from 'typeorm';
import type { Redis } from 'ioredis';
import type { FollowingsRepository, NotesRepository } from '@/models/_.js';
import { MiNote } from '@/models/Note.js';
import { MiNoteLike } from '@/models/NoteLike.js';
import { MiNoteFavorite } from '@/models/NoteFavorite.js';
import { MiNoteReaction } from '@/models/NoteReaction.js';
import { MiDriveFile } from '@/models/DriveFile.js';
import { Endpoint } from '@/server/api/endpoint-base.js';
import { ApiError } from '@/server/api/error.js';
import { QueryService } from '@/core/QueryService.js';
import { NoteEntityService } from '@/core/entities/NoteEntityService.js';
import { RoleService } from '@/core/RoleService.js';
import { IdService } from '@/core/IdService.js';
import { ChannelMutingService } from '@/core/ChannelMutingService.js';
import { RecommendationContentService } from '@/core/RecommendationContentService.js';
import type { RecommendationContent, RecommendationContentInteraction } from '@/core/RecommendationContentService.js';
import { selectRecommendationHistory } from '@/core/recommendation-content.js';
import { SearchIndexService } from '@/core/SearchIndexService.js';
import ActiveUsersChart from '@/core/chart/charts/active-users.js';
import { buildNoteInterests, rankNotes } from '@/core/note-recommendation.js';
import type { NoteRecommendationCandidate, NoteRecommendationInteraction } from '@/core/note-recommendation.js';
import { advanceRecommendationSource, createRecommendationBudget, extendRecommendationSnapshot, getRecommendationSnapshot, recordRecommendationAliases, recommendationErrors } from '@/core/recommendation-session.js';
import type { RecommendationBatch, RecommendationBudget, RecommendationSourceState } from '@/core/recommendation-session.js';
import { DI } from '@/di-symbols.js';
import { DELETED_REPLY_THREAD_PREFIX } from '@/misc/is-reply.js';
import { isQuote, isRenote } from '@/misc/is-renote.js';
import { runSearchQuery, searchTimeoutError } from '@/misc/search-query.js';
import type { SchemaType } from '@/misc/json-schema.js';

const DAY = 24 * 60 * 60 * 1000;
// 与 isQuote 保持一致；引用有自己的内容，纯转发沿用原帖的曝光与作者。
const PURE_RENOTE = "(note.renoteId IS NOT NULL AND note.text IS NULL AND note.replyId IS NULL AND note.fileIds = '{}' AND note.hasPoll = FALSE AND note.hasRedPacket = FALSE)";
const contentColumn = (column: string): string => `CASE WHEN ${PURE_RENOTE} THEN renote.${column} ELSE note.${column} END`;

type RecallCandidate = Omit<NoteRecommendationCandidate, 'createdAt' | 'likeCount'> & {
	contentId: string;
	contentAuthorId: string;
};

type NoteInterests = {
	metadata: ReturnType<typeof buildNoteInterests>;
	trusted: RecommendationContentInteraction[];
};

type TextRecall = {
	candidates: RecallCandidate[];
	ranks: { confidence: number; ranks: ReadonlyMap<string, number> }[];
};

export const meta = {
	tags: ['notes'],
	description: 'Recommend public notes using a fixed session. Continue with the last returned note ID as recommendationCursor.',
	requireCredential: false,
	kind: 'read:account',
	limit: { duration: 60 * 1000, max: 60 },
	errors: {
		...recommendationErrors,
		gtlDisabled: {
			message: 'Global timeline has been disabled.',
			code: 'GTL_DISABLED',
			id: '6757b763-44c6-4e87-9db2-1665905cc408',
		},
		ltlDisabled: {
			message: 'Local timeline has been disabled.',
			code: 'LTL_DISABLED',
			id: '65ca6eda-4ff5-48f6-989d-bb47a74d6433',
		},
		noSuchNote: {
			message: 'No such note.',
			code: 'NO_SUCH_NOTE',
			id: 'a23d685c-40c9-4050-85f8-9096b5be26ad',
		},
		searchTimeout: searchTimeoutError,
	},
	res: {
		type: 'array', optional: false, nullable: false,
		items: { type: 'object', optional: false, nullable: false, ref: 'Note' },
	},
} as const;

export const paramDef = {
	type: 'object',
	properties: {
		scope: { type: 'string', enum: ['global', 'local'], default: 'global' },
		withFiles: { type: 'boolean', default: false },
		withRenotes: { type: 'boolean', default: true },
		withSensitive: { type: 'boolean', default: true },
		sourceNoteId: { type: 'string', format: 'misskey:id', maxLength: 32 },
		limit: { type: 'integer', minimum: 1, maximum: 100, default: 20 },
		recommendationId: { type: 'string', pattern: '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-4[0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}$' },
		recommendationCursor: { type: 'string', format: 'misskey:id', maxLength: 32 },
	},
	required: ['recommendationId'],
} as const;

@Injectable()
export default class extends Endpoint<typeof meta, typeof paramDef> { // eslint-disable-line import/no-default-export
	constructor(
		@Inject(DI.notesRepository) private notesRepository: NotesRepository,
		@Inject(DI.followingsRepository) private followingsRepository: FollowingsRepository,
		@Inject(DI.redis) private redisClient: Redis,
		private noteEntityService: NoteEntityService,
		private queryService: QueryService,
		private roleService: RoleService,
		private idService: IdService,
		private channelMutingService: ChannelMutingService,
		private activeUsersChart: ActiveUsersChart,
		private recommendationContentService: RecommendationContentService,
		private searchIndexService: SearchIndexService,
	) {
		super(meta, paramDef, async (ps, me) => {
			const budget = createRecommendationBudget(ps.limit);
			const policies = await budget.run(() => this.roleService.getUserPolicies(me?.id ?? null));
			if (ps.scope === 'global' && !policies.gtlAvailable) throw new ApiError(meta.errors.gtlDisabled);
			if (ps.scope === 'local' && !policies.ltlAvailable) throw new ApiError(meta.errors.ltlDisabled);
			const now = Date.now();
			const readableQuery = this.notesRepository.createQueryBuilder('note')
				.innerJoinAndSelect('note.user', 'user')
				.leftJoinAndSelect('note.reply', 'reply')
				.leftJoinAndSelect('note.renote', 'renote')
				.leftJoinAndSelect('reply.user', 'replyUser')
				.leftJoinAndSelect('renote.user', 'renoteUser')
				.leftJoinAndSelect('note.channel', 'channel')
				.where('user.isDeleted = FALSE');
			this.queryService.generateContentVisibilityQuery(readableQuery, me, now);
			if (me == null) this.queryService.generateUgcVisibilityQueryForVisitor(readableQuery);
			const sourceQuery = readableQuery.clone();
			if (ps.sourceNoteId) {
				this.queryService.generateDeletedReplyQuery(sourceQuery);
				this.queryService.generateBlockedHostQueryForNote(sourceQuery);
				this.queryService.generateSuspendedUserQueryForNote(sourceQuery);
				if (me) {
					this.queryService.generateBlockedUserQueryForNotes(sourceQuery, me);
					this.queryService.generateBlockedUserQueryForNotes(sourceQuery, me, { noteColumn: 'renote' });
				}
			}
			this.queryService.generateBaseNoteFilteringQuery(readableQuery, me);
			if (me) {
				this.queryService.generateMutedUserRenotesQueryForNotes(readableQuery, me);
				this.queryService.generateMutedNoteThreadQuery(readableQuery, me);
				const mutedChannelIds = (await budget.run(() => this.channelMutingService.list({ requestUserId: me.id }, { idOnly: true }))).map(channel => channel.id);
				if (mutedChannelIds.length > 0) {
					for (const column of ['channelId', 'renoteChannelId']) {
						readableQuery.andWhere(`(note.${column} IS NULL OR note.${column} NOT IN (:...mutedChannelIds))`, { mutedChannelIds });
					}
				}
			}
			// 详情源可读即可，不能把候选的本地、附件或公开范围套到源内容上。
			const source = ps.sourceNoteId ? await this.sourceContent(sourceQuery, ps.sourceNoteId, budget) : null;
			const visibleQuery = readableQuery.clone()
				.andWhere("note.visibility = 'public'")
				.andWhere("(note.replyId IS NULL OR note.renoteId IS NOT NULL OR (note.threadId IS NOT NULL AND note.threadId NOT LIKE 'reply-hidden:%'))");
			const readableIds = readableQuery.clone().select('note.id');
			visibleQuery.andWhere(`(NOT ${PURE_RENOTE} OR renote.id IN (${readableIds.getQuery()}))`).setParameters(readableIds.getParameters());
			if (ps.scope === 'local') visibleQuery.andWhere('note.userHost IS NULL');
			const query = visibleQuery.clone();
			if (source) query.andWhere(`(${contentColumn('id')}) != :recommendationSourceId`, { recommendationSourceId: source.id });
			if (ps.withFiles) query.andWhere("note.fileIds != '{}'");
			if (!ps.withRenotes) {
				query.andWhere(`NOT ${PURE_RENOTE}`);
			}
			if (!ps.withSensitive) {
				const sensitiveFiles = query.subQuery().select('1').from(MiDriveFile, 'sensitiveFile')
					.where('sensitiveFile.isSensitive = TRUE')
					.andWhere('(sensitiveFile.id = ANY(note.fileIds) OR sensitiveFile.id = ANY(renote.fileIds))');
				query.andWhere(`NOT EXISTS ${sensitiveFiles.getQuery()}`);
			}
			const notes = await this.recommended(query, visibleQuery, ps, me, now, source, budget);
			process.nextTick(() => {
				if (me) this.activeUsersChart.read(me);
			});
			return notes;
		});
	}

	private accountRows(budget: RecommendationBudget, count: number): void {
		budget.check();
		if (count > 0 && budget.take(count) < count) throw new ApiError(meta.errors.recommendationUnavailable);
	}

	private async rawRows<R extends ObjectLiteral>(query: SelectQueryBuilder<ObjectLiteral>, budget: RecommendationBudget, reserved = false): Promise<R[]> {
		budget.check();
		const rows = await budget.run(() => runSearchQuery<R>(query, { raw: true, master: true, deadline: budget.deadline }));
		if (reserved) budget.check();
		else this.accountRows(budget, rows.length);
		return rows;
	}

	private async sourceContent(query: SelectQueryBuilder<MiNote>, sourceNoteId: string, budget: RecommendationBudget): Promise<RecommendationContent> {
		const load = async (id: string) => {
			const notes = await budget.run(() => runSearchQuery(query.clone().andWhere('note.id = :sourceNoteId', { sourceNoteId: id }).limit(1), { master: true, deadline: budget.deadline }));
			this.accountRows(budget, notes.length);
			if (notes.length === 0) throw new ApiError(meta.errors.noSuchNote);
			return notes[0];
		};
		let note = await load(sourceNoteId);
		if (isRenote(note) && !isQuote(note)) note = await load(note.renoteId);
		return { kind: 'notes', id: note.id, userId: note.userId, text: note.text, tags: note.tags };
	}

	private candidateQuery(query: SelectQueryBuilder<MiNote>): SelectQueryBuilder<MiNote> {
		return query.clone()
			.select('note.id', 'id').addSelect('note.userId', 'userId').addSelect('note.renoteId', 'renoteId')
			.addSelect(contentColumn('id'), 'contentId').addSelect(contentColumn('userId'), 'contentAuthorId')
			.addSelect(contentColumn('tags'), 'tags').addSelect(contentColumn('reactions'), 'reactions')
			.addSelect(contentColumn('renoteCount'), 'renoteCount').addSelect(contentColumn('repliesCount'), 'repliesCount')
			.andWhere(`(NOT ${PURE_RENOTE} OR renote.id IS NOT NULL)`);
	}

	private interactionQueries(query: SelectQueryBuilder<MiNote>, viewerId: string): SelectQueryBuilder<MiNote>[] {
		const interactionQuery = query.clone()
			.andWhere(`interaction.userId = :interactionViewer AND (${contentColumn('userId')}) != :interactionViewer`, { interactionViewer: viewerId })
			.andWhere(`(NOT ${PURE_RENOTE} OR renote.id IS NOT NULL)`);
		const noteInteraction = (column: 'replyId' | 'renoteId') => interactionQuery.clone()
			.innerJoin(MiNote, 'interaction', `interaction.${column} = note.id`)
			// 普通评论表达兴趣；删除后留下的占位记录不能继续贡献信号。
			.andWhere('(interaction.threadId IS NULL OR interaction.threadId NOT LIKE :deletedInteractionPrefix)', { deletedInteractionPrefix: `${DELETED_REPLY_THREAD_PREFIX}%` });
		return [
			interactionQuery.clone().innerJoin(MiNoteLike, 'interaction', 'interaction.noteId = note.id'),
			interactionQuery.clone().innerJoin(MiNoteFavorite, 'interaction', 'interaction.noteId = note.id'),
			interactionQuery.clone().innerJoin(MiNoteReaction, 'interaction', 'interaction.noteId = note.id'),
			noteInteraction('replyId'),
			noteInteraction('renoteId'),
		];
	}

	private async interests(visibleQuery: SelectQueryBuilder<MiNote>, viewerId: string | null, now: number, budget: RecommendationBudget): Promise<NoteInterests> {
		if (viewerId === null) return { metadata: buildNoteInterests([], now), trusted: [] };
		const interactionQuery = visibleQuery.clone()
			.select(contentColumn('id'), 'id').addSelect(contentColumn('userId'), 'userId').addSelect(contentColumn('tags'), 'tags')
			.addSelect('interaction.id', 'interactionId')
			.andWhere('interaction.id >= :interactionBoundary', { interactionBoundary: this.idService.getTimeBoundary(now - 90 * DAY) })
			.orderBy('interaction.id', 'DESC').limit(50);
		type Interaction = Pick<MiNote, 'id' | 'userId' | 'tags'> & { interactionId: string };
		// 多次回应或回复同一内容仍只取最强信号；纯转发归到原作者和原标签。
		const [likes, favorites, reactions, replies, renotes] = await Promise.all(this.interactionQueries(interactionQuery, viewerId)
			.map(source => this.rawRows<Interaction>(source, budget)));
		const interactions: NoteRecommendationInteraction[] = [
			...[...likes, ...reactions].map(row => ({ ...row, interactedAt: this.idService.parse(row.interactionId).date.getTime(), weight: 1 as const })),
			...[...favorites, ...replies, ...renotes].map(row => ({ ...row, interactedAt: this.idService.parse(row.interactionId).date.getTime(), weight: 2 as const })),
		];
		// 参与讨论仍影响原有排序；正文兴趣只依据明确点赞和收藏。
		const trusted = (rows: Interaction[], weight: 1 | 2): RecommendationContentInteraction[] => rows.map(row => ({
			content: { kind: 'notes', id: row.id, userId: row.userId, text: null, tags: row.tags },
			interactedAt: this.idService.parse(row.interactionId).date.getTime(), weight,
		}));
		return { metadata: buildNoteInterests(interactions, now), trusted: [...trusted(likes, 1), ...trusted(favorites, 2)] };
	}

	private async textInterests(
		query: SelectQueryBuilder<MiNote>, interactions: RecommendationContentInteraction[], viewerId: string | null,
		now: number, budget: RecommendationBudget,
	): Promise<RecommendationContentInteraction[]> {
		const contentIds = selectRecommendationHistory(interactions, now, viewerId).map(item => item.content.id);
		if (contentIds.length === 0) return [];
		// 先分散历史主题，再读取少量正文；每页不搬运所有历史全文。
		const contents = await this.rawRows<Pick<MiNote, 'id' | 'userId' | 'text' | 'tags'>>(query.clone()
			.select(contentColumn('id'), 'id').addSelect(contentColumn('userId'), 'userId')
			.addSelect(contentColumn('text'), 'text').addSelect(contentColumn('tags'), 'tags')
			.andWhere(`(${contentColumn('id')}) IN (:...interestContentIds)`, { interestContentIds: contentIds })
			.distinctOn([contentColumn('id')]).orderBy(contentColumn('id'), 'ASC').addOrderBy('note.id', 'DESC').limit(contentIds.length), budget);
		const byId = new Map(contents.map(content => [content.id, content]));
		return interactions.flatMap(interaction => {
			const content = byId.get(interaction.content.id);
			return content ? [{ ...interaction, content: { kind: 'notes' as const, ...content } }] : [];
		});
	}

	private async interactedIds(viewerId: string | null, contentIds: string[], budget: RecommendationBudget): Promise<Set<string>> {
		if (viewerId === null || contentIds.length === 0) return new Set();
		// 候选内容已通过可见性过滤；这里只查自己的现存互动，不能因包装不符合当前时间线而漏掉原帖。
		const query = this.notesRepository.createQueryBuilder('note').leftJoin('note.renote', 'renote')
			.select(contentColumn('id'), 'id').distinct(true)
			.where('(note.id IN (:...interactedContentIds) OR note.renoteId IN (:...interactedContentIds))', { interactedContentIds: contentIds })
			.andWhere(`(${contentColumn('id')}) IN (:...interactedContentIds)`)
			.andWhere('(note.threadId IS NULL OR note.threadId NOT LIKE :deletedInteractionTargetPrefix)', { deletedInteractionTargetPrefix: `${DELETED_REPLY_THREAD_PREFIX}%` })
			.limit(contentIds.length);
		const rows = await Promise.all(this.interactionQueries(query, viewerId)
			.map(source => this.rawRows<{ id: string }>(source, budget)));
		return new Set(rows.flat().map(row => row.id));
	}

	private async recall(
		query: SelectQueryBuilder<MiNote>, viewerId: string | null, now: number, beforeId: string | null,
		knownContentIds: ReadonlySet<string>, sourceSize: number, budget: RecommendationBudget,
	): Promise<RecallCandidate[]> {
		const source = this.candidateQuery(query)
			.andWhere('note.id >= :recallSinceId', { recallSinceId: this.idService.getTimeBoundary(now - 30 * DAY) });
		if (beforeId) source.andWhere('note.id < :recallBeforeId', { recallBeforeId: beforeId });
		if (knownContentIds.size > 0) source.andWhere(`(${contentColumn('id')}) <> ALL(CAST(:knownRecallContentIds AS varchar[]))`, { knownRecallContentIds: [...knownContentIds] });
		// 先按原内容选最新可见代表，再按来源排序限额，避免转发包装占满召回名额。
		const uniqueSource = (candidates: SelectQueryBuilder<MiNote>, order = 'recall.id') => {
			const unique = candidates.distinctOn([contentColumn('id')]).orderBy(contentColumn('id'), 'ASC').addOrderBy('note.id', 'DESC');
			return this.notesRepository.manager.createQueryBuilder()
				.addCommonTableExpression(unique, 'recall_candidates')
				.select('recall.*').from('recall_candidates', 'recall').setParameters(unique.getParameters())
				.orderBy(order, 'DESC').addOrderBy('recall.id', 'DESC');
		};
		const queries: ReturnType<typeof uniqueSource>[] = [];
		if (viewerId) {
			queries.push(uniqueSource(source.clone().andWhere(`(${contentColumn('userId')}) IN (SELECT "followeeId" FROM following WHERE "followerId" = :recallViewerId)`, { recallViewerId: viewerId })));
		}
		// 热度仅用于有界召回；进入候选后仍按兴趣、新鲜度和多样性统一排序。
		const likes = '(SELECT COUNT(*) FROM note_like AS recall_like WHERE recall_like."noteId" = recall."contentId")';
		const reactions = '(SELECT COALESCE(SUM(GREATEST(value::numeric, 0)), 0) FROM jsonb_each_text(recall.reactions))';
		const popularity = `2 * LN(1 + ${likes}) + LN(1 + ${reactions}) + 1.2 * LN(1 + GREATEST(recall."renoteCount", 0)) + 0.3 * LN(1 + LEAST(20, GREATEST(recall."repliesCount", 0)))`;
		queries.push(uniqueSource(source.clone(), popularity));
		const deadline = Math.min(budget.deadline, Date.now() + 1200);
		const sources = await Promise.all(queries.map(async recall => {
			const limit = budget.take(sourceSize);
			try {
				const candidates = await budget.run(() => runSearchQuery<RecallCandidate>(recall.limit(limit), { raw: true, master: true, deadline }));
				budget.check();
				return candidates;
			} catch (error) {
				budget.check();
				if (error instanceof ApiError && error.code === searchTimeoutError.code) return [];
				throw error;
			}
		}));
		return sources.flat();
	}

	private async recallText(
		query: SelectQueryBuilder<MiNote>, state: RecommendationSourceState, knownContentIds: ReadonlySet<string>,
		maximum: number, budget: RecommendationBudget, initial: boolean,
	): Promise<TextRecall> {
		const result: TextRecall = { candidates: [], ranks: [] };
		const recalled = new Set<string>();
		let progressed = false;
		const active = state.queries.map((_query, index) => index).filter(index => !state.exhausted[index]);
		for (const [position, index] of active.entries()) {
			const target = Math.max(1, Math.floor(maximum / active.length) + (position < maximum % active.length ? 1 : 0));
			const allowance = budget.take(target);
			const reserve = state.queries[index].fallbackText ? Math.min(8, allowance - 1, Math.max(1, Math.floor(allowance / 4))) : 0;
			const collect = async (limit: number) => {
				const topic = state.queries[index];
				const ids = await budget.run(() => this.searchIndexService.searchRecommendationIds('notes', topic.text, {
					limit, offset: state.offsets[index], deadline: budget.deadline,
				}));
				if (ids === null) return null;
				// 索引只提供 ID；原帖和本地转发都须通过当前完整权限与筛选。
				const candidates = ids.length === 0 ? [] : await this.rawRows<RecallCandidate>(this.candidateQuery(query)
					.andWhere(`(note.id IN (:...textRecallIds) OR (${contentColumn('id')}) IN (:...textRecallIds))`, { textRecallIds: ids })
					.distinctOn([contentColumn('id')]).orderBy(contentColumn('id'), 'ASC').addOrderBy('note.id', 'DESC').limit(ids.length), budget);
				const byId = new Map<string, RecallCandidate>();
				for (const candidate of candidates) {
					if (knownContentIds.has(candidate.contentId)) continue;
					byId.set(candidate.id, candidate);
					byId.set(candidate.contentId, candidate);
				}
				const ranks = new Map<string, number>();
				for (const id of ids) {
					const candidate = byId.get(id);
					if (!candidate || ranks.has(candidate.contentId)) continue;
					ranks.set(candidate.contentId, ranks.size + 1);
					if (!recalled.has(candidate.contentId)) {
						recalled.add(candidate.contentId);
						result.candidates.push(candidate);
					}
				}
				result.ranks.push({ confidence: topic.confidence, ranks });
				state.offsets[index] += ids.length;
				state.exhausted[index] = ids.length < limit;
				progressed = true;
				return { rawCount: ids.length, matched: ranks.size };
			};
			const strict = await collect(allowance - reserve);
			if (strict === null) {
				if (!initial) throw new ApiError(meta.errors.recommendationUnavailable);
				// 先保存已完成的来源；后续补页重试失败来源，不能抹掉已有相关性。
				if (progressed) return result;
				if (state.mode === 'text') {
					state.mode = 'legacy';
					state.queries = [];
					state.offsets = [];
					state.exhausted = [];
				} else {
					state.exhausted = state.queries.map(() => true);
				}
				return { candidates: [], ranks: [] };
			}
			if (strict.matched >= target || !advanceRecommendationSource(state, index)) continue;
			if (strict.matched === 0) {
				// 两阶段共用原始命中配额；严格结果为空时首窗也能尝试补充。
				// 有严格结果则先保存本窗，详情不足一页时由下一批继续补充。
				if (await collect(allowance - strict.rawCount) === null) {
					if (!initial) throw new ApiError(meta.errors.recommendationUnavailable);
					return result;
				}
			}
		}
		return result;
	}

	private async seenIds(viewerId: string | null, contentIds: string[]): Promise<Set<string>> {
		if (viewerId === null || contentIds.length === 0 || this.redisClient.status !== 'ready') return new Set();
		let timeout: NodeJS.Timeout | undefined;
		try {
			const views = await Promise.race([
				this.redisClient.mget(...contentIds.map(id => `noteView:${viewerId}:${id}`)),
				new Promise<null[]>(resolve => { timeout = setTimeout(() => resolve([]), 200); }),
			]);
			return new Set(contentIds.filter((_id, index) => views[index] != null));
		} catch {
			// 曝光统计不可用时仍可排序，不能让列表一直等待偏好缓存。
			return new Set();
		} finally {
			clearTimeout(timeout);
		}
	}

	private async rankBatch(
		query: SelectQueryBuilder<MiNote>, me: { id: string } | null, now: number,
		beforeId: string | null, knownContentIds: ReadonlySet<string>, interests: ReturnType<typeof buildNoteInterests>,
		explorationSeed: string, pageSize: number, state: RecommendationSourceState, budget: RecommendationBudget, initial: boolean,
	): Promise<RecommendationBatch> {
		const maximum = Math.min(240, Math.max(60, 6 * pageSize));
		const text = state.mode === 'legacy' ? { candidates: [], ranks: [] } : await this.recallText(query, state, knownContentIds,
			state.mode === 'related' ? maximum : Math.floor(maximum / 3), budget, initial);
		const recalled = state.mode === 'related' ? [] : await this.recall(query, me?.id ?? null, now, beforeId, knownContentIds, Math.floor(maximum / 6), budget);
		const supplements = [...new Map([...text.candidates, ...recalled].map(note => [note.contentId, note])).values()];
		let batch: RecallCandidate[] = [];
		let boundary = beforeId;
		let timelineExhausted = true;
		if (state.mode !== 'related') {
			// 未用来源配额回到时间扫描；正文命中的旧内容不能推进时间游标。
			const limit = budget.take(Math.max(1, maximum - supplements.length) + 1);
			if (limit < 2) throw new ApiError(meta.errors.recommendationUnavailable);
			const source = this.candidateQuery(query).orderBy('note.id', 'DESC').limit(limit);
			if (beforeId) source.andWhere('note.id < :recommendationBeforeId', { recommendationBeforeId: beforeId });
			const sourceNotes = await this.rawRows<RecallCandidate>(source, budget, true);
			batch = sourceNotes.slice(0, limit - 1);
			boundary = batch.at(-1)?.id ?? beforeId;
			timelineExhausted = sourceNotes.length < limit;
		}
		const candidates = [...new Map([...batch, ...supplements].map(note => [note.id, note])).values()];
		const originalIds = [...new Set(candidates.filter(note => note.id !== note.contentId).map(note => note.contentId))];
		// 优先把可见原帖存为稳定代表；转发包装随后删除也不会挡住原帖。
		// 原帖必须通过完整筛选，本地转发不能借此带入远端原帖。
		const originals = originalIds.length > 0 ? await this.rawRows<RecallCandidate>(this.candidateQuery(query)
			.andWhere('note.id IN (:...canonicalNoteIds)', { canonicalNoteIds: originalIds }).limit(originalIds.length), budget) : [];
		const canonical = new Map(originals.map(note => [note.id, note]));
		const representatives = new Map<string, RecallCandidate>();
		for (const note of candidates) {
			const representative = canonical.get(note.contentId) ?? note;
			if (!representatives.has(representative.contentId)) representatives.set(representative.contentId, representative);
		}
		const notes = [...representatives.values()].filter(note => !knownContentIds.has(note.contentId))
			.map(note => ({ ...note, createdAt: this.idService.parse(note.contentId).date.getTime() }));
		const contentIds = notes.map(note => note.contentId);
		const result: RecommendationBatch = {
			ids: [], contentIds, beforeId: boundary,
			exhausted: state.mode === 'related' ? state.exhausted.every(Boolean) : timelineExhausted, state,
		};
		if (notes.length === 0) return result;
		const noteIds = contentIds;
		const likeQuery = this.notesRepository.manager.getRepository(MiNoteLike).createQueryBuilder('noteLike')
			.select('noteLike.noteId', 'noteId').addSelect('COUNT(*)', 'count')
			.where('noteLike.noteId IN (:...noteIds)', { noteIds })
			.groupBy('noteLike.noteId').limit(noteIds.length);
		if (me) this.queryService.generateBlockedUserQuery(likeQuery, me, 'noteLike.userId');
		const [likeCounts, followings, seenIds, interactedIds] = await Promise.all([
			this.rawRows<{ noteId: string; count: string }>(likeQuery, budget),
			me ? budget.run(() => this.followingsRepository.find({
				where: { followerId: me.id, followeeId: In([...new Set(notes.map(note => note.contentAuthorId))]) },
				select: { followeeId: true },
			})) : Promise.resolve([]),
			budget.run(() => this.seenIds(me?.id ?? null, contentIds)),
			this.interactedIds(me?.id ?? null, contentIds, budget),
		]);
		this.accountRows(budget, followings.length);
		const countById = new Map(likeCounts.map(row => [row.noteId, Number(row.count)]));
		const rankedCandidates: NoteRecommendationCandidate[] = notes.map(note => ({
			...note, likeCount: countById.get(note.contentId) ?? 0,
		}));
		result.ids = rankNotes(rankedCandidates, {
			followedAuthors: new Set(followings.map(following => following.followeeId)),
			interests: { ...interests, interactedIds: new Set([...interests.interactedIds, ...interactedIds]) },
			seenIds, viewerId: me?.id ?? null, now, explorationSeed, textRanks: text.ranks, detail: state.mode === 'related',
		});
		const fallbacks = notes.filter(note => note.id !== note.contentId).map(note => [note.id, note.contentId]);
		if (fallbacks.length > 0) result.fallbacks = Object.fromEntries(fallbacks);
		budget.check();
		return result;
	}

	private async recommended(
		query: SelectQueryBuilder<MiNote>, visibleQuery: SelectQueryBuilder<MiNote>, ps: SchemaType<typeof paramDef>, me: { id: string } | null,
		now: number, source: RecommendationContent | null, budget: RecommendationBudget,
	) {
		const scope = JSON.stringify([me?.id ?? null, ps.scope, ps.withFiles, ps.withRenotes, ps.withSensitive, ps.sourceNoteId ?? null]);
		const key = `note:recommendation:v5:${createHash('sha256').update(scope).digest('hex')}:${ps.recommendationId.toLowerCase()}`;
		let interests: Promise<NoteInterests> | undefined;
		const loadBatch = async (beforeId: string | null, knownContentIds: ReadonlySet<string>, state?: RecommendationSourceState) => {
			interests ??= this.interests(visibleQuery, me?.id ?? null, now, budget);
			const loaded = await interests;
			let nextState: RecommendationSourceState;
			if (state) {
				nextState = { mode: state.mode, queries: state.queries.map(query => ({ ...query })), offsets: [...state.offsets], exhausted: [...state.exhausted] };
			} else {
				const queries = this.searchIndexService.provider !== 'meilisearch' ? [] : source
					? [await budget.run(() => this.recommendationContentService.getSourceQuery(source, { deadline: budget.deadline }))].filter(query => query !== null)
					: await budget.run(async () => this.recommendationContentService.buildQueries(
						await this.textInterests(visibleQuery, loaded.trusted, me?.id ?? null, now, budget), now, me?.id ?? null, { deadline: budget.deadline },
					));
				nextState = {
					mode: source ? 'related' : queries.length > 0 ? 'text' : 'legacy', queries,
					offsets: queries.map(() => 0), exhausted: queries.map(() => false),
				};
			}
			return this.rankBatch(query, me, now, beforeId, knownContentIds, loaded.metadata, ps.recommendationId.toLowerCase(), ps.limit, nextState, budget, state === undefined);
		};
		const initial = await budget.run(() => getRecommendationSnapshot(this.redisClient, key, ps.recommendationCursor, loadBatch));
		let snapshot = initial.snapshot;
		let position = initial.start;
		const notes: MiNote[] = [];
		const aliases: Record<string, string> = {};
		const batchSize = Math.max(50, ps.limit * 2);
		// 快照只存顺序，每一页从主库重新过滤权限、删除和个人屏蔽，并继续补批。
		while (notes.length < ps.limit) {
			budget.check();
			if (position >= snapshot.ids.length) {
				if (snapshot.exhausted) break;
				snapshot = await budget.run(() => extendRecommendationSnapshot(this.redisClient, key, snapshot, loadBatch));
				continue;
			}
			const batch = snapshot.ids.slice(position, position + batchSize);
			const visible = await budget.run(() => runSearchQuery(query.clone().andWhere('note.id IN (:...recommendationIds)', { recommendationIds: batch }).limit(batch.length), { master: true, deadline: budget.deadline }));
			this.accountRows(budget, visible.length);
			const found = new Map(visible.map(note => [note.id, note]));
			const missingContentIds = batch.filter(id => !found.has(id) && snapshot.fallbacks?.[id] != null).map(id => snapshot.fallbacks![id]);
			// 本地流可能只能展示远端原帖的本地转发。包装失效时，按同样权限找仍可见的包装。
			const replacements = missingContentIds.length === 0 ? [] : await budget.run(() => runSearchQuery(query.clone()
				.andWhere(PURE_RENOTE)
				.andWhere('note.renoteId IN (:...replacementContentIds)', { replacementContentIds: missingContentIds })
				.andWhere('note.id <> ALL(CAST(:representativeIds AS varchar[]))', { representativeIds: snapshot.ids })
				.distinctOn(['note.renoteId']).orderBy('note.renoteId', 'ASC').addOrderBy('note.id', 'DESC').limit(missingContentIds.length), { master: true, deadline: budget.deadline }));
			this.accountRows(budget, replacements.length);
			const replacementByContent = new Map(replacements.map(note => [note.renoteId, note]));
			for (const id of batch) {
				const note = found.get(id) ?? replacementByContent.get(snapshot.fallbacks?.[id] ?? null);
				if (note) {
					if (note.id !== id && snapshot.aliases?.[note.id] != null && snapshot.aliases[note.id] !== id) continue;
					notes.push(note);
					if (note.id !== id) aliases[note.id] = id;
				}
				if (notes.length === ps.limit) break;
			}
			position += batch.length;
		}
		if (Object.keys(aliases).length > 0) await budget.run(() => recordRecommendationAliases(this.redisClient, key, snapshot, aliases));
		return budget.run(() => this.noteEntityService.packMany(notes, me));
	}
}

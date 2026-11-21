/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { createHash } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import { In } from 'typeorm';
import type { SelectQueryBuilder } from 'typeorm';
import type { Redis } from 'ioredis';
import { Endpoint } from '@/server/api/endpoint-base.js';
import { QueryService } from '@/core/QueryService.js';
import { RoleService } from '@/core/RoleService.js';
import { SearchIndexService, searchFilterValue } from '@/core/SearchIndexService.js';
import { PageEntityService } from '@/core/entities/PageEntityService.js';
import { IdService } from '@/core/IdService.js';
import { ArticleService } from '@/core/ArticleService.js';
import { ArticleEngagementService } from '@/core/ArticleEngagementService.js';
import { RecommendationContentService } from '@/core/RecommendationContentService.js';
import { selectRecommendationHistory } from '@/core/recommendation-content.js';
import { buildArticleInterests, rankArticles } from '@/core/article-recommendation.js';
import type { ArticleRecommendationCandidate, ArticleRecommendationInteraction } from '@/core/article-recommendation.js';
import { advanceRecommendationSource, createRecommendationBudget, extendRecommendationSnapshot, getRecommendationSnapshot, recommendationErrors } from '@/core/recommendation-session.js';
import type { RecommendationBatch, RecommendationSourceState } from '@/core/recommendation-session.js';
import type { FollowingsRepository, MiPage, PagesRepository } from '@/models/_.js';
import { DI } from '@/di-symbols.js';
import { articleCategoryIdSchema } from '@/models/Page.js';
import { MiPageLike } from '@/models/PageLike.js';
import { MiArticleFavorite } from '@/models/ArticleFavorite.js';
import { normalizeTag } from '@/misc/normalize-tag.js';
import { sqlLikeEscape } from '@/misc/sql-like-escape.js';
import { runSearchQuery, searchTimeoutError, searchProviderErrors } from '@/misc/search-query.js';
import type { DatabaseSearchProvider } from '@/misc/search-query.js';
import { articleTagsSchema } from '@/misc/article-tags.js';
import type { SchemaType } from '@/misc/json-schema.js';
import { ApiError } from '@/server/api/error.js';
import { articleApiErrors, throwArticleApiError } from '@/server/api/article-errors.js';

const RECALL_MAX_AGE = 180 * 24 * 60 * 60 * 1000;
const ARTICLE_TAGS = "CASE WHEN jsonb_typeof(page.content->0->'articleTags') = 'array' THEN page.content->0->'articleTags' ELSE '[]'::jsonb END";
type ArticleMetadata = Pick<ArticleRecommendationCandidate, 'id' | 'userId' | 'articleCategoryId' | 'tags'>;
type ArticleText = ArticleMetadata & Pick<MiPage, 'title' | 'summary'> & { text: string };
type RecommendationBudget = ReturnType<typeof createRecommendationBudget>;

export const meta = {
	tags: ['pages'],
	description: 'List published Markdown articles by recency or personalized recommendations. With recommended sorting, sourceArticleId requests related articles. Use recommendationId and recommendationCursor for stable recommendation pagination.',
	requireCredential: false,
	limit: { duration: 60 * 1000, max: 60 },
	errors: {
		...searchProviderErrors,
		...recommendationErrors,
		noSuchArticle: articleApiErrors.noSuchArticle,
		searchTimeout: searchTimeoutError,
		permissionDenied: {
			message: 'Search of articles unavailable.',
			code: 'ROLE_PERMISSION_DENIED',
			kind: 'permission',
			id: 'f9425d7c-a46a-4207-81ec-193775f2a63e',
		},
	},
	res: {
		type: 'array',
		optional: false, nullable: false,
		items: { type: 'object', optional: false, nullable: false, ref: 'Page' },
	},
} as const;

export const paramDef = {
	type: 'object',
	properties: {
		query: { type: 'string', minLength: 1, maxLength: 512, description: '按标题、摘要和 Markdown 正文搜索，不区分大小写。' },
		sort: { type: 'string', enum: ['recommended', 'latest'], default: 'latest' },
		sourceArticleId: { type: 'string', format: 'misskey:id', description: '相关文章的源文章，仅用于 recommended 排序。' },
		offset: { type: 'integer', minimum: 0, default: 0 },
		recommendationId: { type: 'string', pattern: '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-4[0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}$' },
		recommendationCursor: { type: 'string', format: 'misskey:id', maxLength: 32 },
		following: { type: 'boolean', default: false },
		categoryId: articleCategoryIdSchema,
		tag: articleTagsSchema.items,
		userId: { type: 'string', format: 'misskey:id' },
		limit: { type: 'integer', minimum: 1, maximum: 100, default: 20 },
		sinceId: { type: 'string', format: 'misskey:id' },
		untilId: { type: 'string', format: 'misskey:id' },
	},
	required: [],
	if: { required: ['sourceArticleId'] },
	then: { properties: { sort: { enum: ['recommended'] } } },
} as const;

@Injectable()
export default class extends Endpoint<typeof meta, typeof paramDef> { // eslint-disable-line import/no-default-export
	constructor(
		@Inject(DI.pagesRepository)
		private pagesRepository: PagesRepository,
		@Inject(DI.followingsRepository)
		private followingsRepository: FollowingsRepository,
		@Inject(DI.redis)
		private redisClient: Redis,
		private pageEntityService: PageEntityService,
		private queryService: QueryService,
		private idService: IdService,
		private roleService: RoleService,
		private searchIndexService: SearchIndexService,
		private articleEngagementService: ArticleEngagementService,
		private recommendationContentService: RecommendationContentService,
		private articleService: ArticleService,
	) {
		super(meta, paramDef, async (ps, me) => {
			if ((ps.recommendationCursor && !ps.recommendationId) || (ps.recommendationId && (ps.sort !== 'recommended' || ps.offset !== 0))) {
				throw new ApiError(meta.errors.invalidRecommendationCursor);
			}
			if (ps.following && !me && !ps.sourceArticleId) return [];
			const searchText = ps.query?.trim();
			if (ps.query != null && !searchText && !ps.sourceArticleId) return [];
			if (searchText) {
				const policies = await this.roleService.getUserPolicies(me?.id ?? null);
				if (!policies.canSearchArticles) throw new ApiError(meta.errors.permissionDenied);
			}

			const visibleQuery = this.articleService.createTimelineQuery(me);
			const query = this.articleService.createTimelineQuery(me, ps);
			if (ps.sort === 'recommended') return this.recommended(query, visibleQuery, ps, me);
			this.queryService.makePaginationQuery(query, ps.sinceId, ps.untilId);
			if (searchText) {
				const filter: string[] = [];
				if (ps.userId) filter.push(`userId = ${searchFilterValue(ps.userId)}`);
				if (ps.categoryId) filter.push(`categoryId = ${searchFilterValue(ps.categoryId)}`);
				if (ps.tag) filter.push(`tags = ${searchFilterValue(normalizeTag(ps.tag).trim())}`);
				if (ps.untilId) filter.push(`createdAt <= ${this.idService.parse(ps.untilId).date.getTime()}`);
				if (ps.sinceId) filter.push(`createdAt >= ${this.idService.parse(ps.sinceId).date.getTime()}`);
				const direction = ps.sinceId && !ps.untilId ? 'asc' : 'desc';
				const articles = await this.searchIndexService.search('articles', searchText, query, {
					filter,
					sort: [`createdAt:${direction}`, `id:${direction}`],
					limit: ps.limit,
					offset: ps.offset,
				}, provider => {
					const databaseQuery = query.clone();
					this.applyDatabaseSearch(databaseQuery, searchText, provider);
					return runSearchQuery(databaseQuery.limit(ps.limit).offset(ps.offset));
				});
				return this.pageEntityService.packMany(articles, me);
			}
			const articles = await query.limit(ps.limit).getMany();
			return await this.pageEntityService.packMany(articles, me);
		});
	}

	private applyDatabaseSearch(query: SelectQueryBuilder<MiPage>, searchText: string, provider: DatabaseSearchProvider): void {
		if (provider === 'sqlPgroonga') {
			query.andWhere("(page.title || ' ' || coalesce(page.summary, '') || ' ' || coalesce(page.content->0->>'text', '')) &@~ :searchText", { searchText });
		} else {
			query.andWhere("(page.title ILIKE :search OR page.summary ILIKE :search OR page.content->0->>'text' ILIKE :search)", {
				search: `%${sqlLikeEscape(searchText)}%`,
			});
		}
	}

	private searchFilters(ps: SchemaType<typeof paramDef>): string[] {
		const filters: string[] = [];
		if (ps.userId) filters.push(`userId = ${searchFilterValue(ps.userId)}`);
		if (ps.categoryId) filters.push(`categoryId = ${searchFilterValue(ps.categoryId)}`);
		if (ps.tag) filters.push(`tags = ${searchFilterValue(normalizeTag(ps.tag).trim())}`);
		return filters;
	}

	private chargeRows<T>(budget: RecommendationBudget, rows: T[]): T[] {
		if (budget.take(rows.length) < rows.length) throw new ApiError(meta.errors.recommendationUnavailable);
		return rows;
	}

	private async interests(visibleQuery: SelectQueryBuilder<MiPage>, viewerId: string | null, now: number, budget: RecommendationBudget) {
		if (viewerId === null) return { metadata: buildArticleInterests([], now), history: [] as ArticleRecommendationInteraction[] };
		const recentSince = now - 90 * 24 * 60 * 60 * 1000;
		const recentBoundary = this.idService.getTimeBoundary(recentSince);
		const metadata = visibleQuery.clone()
			.select('page.id', 'id')
			.addSelect('page.userId', 'userId')
			.addSelect('page.articleCategoryId', 'articleCategoryId')
			.addSelect(ARTICLE_TAGS, 'tags')
			.andWhere('page.userId != :viewerId', { viewerId });
		const interactionQuery = metadata.clone()
			.addSelect('interaction.id', 'interactionId')
			.andWhere('interaction.userId = :viewerId', { viewerId })
			.andWhere('interaction.id >= :recentBoundary', { recentBoundary })
			.orderBy('interaction.id', 'DESC')
			.limit(50);
		type Interaction = ArticleMetadata & { interactionId: string };
		// 阅读须由有效停留产生；所有兴趣都重新检查可见性，不采集本人的文章。
		const [likes, favorites, recentReads] = await budget.run(() => Promise.all([
			runSearchQuery<Interaction>(interactionQuery.clone().innerJoin(MiPageLike, 'interaction', 'interaction.pageId = page.id'), { raw: true, master: true, deadline: budget.deadline }),
			runSearchQuery<Interaction>(interactionQuery.clone().innerJoin(MiArticleFavorite, 'interaction', 'interaction.articleId = page.id'), { raw: true, master: true, deadline: budget.deadline }),
			this.articleEngagementService.getRecentReads(viewerId, 50),
		]));
		this.chargeRows(budget, [...likes, ...favorites]);
		this.chargeRows(budget, recentReads);
		const readTimes = new Map(recentReads.filter(read => read.readAt >= recentSince).slice(0, 50).map(read => [read.articleId, read.readAt]));
		const reads = readTimes.size > 0 ? this.chargeRows(budget, await budget.run(() => runSearchQuery<ArticleMetadata>(metadata.clone()
			.andWhere('page.id IN (:...readArticleIds)', { readArticleIds: [...readTimes.keys()] }), { raw: true, master: true, deadline: budget.deadline }))) : [];
		const interactions: ArticleRecommendationInteraction[] = [
			...likes.map(row => ({ ...row, interactedAt: this.idService.parse(row.interactionId).date.getTime(), weight: 1 as const })),
			...favorites.map(row => ({ ...row, interactedAt: this.idService.parse(row.interactionId).date.getTime(), weight: 2 as const })),
			...reads.map(row => ({ ...row, interactedAt: readTimes.get(row.id)!, weight: 0.5 as const })),
		];
		return { metadata: buildArticleInterests(interactions, now), history: interactions };
	}

	private async sourceState(visibleQuery: SelectQueryBuilder<MiPage>, ps: SchemaType<typeof paramDef>, viewerId: string | null, source: MiPage | null, history: ArticleRecommendationInteraction[], now: number, budget: RecommendationBudget): Promise<RecommendationSourceState> {
		let queries: RecommendationSourceState['queries'] = [];
		if (this.searchIndexService.provider === 'meilisearch') {
			if (source) {
				const sourceQuery = await budget.run(() => this.recommendationContentService.getSourceQuery({
					kind: 'articles', id: source.id, userId: source.userId, title: source.title, summary: source.summary,
					text: source.content[0].text, tags: source.content[0].articleTags,
				}, { deadline: budget.deadline }));
				if (sourceQuery) queries = [sourceQuery];
			} else if (!ps.query && history.length > 0) {
				const representatives = selectRecommendationHistory(history.map(interaction => ({
					content: { kind: 'articles' as const, id: interaction.id, userId: interaction.userId, tags: interaction.tags, text: null },
					interactedAt: interaction.interactedAt, weight: interaction.weight,
				})), now, viewerId);
				const representativeIds = representatives.map(item => item.content.id);
				if (representativeIds.length === 0) return { mode: 'legacy', queries: [], offsets: [], exhausted: [] };
				const rows = this.chargeRows(budget, await budget.run(() => runSearchQuery<ArticleText>(visibleQuery.clone()
					.select('page.id', 'id').addSelect('page.userId', 'userId')
					.addSelect('page.title', 'title').addSelect('page.summary', 'summary')
					.addSelect("page.content->0->>'text'", 'text').addSelect(ARTICLE_TAGS, 'tags')
					.andWhere('page.id IN (:...historyArticleIds)', { historyArticleIds: representativeIds })
					.andWhere('page.userId != :viewerId', { viewerId }), { raw: true, master: true, deadline: budget.deadline })));
				const contents = new Map(rows.map(row => [row.id, row]));
				queries = await budget.run(() => this.recommendationContentService.buildQueries(history.flatMap(interaction => {
					const content = contents.get(interaction.id);
					return content ? [{ content: { ...content, kind: 'articles' as const }, interactedAt: interaction.interactedAt, weight: interaction.weight }] : [];
				}), now, viewerId, { deadline: budget.deadline }));
			}
		}
		return { mode: source ? 'related' : queries.length > 0 ? 'text' : 'legacy', queries, offsets: queries.map(() => 0), exhausted: queries.map(() => false) };
	}

	private async matchingArticles(query: SelectQueryBuilder<MiPage>, ps: SchemaType<typeof paramDef>, ids: string[], budget: RecommendationBudget): Promise<MiPage[]> {
		if (ids.length === 0) return [];
		const pageQuery = query.clone().andWhere('page.id IN (:...recommendationIds)', { recommendationIds: ids });
		const searchText = ps.query?.trim();
		return budget.run(() => searchText ? this.searchIndexService.search('articles', searchText, pageQuery, {
			filter: [...this.searchFilters(ps), `id IN [${ids.map(searchFilterValue).join(', ')}]`],
			sort: ['id:desc'], limit: ids.length, deadline: budget.deadline,
		}, provider => {
			const databaseQuery = pageQuery.clone();
			this.applyDatabaseSearch(databaseQuery, searchText, provider);
			return runSearchQuery(databaseQuery, { master: true, deadline: budget.deadline });
		}) : runSearchQuery(pageQuery, { master: true, deadline: budget.deadline }));
	}

	private async timeBatch(query: SelectQueryBuilder<MiPage>, ps: SchemaType<typeof paramDef>, beforeId: string | null, target: number, budget: RecommendationBudget) {
		const reserved = budget.take(target + 1);
		if (reserved < 2) throw new ApiError(meta.errors.recommendationUnavailable);
		const limit = reserved - 1;
		const source = query.clone().select(['page.id']).orderBy('page.id', 'DESC').limit(reserved);
		if (beforeId !== null) source.andWhere('page.id < :recommendationBeforeId', { recommendationBeforeId: beforeId });
		const searchText = ps.query?.trim();
		if (searchText) {
			return budget.run(() => this.searchIndexService.searchIdBatch('articles', searchText, source, {
				limit, beforeId, filter: this.searchFilters(ps), deadline: budget.deadline,
			}, provider => {
				const databaseQuery = source.clone();
				this.applyDatabaseSearch(databaseQuery, searchText, provider);
				return runSearchQuery(databaseQuery, { master: true, deadline: budget.deadline });
			}));
		}
		const found = await budget.run(() => runSearchQuery(source, { master: true, deadline: budget.deadline }));
		const items = found.slice(0, limit);
		return { items, beforeId: items.at(-1)?.id ?? beforeId, exhausted: found.length <= limit };
	}

	private async rankCandidates(query: SelectQueryBuilder<MiPage>, ps: SchemaType<typeof paramDef>, me: { id: string } | null, beforeId: string | null, interests: ReturnType<typeof buildArticleInterests>, knownContentIds: ReadonlySet<string>, previousState: RecommendationSourceState, initial: boolean, budget: RecommendationBudget): Promise<RecommendationBatch> {
		const state = { ...previousState, queries: previousState.queries.map(query => ({ ...query })), offsets: [...previousState.offsets], exhausted: [...previousState.exhausted] };
		const related = state.mode === 'related';
		const windowSize = Math.min(240, Math.max(60, 6 * ps.limit));
		const sourceLimit = Math.floor(windowSize / 6);
		for (let index = 0; index < state.queries.length; index++) advanceRecommendationSource(state, index);
		const activeQueries = state.queries.map((_, index) => index).filter(index => !state.exhausted[index]);
		const textTarget = activeQueries.length > 0 ? related ? windowSize : 2 * sourceLimit : 0;
		const followingTarget = !related && !ps.query && me ? sourceLimit : 0;
		const popularTarget = !related && !ps.query ? sourceLimit : 0;
		let batch = related ? { items: [] as MiPage[], beforeId, exhausted: true } : await this.timeBatch(query, ps, beforeId, windowSize - textTarget - followingTarget - popularTarget, budget);
		const candidateIds = new Set(batch.items.map(page => page.id).filter(id => !knownContentIds.has(id)));
		const textRanks: Array<{ confidence: number; ranks: Map<string, number> }> = [];
		const textIds = new Set<string>();
		let rawTextRemaining = textTarget * 3;
		textRecall: for (let index = 0; index < activeQueries.length; index++) {
			const queryIndex = activeQueries[index];
			const target = Math.ceil((textTarget - textIds.size) / (activeQueries.length - index));
			if (target <= 0 || rawTextRemaining <= 0) break;
			let topicRawRemaining = Math.min(240, target * 3, rawTextRemaining);
			for (let phase = 0; phase < 2 && topicRawRemaining > 0; phase++) {
				const topic = state.queries[queryIndex];
				// 严格查询零命中时仍有预算尝试两个核心词，两级共用本主题配额。
				const reserved = topic.fallbackText && topicRawRemaining > 1 ? Math.max(1, Math.floor(topicRawRemaining * 2 / 3)) : topicRawRemaining;
				const limit = budget.take(reserved);
				rawTextRemaining -= limit;
				topicRawRemaining -= limit;
				const hits = await budget.run(() => this.searchIndexService.searchRecommendationIds('articles', topic.text, {
					limit, offset: state.offsets[queryIndex], deadline: budget.deadline, filter: this.searchFilters(ps),
				}));
				if (hits === null) {
					if (!initial) throw new ApiError(meta.errors.recommendationUnavailable);
					// 首窗已有正文结果时先保存完整窗口，失败主题保留原游标。
					if (textIds.size > 0) break textRecall;
					state.mode = related ? 'related' : 'legacy';
					state.queries = [];
					state.offsets = [];
					state.exhausted = [];
					textIds.clear();
					textRanks.length = 0;
					break;
				}
				const requested = [...new Set(hits)].filter(id => id !== ps.sourceArticleId && !knownContentIds.has(id));
				const visible = new Set(this.chargeRows(budget, await this.matchingArticles(query.clone().select(['page.id']), ps, requested, budget)).map(page => page.id));
				const ranks = new Map<string, number>();
				let processed = 0;
				let accepted = 0;
				for (const id of hits) {
					if (accepted >= target) break;
					processed++;
					if (!visible.has(id) || ranks.has(id)) continue;
					ranks.set(id, ranks.size + 1);
					if (!textIds.has(id)) {
						textIds.add(id);
						accepted++;
					}
				}
				// 未消费的严格命中留给下一窗，真实耗尽后才推进到补充查询。
				state.offsets[queryIndex] += processed;
				state.exhausted[queryIndex] = processed === hits.length && hits.length < limit;
				textRanks.push({ confidence: topic.confidence, ranks });
				const advanced = advanceRecommendationSource(state, queryIndex);
				// 有正文结果时先提交整个窗口，补充失败也不会丢掉严格阶段的顺序。
				if (!advanced || textIds.size > 0) break;
			}
			if (state.queries.length === 0) break;
		}
		for (const id of textIds) candidateIds.add(id);
		if (!related && !ps.query && !batch.exhausted) {
			const earlier = query.clone().select(['page.id'])
				.andWhere('page.id < :recommendationRecallBeforeId', { recommendationRecallBeforeId: batch.beforeId })
				.andWhere('page.id >= :recommendationRecallSinceId', { recommendationRecallSinceId: this.idService.getTimeBoundary(Date.now() - RECALL_MAX_AGE) });
			const excluded = [...new Set([...knownContentIds, ...candidateIds])];
			if (excluded.length > 0) earlier.andWhere('page.id <> ALL(CAST(:recommendationKnownIds AS varchar[]))', { recommendationKnownIds: excluded });
			const recall = async (source: SelectQueryBuilder<MiPage>, target: number): Promise<MiPage[]> => {
				try {
					return await budget.run(() => runSearchQuery(source.limit(budget.take(target)), { master: true, deadline: budget.deadline }));
				} catch (error) {
					if (error instanceof ApiError && error.code === searchTimeoutError.code) {
						budget.check();
						return [];
					}
					throw error;
				}
			};
			if (me && followingTarget > 0) {
				const followed = await recall(earlier.clone()
					.andWhere('page.userId IN (SELECT "followeeId" FROM following WHERE "followerId" = :recommendationFollowerId)', { recommendationFollowerId: me.id })
					.orderBy('page.id', 'DESC'), followingTarget);
				for (const page of followed) candidateIds.add(page.id);
			}
			if (popularTarget > 0) {
				const popularQuery = earlier.clone();
				const known = [...new Set([...knownContentIds, ...candidateIds])];
				if (known.length > 0) popularQuery.andWhere('page.id <> ALL(CAST(:recommendationKnownIds AS varchar[]))', { recommendationKnownIds: known });
				const popular = await recall(popularQuery.orderBy('page.likedCount', 'DESC').addOrderBy('page.id', 'DESC'), popularTarget);
				for (const page of popular) candidateIds.add(page.id);
			}
		}
		if (!related && !batch.exhausted && candidateIds.size < windowSize) {
			batch = await this.timeBatch(query, ps, batch.beforeId, windowSize - candidateIds.size, budget);
			for (const page of batch.items) if (!knownContentIds.has(page.id)) candidateIds.add(page.id);
		}
		// 排序仅投影所需元数据和标签，不读取文章正文。
		const candidates = candidateIds.size > 0 ? this.chargeRows(budget, await budget.run(() => runSearchQuery<Omit<ArticleRecommendationCandidate, 'createdAt'>>(query.clone()
			.select('page.id', 'id')
			.addSelect('page.userId', 'userId')
			.addSelect('page.articleCategoryId', 'articleCategoryId')
			.addSelect('page.likedCount', 'likedCount')
			.addSelect('page.articleViews', 'articleViews')
			.addSelect(ARTICLE_TAGS, 'tags')
			.andWhere('page.id IN (:...candidateIds)', { candidateIds: [...candidateIds] }), { raw: true, master: true, deadline: budget.deadline }))) : [];
		// 兴趣画像只采样近期历史，消费降权仍读取本批候选的当前点赞和收藏状态。
		const interactionQuery = query.clone().select('page.id', 'id')
			.andWhere('page.id IN (:...interactionArticleIds)', { interactionArticleIds: candidates.map(page => page.id) })
			.andWhere('interaction.userId = :interactionViewerId', { interactionViewerId: me?.id });
		const [followings, signals, likes, favorites] = me && candidates.length > 0 ? await budget.run(() => Promise.all([
			this.followingsRepository.find({
				where: { followerId: me.id, followeeId: In([...new Set(candidates.map(page => page.userId))]) },
				select: { followeeId: true },
			}),
			this.articleEngagementService.getSignals(me.id, candidates.map(page => page.id)),
			runSearchQuery<{ id: string }>(interactionQuery.clone().innerJoin(MiPageLike, 'interaction', 'interaction.pageId = page.id'), { raw: true, master: true, deadline: budget.deadline }),
			runSearchQuery<{ id: string }>(interactionQuery.clone().innerJoin(MiArticleFavorite, 'interaction', 'interaction.articleId = page.id'), { raw: true, master: true, deadline: budget.deadline }),
		])) : [[], { seenIds: new Set<string>(), readIds: new Set<string>() }, [], []];
		this.chargeRows(budget, [...likes, ...favorites]);
		const visibleIds = new Set(candidates.map(page => page.id));
		const ids = rankArticles(candidates.map(page => ({ ...page, createdAt: this.idService.parse(page.id).date.getTime() })), {
			followedAuthors: new Set(followings.map(following => following.followeeId)),
			interests: { ...interests, interactedIds: new Set([...interests.interactedIds, ...likes.map(page => page.id), ...favorites.map(page => page.id)]) },
			viewerId: me?.id ?? null,
			now: Date.now(),
			explorationSeed: ps.recommendationId?.toLowerCase(),
			textRanks: textRanks.map(topic => ({ confidence: topic.confidence, ranks: new Map([...topic.ranks.keys()].filter(id => visibleIds.has(id)).map((id, index) => [id, index + 1])) })),
			detail: related,
			...signals,
		});
		budget.check();
		return { ids, contentIds: ids, beforeId: batch.beforeId, exhausted: related ? state.exhausted.every(Boolean) : batch.exhausted, state };
	}

	private async recommended(query: SelectQueryBuilder<MiPage>, visibleQuery: SelectQueryBuilder<MiPage>, ps: SchemaType<typeof paramDef>, me: { id: string } | null) {
		const budget = createRecommendationBudget(ps.limit);
		const source = ps.sourceArticleId ? await budget.run(() => this.articleService.getArticle(ps.sourceArticleId!, me)).catch(throwArticleApiError) : null;
		if (source) {
			budget.take(1);
			if (!me) {
				const sourceQuery = this.pagesRepository.createQueryBuilder('page').innerJoin('page.user', 'user')
					.select(['page.id']).andWhere('page.id = :sourceArticleId', { sourceArticleId: source.id }).limit(1);
				this.queryService.generateUgcVisibilityQueryForVisitor(sourceQuery);
				const readable = await budget.run(() => runSearchQuery(sourceQuery, { master: true, deadline: budget.deadline }));
				if (readable.length === 0) throw new ApiError(meta.errors.noSuchArticle);
			}
			if (ps.following && !me) return [];
			query = query.clone().andWhere('page.id != :sourceArticleId', { sourceArticleId: source.id });
		}
		if (ps.query != null && !ps.query.trim()) return [];
		let snapshot: RecommendationBatch;
		let start: number;
		let key: string | undefined;
		let interests: Promise<{ metadata: ReturnType<typeof buildArticleInterests>; history: ArticleRecommendationInteraction[] }> | undefined;
		const loadBatch = async (beforeId: string | null, knownContentIds: ReadonlySet<string>, previousState?: RecommendationSourceState) => {
			budget.check();
			interests ??= this.interests(visibleQuery, me?.id ?? null, Date.now(), budget);
			const { metadata, history } = await interests;
			const state = previousState ?? await this.sourceState(visibleQuery, ps, me?.id ?? null, source, history, Date.now(), budget);
			return this.rankCandidates(query, ps, me, beforeId, metadata, knownContentIds, state, previousState === undefined, budget);
		};
		if (ps.recommendationId) {
			const filters = [me?.id ?? null, ps.userId ?? null, ps.categoryId ?? null, ps.tag ? normalizeTag(ps.tag).trim() : null, ps.following, ps.sourceArticleId ?? null];
			if (ps.query != null) filters.push(this.searchIndexService.provider, ps.query.trim().toLowerCase());
			const scope = JSON.stringify(filters);
			key = `article:recommendation:v3:${createHash('sha256').update(scope).digest('hex')}:${ps.recommendationId.toLowerCase()}`;
			({ snapshot, start } = await budget.run(() => getRecommendationSnapshot(this.redisClient, key!, ps.recommendationCursor, loadBatch)));
		} else {
			snapshot = await loadBatch(null, new Set<string>());
			start = ps.offset;
		}
		const pages: MiPage[] = [];
		const batchSize = Math.max(50, ps.limit * 2);
		// 游标沿固定 ID 列表推进；每页重新校验权限，并跳过已删除或不可见的文章。
		let position = start;
		while (pages.length < ps.limit) {
			budget.check();
			if (position >= snapshot.ids.length) {
				if (snapshot.exhausted) break;
				if (key) {
					snapshot = await budget.run(() => extendRecommendationSnapshot(this.redisClient, key!, snapshot, loadBatch));
				} else {
					const next = await loadBatch(snapshot.beforeId, new Set(snapshot.contentIds), snapshot.state);
					snapshot = { ...next, ids: [...snapshot.ids, ...next.ids], contentIds: [...snapshot.contentIds, ...next.contentIds] };
				}
				continue;
			}
			const batch = snapshot.ids.slice(position, position + batchSize);
			position += batch.length;
			const rows = this.chargeRows(budget, await this.matchingArticles(query, ps, batch, budget));
			const found = new Map(rows.map(page => [page.id, page]));
			for (const id of batch) {
				const page = found.get(id);
				if (page) pages.push(page);
				if (pages.length === ps.limit) break;
			}
		}
		return await budget.run(() => this.pageEntityService.packMany(pages, me));
	}
}

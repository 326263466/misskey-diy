/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import type { MiPage } from '@/models/Page.js';
import { getExplorationWeight } from '@/core/recommendation-exploration.js';
import { fuseRecommendationRanks } from '@/core/recommendation-ranking.js';
import type { RecommendationTextRanking } from '@/core/recommendation-ranking.js';

export type ArticleRecommendationCandidate = Pick<MiPage, 'id' | 'userId' | 'articleCategoryId' | 'likedCount' | 'articleViews'> & {
	createdAt: number;
	tags?: string[];
};

export type ArticleRecommendationInteraction = Pick<MiPage, 'id' | 'userId' | 'articleCategoryId'> & {
	interactedAt: number;
	tags?: string[];
	weight: 0.5 | 1 | 2;
};

const DAY = 24 * 60 * 60 * 1000;

export function buildArticleInterests(interactions: ArticleRecommendationInteraction[], now: number) {
	const articles = new Map<string, { interaction: ArticleRecommendationInteraction; weight: number }>();
	const interactedIds = new Set<string>();
	for (const interaction of interactions) {
		const age = Math.max(0, now - interaction.interactedAt) / DAY;
		if (age > 90) continue;
		if (interaction.weight >= 1) interactedIds.add(interaction.id);
		const weight = interaction.weight * Math.pow(0.5, age / 30);
		// 同一篇的阅读、点赞和收藏只取较强信号，避免重复放大兴趣。
		if (weight > (articles.get(interaction.id)?.weight ?? 0)) articles.set(interaction.id, { interaction, weight });
	}
	const authors = new Map<string, number>();
	const categories = new Map<string, number>();
	const tags = new Map<string, number>();
	for (const { interaction, weight } of articles.values()) {
		authors.set(interaction.userId, (authors.get(interaction.userId) ?? 0) + weight);
		if (interaction.articleCategoryId) categories.set(interaction.articleCategoryId, (categories.get(interaction.articleCategoryId) ?? 0) + weight);
		const articleTags = [...new Set(interaction.tags ?? [])].slice(0, 10);
		for (const tag of articleTags) tags.set(tag, (tags.get(tag) ?? 0) + weight / articleTags.length);
	}
	return { authors, categories, tags, interactedIds };
}

export function rankArticles(candidates: ArticleRecommendationCandidate[], options: {
	followedAuthors: ReadonlySet<string>;
	interests: ReturnType<typeof buildArticleInterests>;
	viewerId: string | null;
	now: number;
	seenIds?: ReadonlySet<string>;
	readIds?: ReadonlySet<string>;
	explorationSeed?: string;
	textRanks?: readonly RecommendationTextRanking[];
	detail?: boolean;
}): string[] {
	const { followedAuthors, interests, viewerId, now, seenIds = new Set<string>(), readIds = new Set<string>(), explorationSeed } = options;
	const explorationWeights = new Map<string, number>();
	let remaining = [...new Map(candidates.map(article => [article.id, article])).values()].map(article => {
		const ageInDays = Math.max(0, now - article.createdAt) / DAY;
		const likes = Math.max(0, article.likedCount);
		const views = Math.max(0, article.articleViews);
		const interacted = interests.interactedIds.has(article.id);
		const seen = seenIds.has(article.id);
		const read = readIds.has(article.id);
		const ownArticle = article.userId === viewerId;
		const authorInterest = Math.min(1, (interests.authors.get(article.userId) ?? 0) / 3);
		const categoryInterest = Math.min(1, (interests.categories.get(article.articleCategoryId ?? '') ?? 0) / 3);
		const tagInterest = Math.min(1, Math.max(0, ...(article.tags ?? []).slice(0, 10).map(tag => (interests.tags.get(tag) ?? 0) / 3)));
		const relevance = 1 + 0.8 * categoryInterest + 0.5 * authorInterest + 0.3 * tagInterest + (followedAuthors.has(article.userId) ? 0.3 : 0);
		// 总浏览量只是弱信号；文章按月衰减，让相关旧文保留阅读价值。
		const engagement = 1 + 2 * Math.log1p(likes) + 0.05 * Math.log1p(Math.min(1000, views));
		const baseScore = engagement / Math.pow(1 + ageInDays / 30, 1.2) * relevance;
		const consumptionWeight = (ownArticle ? 0.25 : 1) * (interacted ? 0.35 : 1) * (read ? 0.7 : seen ? 0.85 : 1);
		const score = baseScore
			* (ownArticle ? 0.25 : 1) * (interacted ? 0.35 : 1) * (read ? 0.7 : seen ? 0.85 : 1);
		const explore = ageInDays <= 7 && likes <= 3 && views < 200 && !ownArticle && !interacted && !seen && !read;
		let explorationWeight = 1;
		if (explore && explorationSeed !== undefined) {
			// 同作者共用一次探索权重，避免多发内容增加抽签机会。
			explorationWeight = explorationWeights.get(article.userId) ?? getExplorationWeight(explorationSeed, article.userId);
			explorationWeights.set(article.userId, explorationWeight);
		}
		return {
			article, score, unfamiliarAuthor: !followedAuthors.has(article.userId) && authorInterest === 0,
			explore, explorationWeight, baseScore, consumptionWeight, personalScore: relevance - 1, engagement,
		};
	});
	const fused = fuseRecommendationRanks(remaining.map(item => ({ id: item.article.id, ...item })), options.textRanks, options.detail);
	if (fused) {
		remaining = remaining.filter(item => fused.has(item.article.id));
		for (const item of remaining) item.score = fused.get(item.article.id)! * item.consumptionWeight;
	}
	const authors = new Map<string, number>();
	const categories = new Map<string, number>();
	const ranked: string[] = [];
	const recent: ArticleRecommendationCandidate[] = [];
	while (remaining.length > 0) {
		let bestTier = 3;
		let bestIndex = -1;
		let bestScore = -Infinity;
		let explorationIndex = -1;
		let explorationScore = -Infinity;
		let bestExplorationPriority = 2;
		const explore = ranked.length % 6 === 5;
		const previous = recent.at(-1);
		for (let i = 0; i < remaining.length; i++) {
			const { article, score } = remaining[i];
			const authorCount = authors.get(article.userId) ?? 0;
			// 优先不连发同一作者，并把十条内的同作者内容控制在两条；候选不足时放宽。
			const tier = article.userId === previous?.userId ? 2 : authorCount >= 2 ? 1 : 0;
			if (tier < bestTier) {
				bestTier = tier;
				bestIndex = explorationIndex = -1;
				bestScore = explorationScore = -Infinity;
				bestExplorationPriority = 2;
			}
			if (tier > bestTier) continue;
			const categoryCount = article.articleCategoryId ? categories.get(article.articleCategoryId) ?? 0 : 0;
			const diversity = (1 + 0.6 * authorCount) * (1 + 0.2 * categoryCount);
			const consecutiveCategory = article.articleCategoryId && article.articleCategoryId === previous?.articleCategoryId ? 0.8 : 1;
			const adjusted = score / diversity * consecutiveCategory;
			if (adjusted > bestScore || (adjusted === bestScore && article.id > remaining[bestIndex].article.id)) {
				bestIndex = i;
				bestScore = adjusted;
			}
			// 在当前作者分散等级内，先给未关注且没有作者兴趣的作者探索机会。
			const explorationPriority = remaining[i].unfamiliarAuthor ? 0 : 1;
			const adjustedExploration = adjusted * remaining[i].explorationWeight;
			const betterExploration = explorationIndex < 0 || explorationPriority < bestExplorationPriority ||
				(explorationPriority === bestExplorationPriority && (adjustedExploration > explorationScore || (adjustedExploration === explorationScore && article.id > remaining[explorationIndex].article.id)));
			if (explore && remaining[i].explore && betterExploration) {
				explorationIndex = i;
				explorationScore = adjustedExploration;
				bestExplorationPriority = explorationPriority;
			}
		}
		// 每六条至多保留一个低互动新作探索位，本批排好后再追加到快照。
		const { article } = remaining.splice(explorationIndex >= 0 ? explorationIndex : bestIndex, 1)[0];
		ranked.push(article.id);
		authors.set(article.userId, (authors.get(article.userId) ?? 0) + 1);
		if (article.articleCategoryId) categories.set(article.articleCategoryId, (categories.get(article.articleCategoryId) ?? 0) + 1);
		recent.push(article);
		if (recent.length > 9) {
			const expired = recent.shift()!;
			authors.set(expired.userId, authors.get(expired.userId)! - 1);
			if (expired.articleCategoryId) categories.set(expired.articleCategoryId, categories.get(expired.articleCategoryId)! - 1);
		}
	}
	return ranked;
}

/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import type { MiNote } from '@/models/Note.js';
import { getExplorationWeight } from '@/core/recommendation-exploration.js';
import { fuseRecommendationRanks } from '@/core/recommendation-ranking.js';
import type { RecommendationTextRanking } from '@/core/recommendation-ranking.js';

export type NoteRecommendationCandidate = Pick<MiNote, 'id' | 'userId' | 'tags' | 'reactions' | 'renoteCount' | 'repliesCount' | 'renoteId'> & {
	createdAt: number;
	likeCount: number;
	contentId?: string;
	contentAuthorId?: string;
};

export type NoteRecommendationInteraction = Pick<MiNote, 'id' | 'userId' | 'tags'> & {
	interactedAt: number;
	weight: 1 | 2;
};

const DAY = 24 * 60 * 60 * 1000;
// 短暂曝光只作轻度降权，兴趣和新鲜度仍可让内容靠前。
const SEEN_NOTE_WEIGHT = 0.75;

export function buildNoteInterests(interactions: NoteRecommendationInteraction[], now: number) {
	const notes = new Map<string, { interaction: NoteRecommendationInteraction; weight: number }>();
	for (const interaction of interactions) {
		const age = Math.max(0, now - interaction.interactedAt) / DAY;
		if (age > 90) continue;
		const weight = interaction.weight * Math.pow(0.5, age / 30);
		if (weight > (notes.get(interaction.id)?.weight ?? 0)) notes.set(interaction.id, { interaction, weight });
	}
	const authors = new Map<string, number>();
	const tags = new Map<string, number>();
	for (const { interaction, weight } of notes.values()) {
		authors.set(interaction.userId, (authors.get(interaction.userId) ?? 0) + weight);
		const noteTags = [...new Set(interaction.tags)].slice(0, 10);
		for (const tag of noteTags) tags.set(tag, (tags.get(tag) ?? 0) + weight / noteTags.length);
	}
	return { authors, tags, interactedIds: new Set(notes.keys()) };
}

export function noteEngagement(note: NoteRecommendationCandidate): number {
	const reactions = Object.values(note.reactions).reduce((sum, count) => sum + Math.max(0, count), 0);
	// 回复只作有限加权，避免长对话挤占推荐；阅读数不等同于用户偏好。
	return 1 + 2 * Math.log1p(Math.max(0, note.likeCount))
		+ Math.log1p(reactions)
		+ 1.2 * Math.log1p(Math.max(0, note.renoteCount))
		+ 0.3 * Math.log1p(Math.min(20, Math.max(0, note.repliesCount)));
}

export function rankNotes(candidates: NoteRecommendationCandidate[], options: {
	followedAuthors: ReadonlySet<string>;
	interests: ReturnType<typeof buildNoteInterests>;
	viewerId: string | null;
	now: number;
	seenIds?: ReadonlySet<string>;
	explorationSeed?: string;
	textRanks?: readonly RecommendationTextRanking[];
	detail?: boolean;
}): string[] {
	const { followedAuthors, interests, viewerId, now, seenIds, explorationSeed } = options;
	const explorationWeights = new Map<string, number>();
	const uniqueCandidates = new Map<string, NoteRecommendationCandidate>();
	for (const note of candidates) {
		const contentId = note.contentId ?? note.id;
		// 同一原帖的转发包装只保留一个，避免更换转发者后再次出现。
		if (!uniqueCandidates.has(contentId)) uniqueCandidates.set(contentId, note);
	}
	let remaining = [...uniqueCandidates].map(([contentId, note]) => {
		const authorId = note.contentAuthorId ?? note.userId;
		const age = Math.max(0, now - note.createdAt) / DAY;
		const interacted = interests.interactedIds.has(contentId);
		const seen = seenIds?.has(contentId) ?? false;
		const ownNote = viewerId != null && (note.userId === viewerId || authorId === viewerId);
		const authorInterest = Math.min(1, (interests.authors.get(authorId) ?? 0) / 3);
		const tagInterest = Math.min(1, Math.max(0, ...note.tags.slice(0, 10).map(tag => (interests.tags.get(tag) ?? 0) / 3)));
		const relevance = 1 + 0.5 * authorInterest + 0.7 * tagInterest + (followedAuthors.has(authorId) ? 0.3 : 0);
		const engagement = noteEngagement(note);
		// 按周衰减，避免少量新帖挤掉仍有互动价值的旧内容。
		const baseScore = engagement / Math.pow(1 + age / 7, 1.25) * relevance;
		const consumptionWeight = (ownNote ? 0.25 : 1) * (interacted ? 0.35 : 1) * (seen ? SEEN_NOTE_WEIGHT : 1);
		const score = baseScore
			* (ownNote ? 0.25 : 1) * (interacted ? 0.35 : 1) * (seen ? SEEN_NOTE_WEIGHT : 1);
		const explore = age <= 2 && engagement < 5 && note.renoteId == null && !ownNote && !interacted && !seen;
		let explorationWeight = 1;
		if (explore && explorationSeed !== undefined) {
			// 同作者共用一次探索权重，避免多发内容增加抽签机会。
			explorationWeight = explorationWeights.get(authorId) ?? getExplorationWeight(explorationSeed, authorId);
			explorationWeights.set(authorId, explorationWeight);
		}
		return {
			note, authorId, score, unfamiliarAuthor: !followedAuthors.has(authorId) && authorInterest === 0,
			explore, explorationWeight, contentId, baseScore, consumptionWeight, personalScore: relevance - 1, engagement,
		};
	});
	const fused = fuseRecommendationRanks(remaining.map(item => ({ id: item.contentId, ...item })), options.textRanks, options.detail);
	if (fused) {
		remaining = remaining.filter(item => fused.has(item.contentId));
		for (const item of remaining) item.score = fused.get(item.contentId)! * item.consumptionWeight;
	}
	const authors = new Map<string, number>();
	const recent: string[] = [];
	const ranked: string[] = [];
	while (remaining.length > 0) {
		let bestTier = 3;
		let bestIndex = -1;
		let bestScore = -Infinity;
		let explorationTier = 3;
		let explorationIndex = -1;
		let explorationScore = -Infinity;
		let bestExplorationPriority = 2;
		const explore = ranked.length % 5 === 4;
		for (let index = 0; index < remaining.length; index++) {
			const { note, authorId, score } = remaining[index];
			const count = authors.get(authorId) ?? 0;
			const tier = authorId === recent.at(-1) ? 2 : count >= 2 ? 1 : 0;
			if (tier < bestTier) {
				bestTier = tier;
				bestIndex = -1;
				bestScore = -Infinity;
			}
			const adjusted = score / (1 + 0.6 * count);
			if (tier === bestTier && (bestIndex < 0 || adjusted > bestScore || (adjusted === bestScore && note.id > remaining[bestIndex].note.id))) {
				bestIndex = index;
				bestScore = adjusted;
			}
			// 探索先遵守作者分散，再优先未关注且没有作者兴趣的作者。
			const explorationPriority = remaining[index].unfamiliarAuthor ? 0 : 1;
			const adjustedExploration = adjusted * remaining[index].explorationWeight;
			const betterExploration = explorationIndex < 0 || explorationPriority < bestExplorationPriority ||
				(explorationPriority === bestExplorationPriority && (adjustedExploration > explorationScore || (adjustedExploration === explorationScore && note.id > remaining[explorationIndex].note.id)));
			if (explore && remaining[index].explore && (tier < explorationTier || (tier === explorationTier && betterExploration))) {
				explorationTier = tier;
				explorationIndex = index;
				explorationScore = adjustedExploration;
				bestExplorationPriority = explorationPriority;
			}
		}
		// 评分只决定顺序，所有去重后的候选都保留。
		if (bestIndex < 0) break;
		const { note, authorId } = remaining.splice(explorationIndex >= 0 && explorationTier === bestTier ? explorationIndex : bestIndex, 1)[0];
		ranked.push(note.id);
		authors.set(authorId, (authors.get(authorId) ?? 0) + 1);
		recent.push(authorId);
		if (recent.length > 9) {
			const expired = recent.shift()!;
			authors.set(expired, authors.get(expired)! - 1);
		}
	}
	return ranked;
}

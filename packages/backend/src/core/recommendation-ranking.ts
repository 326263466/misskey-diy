/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

export type RecommendationTextRanking = { confidence: number; ranks: ReadonlyMap<string, number> };

type CandidateScores = { id: string; baseScore: number; personalScore: number; engagement: number };
const RRF_K = 60;

function ranks(candidates: readonly CandidateScores[], score: (candidate: CandidateScores) => number): Map<string, number> {
	return new Map([...candidates].sort((a, b) => score(b) - score(a) || (a.id === b.id ? 0 : a.id > b.id ? -1 : 1))
		.map((candidate, index) => [candidate.id, index + 1]));
}

export function fuseRecommendationRanks(candidates: readonly CandidateScores[], textRanks: readonly RecommendationTextRanking[] = [], detail = false): Map<string, number> | null {
	const text = new Map(candidates.map(candidate => [candidate.id, Math.max(0, ...textRanks.map(source => {
		const rank = source.ranks.get(candidate.id);
		return rank != null && Number.isInteger(rank) && rank >= 1 && Number.isFinite(source.confidence)
			? Math.min(1, Math.max(0, source.confidence)) / (RRF_K + rank) : 0;
	}))]));
	const related = candidates.filter(candidate => (text.get(candidate.id) ?? 0) > 0);
	// 单独变换基础名次会改变消费降权的效果；无正文证据时精确保留旧分数。
	if (related.length === 0) return detail ? new Map() : null;
	if (detail) {
		const personalRanks = ranks(related, candidate => candidate.personalScore);
		const engagementRanks = ranks(related, candidate => candidate.engagement);
		return new Map(related.map(candidate => [candidate.id,
			0.8 * (RRF_K + 1) * text.get(candidate.id)! +
			0.1 * (RRF_K + 1) / (RRF_K + personalRanks.get(candidate.id)!) +
			0.1 * (RRF_K + 1) / (RRF_K + engagementRanks.get(candidate.id)!),
		]));
	}
	const baseRanks = ranks(candidates, candidate => candidate.baseScore);
	return new Map(candidates.map(candidate => [candidate.id, 1 / (RRF_K + baseRanks.get(candidate.id)!) + text.get(candidate.id)!]));
}

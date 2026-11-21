/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import type { Redis } from 'ioredis';
import type { RecommendationTextQuery } from '@/core/recommendation-content.js';
import { ApiError } from '@/server/api/error.js';

export const recommendationErrors = {
	recommendationExpired: {
		message: 'The recommendation session has expired. Refresh to start a new session.',
		code: 'RECOMMENDATION_EXPIRED',
		id: '282d1e69-cae1-4737-8043-218285fdb971',
	},
	invalidRecommendationCursor: {
		message: 'The recommendation cursor is invalid for this session.',
		code: 'INVALID_RECOMMENDATION_CURSOR',
		id: '650dd6d0-4373-45d9-a354-6d14301afb43',
	},
	recommendationUnavailable: {
		message: 'Recommendations are temporarily unavailable.',
		code: 'RECOMMENDATION_UNAVAILABLE',
		id: 'c1c58557-3815-4060-a9e0-f33dbb145418',
		kind: 'server',
		httpStatusCode: 503,
	},
} as const;

export type RecommendationBatch = {
	ids: string[];
	contentIds: string[];
	beforeId: string | null;
	exhausted: boolean;
	fallbacks?: Record<string, string>;
	aliases?: Record<string, string>;
	state?: RecommendationSourceState;
};

export type RecommendationSnapshot = RecommendationBatch;

export type RecommendationSourceState = {
	mode: 'legacy' | 'text' | 'related';
	queries: RecommendationTextQuery[];
	offsets: number[];
	exhausted: boolean[];
};

export function advanceRecommendationSource(state: RecommendationSourceState, index: number): boolean {
	const query = state.queries[index];
	if (!state.exhausted[index] || !query?.fallbackText) return false;
	// 先读完严格匹配；补充阶段重置自己的游标，并保留较低的相关性权重。
	state.queries[index] = { text: query.fallbackText, confidence: query.confidence * 0.65 };
	state.offsets[index] = 0;
	state.exhausted[index] = false;
	return true;
}

type LoadBatch = (beforeId: string | null, knownContentIds: ReadonlySet<string>, state?: RecommendationSourceState) => Promise<RecommendationBatch>;

export type RecommendationBudget = {
	deadline: number;
	check: () => void;
	take: (count: number) => number;
	run: <T>(operation: () => Promise<T>) => Promise<T>;
};

export function createRecommendationBudget(pageSize: number): RecommendationBudget {
	const deadline = Date.now() + 5000;
	const windowSize = Math.min(240, Math.max(60, 6 * pageSize));
	// 一窗还需读取原文、互动和权限；小页也必须容纳一次完整排序，才能留下可重试的进度。
	let remaining = 600 + 16 * windowSize;
	const check = () => {
		if (Date.now() >= deadline) throw new ApiError(recommendationErrors.recommendationUnavailable);
	};
	return {
		deadline,
		check,
		take(count) {
			check();
			if (count <= 0) return 0;
			if (remaining <= 0) throw new ApiError(recommendationErrors.recommendationUnavailable);
			const reserved = Math.min(remaining, Math.max(1, Math.floor(count)));
			remaining -= reserved;
			return reserved;
		},
		async run<T>(operation: () => Promise<T>): Promise<T> {
			check();
			let timeout: NodeJS.Timeout | undefined;
			try {
				return await Promise.race([
					operation(),
					new Promise<never>((_, reject) => {
						timeout = setTimeout(() => reject(new ApiError(recommendationErrors.recommendationUnavailable)), Math.max(1, deadline - Date.now()));
					}),
				]);
			} finally {
				clearTimeout(timeout);
			}
		},
	};
}

const appendSnapshotScript = `
local current = redis.call('GET', KEYS[1])
if not current then return -1 end
if current ~= ARGV[1] then return 0 end
redis.call('SET', KEYS[1], ARGV[2], 'KEEPTTL')
return 1
`;

async function cached<T>(redis: Redis, operation: () => Promise<T>): Promise<T> {
	if (redis.status !== 'ready') throw new ApiError(recommendationErrors.recommendationUnavailable);
	let timeout: NodeJS.Timeout | undefined;
	try {
		return await Promise.race([
			operation(),
			new Promise<never>((_, reject) => { timeout = setTimeout(() => reject(new ApiError(recommendationErrors.recommendationUnavailable)), 2000); }),
		]);
	} catch {
		throw new ApiError(recommendationErrors.recommendationUnavailable);
	} finally {
		clearTimeout(timeout);
	}
}

function isStringMap(value: unknown): value is Record<string, string> {
	return value != null && typeof value === 'object' && !Array.isArray(value) && Object.values(value).every(item => typeof item === 'string');
}

function isSourceState(value: unknown): value is RecommendationSourceState {
	if (value == null || typeof value !== 'object' || Array.isArray(value)) return false;
	if (!('mode' in value) || !['legacy', 'text', 'related'].includes(value.mode as string) ||
		!('queries' in value) || !Array.isArray(value.queries) || value.queries.length > 3 ||
		!('offsets' in value) || !Array.isArray(value.offsets) || value.offsets.length !== value.queries.length ||
		!('exhausted' in value) || !Array.isArray(value.exhausted) || value.exhausted.length !== value.queries.length) return false;
	return value.queries.every(query => query != null && typeof query === 'object' &&
		typeof query.text === 'string' && query.text.trim().length > 0 && query.text.length <= 512 &&
		(query.fallbackText === undefined || (typeof query.fallbackText === 'string' && query.fallbackText.trim().length > 0 &&
			query.fallbackText.length <= 512 && query.fallbackText !== query.text)) &&
		typeof query.confidence === 'number' && Number.isFinite(query.confidence) && query.confidence >= 0 && query.confidence <= 1) &&
		value.offsets.every(offset => Number.isSafeInteger(offset) && offset >= 0) &&
		value.exhausted.every(exhausted => typeof exhausted === 'boolean');
}

function parseSnapshot(serialized: string): RecommendationSnapshot {
	try {
		const snapshot: unknown = JSON.parse(serialized);
		if (snapshot == null || typeof snapshot !== 'object' ||
			!('ids' in snapshot) || !Array.isArray(snapshot.ids) || !snapshot.ids.every(id => typeof id === 'string') ||
			!('contentIds' in snapshot) || !Array.isArray(snapshot.contentIds) || !snapshot.contentIds.every(id => typeof id === 'string') ||
			!('beforeId' in snapshot) || (snapshot.beforeId !== null && typeof snapshot.beforeId !== 'string') ||
			!('exhausted' in snapshot) || typeof snapshot.exhausted !== 'boolean') {
			throw new Error('Invalid recommendation snapshot');
		}
		const fallbacks = 'fallbacks' in snapshot ? snapshot.fallbacks : undefined;
		const aliases = 'aliases' in snapshot ? snapshot.aliases : undefined;
		const state = 'state' in snapshot ? snapshot.state : undefined;
		if ((fallbacks !== undefined && !isStringMap(fallbacks)) || (aliases !== undefined && !isStringMap(aliases))) {
			throw new Error('Invalid recommendation metadata');
		}
		if (state !== undefined && !isSourceState(state)) throw new Error('Invalid recommendation sources');
		return {
			ids: snapshot.ids, contentIds: snapshot.contentIds, beforeId: snapshot.beforeId, exhausted: snapshot.exhausted,
			...(fallbacks !== undefined ? { fallbacks } : {}),
			...(aliases !== undefined ? { aliases } : {}),
			...(state !== undefined ? { state } : {}),
		};
	} catch {
		throw new ApiError(recommendationErrors.recommendationUnavailable);
	}
}

function serializeSnapshot(snapshot: RecommendationSnapshot): string {
	// 固定字段顺序，后续 CAS 可直接比较调用方拿到的快照。
	return JSON.stringify({
		ids: snapshot.ids, contentIds: snapshot.contentIds, beforeId: snapshot.beforeId, exhausted: snapshot.exhausted,
		...(snapshot.fallbacks !== undefined ? { fallbacks: snapshot.fallbacks } : {}),
		...(snapshot.aliases !== undefined ? { aliases: snapshot.aliases } : {}),
		...(snapshot.state !== undefined ? { state: snapshot.state } : {}),
	});
}

export async function getRecommendationSnapshot(
	redis: Redis,
	key: string,
	cursor: string | undefined,
	loadBatch: LoadBatch,
): Promise<{ snapshot: RecommendationSnapshot; start: number }> {
	let serialized = await cached(redis, () => redis.get(key));
	if (serialized === null) {
		if (cursor !== undefined) throw new ApiError(recommendationErrors.recommendationExpired);
		const initial = serializeSnapshot(await loadBatch(null, new Set<string>()));
		// 并发首屏采用第一个成功写入的顺序。
		const stored = await cached(redis, () => redis.set(key, initial, 'EX', 1200, 'NX'));
		serialized = stored === 'OK' ? initial : await cached(redis, () => redis.get(key));
		if (serialized === null) throw new ApiError(recommendationErrors.recommendationExpired);
	}
	const snapshot = parseSnapshot(serialized);
	let position = cursor === undefined ? -1 : snapshot.ids.indexOf(cursor);
	if (cursor !== undefined && position < 0) {
		const representative = snapshot.aliases?.[cursor];
		if (typeof representative === 'string') position = snapshot.ids.indexOf(representative);
	}
	if (cursor !== undefined && position < 0) throw new ApiError(recommendationErrors.invalidRecommendationCursor);
	return { snapshot, start: position + 1 };
}

export async function recordRecommendationAliases(
	redis: Redis,
	key: string,
	snapshot: RecommendationSnapshot,
	aliases: Record<string, string>,
): Promise<RecommendationSnapshot> {
	const entries = Object.entries(aliases);
	if (entries.length === 0) return snapshot;
	let current = snapshot;
	for (let attempt = 0; attempt < 3; attempt++) {
		const ids = new Set(current.ids);
		for (const [alias, representative] of entries) {
			// 已返回的游标只能指向原位置，也不能遮盖快照中另一个内容的 ID。
			if (!ids.has(representative) || (ids.has(alias) && alias !== representative) ||
				(current.aliases && Object.hasOwn(current.aliases, alias) && current.aliases[alias] !== representative)) {
				throw new ApiError(recommendationErrors.invalidRecommendationCursor);
			}
		}
		const next = { ...current, aliases: { ...current.aliases, ...aliases } };
		const result = await cached(redis, () => redis.eval(appendSnapshotScript, 1, key, serializeSnapshot(current), serializeSnapshot(next)));
		if (result === 1) return next;
		if (result === -1) throw new ApiError(recommendationErrors.recommendationExpired);
		if (result !== 0) throw new ApiError(recommendationErrors.recommendationUnavailable);
		const winner = await cached(redis, () => redis.get(key));
		if (winner === null) throw new ApiError(recommendationErrors.recommendationExpired);
		// 并发请求可能刚追加批次或其他别名；在获胜快照上重试，保留它们的进度。
		current = parseSnapshot(winner);
	}
	throw new ApiError(recommendationErrors.recommendationUnavailable);
}

export async function extendRecommendationSnapshot(
	redis: Redis,
	key: string,
	snapshot: RecommendationSnapshot,
	loadBatch: LoadBatch,
): Promise<RecommendationSnapshot> {
	if (snapshot.exhausted) return snapshot;
	const batch = snapshot.state === undefined
		? await loadBatch(snapshot.beforeId, new Set(snapshot.contentIds))
		: await loadBatch(snapshot.beforeId, new Set(snapshot.contentIds), structuredClone(snapshot.state));
	const ids = [...snapshot.ids];
	const knownIds = new Set(ids);
	for (const id of batch.ids) {
		if (knownIds.has(id)) continue;
		knownIds.add(id);
		ids.push(id);
	}
	const next: RecommendationSnapshot = {
		ids,
		contentIds: [...new Set([...snapshot.contentIds, ...batch.contentIds])],
		beforeId: batch.beforeId,
		exhausted: batch.exhausted,
		...(snapshot.fallbacks !== undefined || batch.fallbacks !== undefined ? { fallbacks: { ...batch.fallbacks, ...snapshot.fallbacks } } : {}),
		...(snapshot.aliases !== undefined || batch.aliases !== undefined ? { aliases: { ...batch.aliases, ...snapshot.aliases } } : {}),
		...(batch.state !== undefined || snapshot.state !== undefined ? { state: batch.state ?? snapshot.state } : {}),
	};
	// 只追加到仍匹配的前缀，保留原会话 TTL；过期后不能重新创建旧会话。
	const result = await cached(redis, () => redis.eval(appendSnapshotScript, 1, key, serializeSnapshot(snapshot), serializeSnapshot(next)));
	if (result === 1) return next;
	if (result === -1) throw new ApiError(recommendationErrors.recommendationExpired);
	if (result !== 0) throw new ApiError(recommendationErrors.recommendationUnavailable);
	const winner = await cached(redis, () => redis.get(key));
	if (winner === null) throw new ApiError(recommendationErrors.recommendationExpired);
	return parseSnapshot(winner);
}

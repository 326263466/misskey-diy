/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { Inject, Injectable } from '@nestjs/common';
import type { Redis } from 'ioredis';
import { DI } from '@/di-symbols.js';
import {
	buildRecommendationTextQueries, checkRecommendationDeadline, extractRecommendationTerms,
	RECOMMENDATION_TERMS_VERSION, recommendationContentKey, selectRecommendationHistory, sourceRecommendationQuery,
} from '@/core/recommendation-content.js';
import type { RecommendationContent, RecommendationContentInteraction, RecommendationTerm, RecommendationTextQuery } from '@/core/recommendation-content.js';

export type { RecommendationContent, RecommendationContentInteraction, RecommendationTerm, RecommendationTextQuery } from '@/core/recommendation-content.js';

const LOCAL_LIMIT = 512;
const LOCAL_TTL = 60 * 60 * 1000;
const REDIS_LIMIT = 10000;
const REDIS_TTL = 7 * 24 * 60 * 60 * 1000;
const REDIS_TIMEOUT = 50;
const REDIS_REGISTRY = `recommendation:terms:v${RECOMMENDATION_TERMS_VERSION}:keys`;

const storeTerms = `
local time = redis.call('TIME')
local now = tonumber(time[1]) * 1000 + math.floor(tonumber(time[2]) / 1000)
redis.call('SET', KEYS[1], ARGV[1], 'PX', ARGV[2])
redis.call('ZREMRANGEBYSCORE', KEYS[2], '-inf', now - tonumber(ARGV[2]))
redis.call('ZADD', KEYS[2], now, KEYS[1])
local excess = redis.call('ZCARD', KEYS[2]) - tonumber(ARGV[3])
if excess > 0 then
  local removed = redis.call('ZRANGE', KEYS[2], 0, excess - 1)
  for _, key in ipairs(removed) do redis.call('DEL', key) end
  redis.call('ZREMRANGEBYRANK', KEYS[2], 0, excess - 1)
end
redis.call('PEXPIRE', KEYS[2], ARGV[2])
return 1
`;

@Injectable()
export class RecommendationContentService {
	private readonly localTerms = new Map<string, { terms: RecommendationTerm[]; expiresAt: number }>();
	private redisRetryAt = 0;

	constructor(@Inject(DI.redis) private redisClient: Redis) {}

	private async cached<T>(operation: () => Promise<T>, deadline: number): Promise<T | null> {
		const timeoutMs = Math.min(REDIS_TIMEOUT, deadline - Date.now());
		if (timeoutMs <= 0 || this.redisClient.status !== 'ready' || Date.now() < this.redisRetryAt) return null;
		let timeout: NodeJS.Timeout | undefined;
		try {
			return await Promise.race([
				operation(),
				new Promise<never>((_, reject) => { timeout = setTimeout(() => reject(new Error('推荐主题缓存超时')), timeoutMs); }),
			]);
		} catch {
			// 缓存可重建；短暂退避避免历史里的每篇内容分别等待故障 Redis。
			this.redisRetryAt = Date.now() + 30000;
			return null;
		} finally {
			clearTimeout(timeout);
		}
	}

	private remember(key: string, terms: RecommendationTerm[]): void {
		this.localTerms.delete(key);
		this.localTerms.set(key, { terms, expiresAt: Date.now() + LOCAL_TTL });
		while (this.localTerms.size > LOCAL_LIMIT) this.localTerms.delete(this.localTerms.keys().next().value!);
	}

	private parseTerms(value: string | null, kind: RecommendationContent['kind']): RecommendationTerm[] | null {
		if (value == null) return null;
		try {
			const terms: unknown = JSON.parse(value);
			if (!Array.isArray(terms) || terms.length > (kind === 'articles' ? 24 : 12)) return null;
			if (!terms.every(term => term && typeof term.text === 'string' && term.text.length <= 64 &&
				typeof term.score === 'number' && Number.isFinite(term.score) && term.score > 0 && typeof term.explicit === 'boolean')) return null;
			return terms as RecommendationTerm[];
		} catch {
			return null;
		}
	}

	private async termsFor(contents: readonly RecommendationContent[], deadline: number): Promise<RecommendationTerm[][]> {
		checkRecommendationDeadline(deadline);
		const keys = contents.map(recommendationContentKey);
		const result: (RecommendationTerm[] | null)[] = keys.map(key => {
			const cached = this.localTerms.get(key);
			if (!cached || cached.expiresAt <= Date.now()) {
				this.localTerms.delete(key);
				return null;
			}
			this.localTerms.delete(key);
			this.localTerms.set(key, cached);
			return cached.terms;
		});
		const missing = keys.flatMap((key, index) => result[index] === null ? [{ key, index }] : []);
		if (missing.length === 0) return result as RecommendationTerm[][];
		const cached = await this.cached(() => this.redisClient.mget(...missing.map(item => item.key)), deadline);
		const writes: { key: string; terms: RecommendationTerm[] }[] = [];
		for (const [position, { key, index }] of missing.entries()) {
			checkRecommendationDeadline(deadline);
			const saved = this.parseTerms(cached?.[position] ?? null, contents[index].kind);
			const completed = this.localTerms.get(key);
			const reusable = completed && completed.expiresAt > Date.now() ? completed.terms : null;
			const terms = saved ?? reusable ?? extractRecommendationTerms(contents[index], deadline);
			result[index] = terms;
			this.remember(key, terms);
			if (!saved && !reusable) writes.push({ key, terms });
		}
		if (writes.length > 0) await this.cached(async () => {
			const pipeline = this.redisClient.pipeline();
			for (const { key, terms } of writes) pipeline.eval(storeTerms, 2, key, REDIS_REGISTRY, JSON.stringify(terms), REDIS_TTL, REDIS_LIMIT);
			const results = await pipeline.exec();
			if (results?.some(([error]) => error)) throw new Error('推荐主题缓存写入失败');
			return results;
		}, deadline);
		checkRecommendationDeadline(deadline);
		return result as RecommendationTerm[][];
	}

	public async getTerms(content: RecommendationContent, options: { deadline: number }): Promise<RecommendationTerm[]> {
		return (await this.termsFor([content], options.deadline))[0];
	}

	public async getSourceQuery(content: RecommendationContent, options: { deadline: number }): Promise<RecommendationTextQuery | null> {
		return sourceRecommendationQuery(await this.getTerms(content, options));
	}

	public async buildQueries(interactions: readonly RecommendationContentInteraction[], now: number, viewerId: string | null, options: { deadline: number }): Promise<RecommendationTextQuery[]> {
		checkRecommendationDeadline(options.deadline);
		const history = selectRecommendationHistory(interactions, now, viewerId);
		if (history.length === 0) return [];
		const terms = await this.termsFor(history.map(item => item.content), options.deadline);
		return buildRecommendationTextQueries(history.map((item, index) => ({ terms: terms[index], weight: item.weight })));
	}
}

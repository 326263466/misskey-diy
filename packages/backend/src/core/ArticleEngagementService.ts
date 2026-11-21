/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { Inject, Injectable } from '@nestjs/common';
import { ARTICLE_READ_MIN_PROGRESS, getArticleReadThreshold } from 'misskey-js';
import type { Redis } from 'ioredis';
import { ArticleService } from '@/core/ArticleService.js';
import { DI } from '@/di-symbols.js';

const DAY = 24 * 60 * 60 * 1000;
const HISTORY_AGE = 90 * DAY;
const HISTORY_LIMIT = 200;
const EXPOSURE_LIMIT = 2000;
const REDIS_TIMEOUT = 200;

export type ArticleTrackingEvent = {
	articleId: string;
	type: 'exposure' | 'read';
	activeMs?: number;
	progress?: number;
};

// 同篇阅读一天内不刷新兴趣时间；阅读记录本身也代表曝光，不另存一份曝光键。
const recordEvents = `
local time = redis.call('TIME')
local now = tonumber(time[1]) * 1000 + math.floor(tonumber(time[2]) / 1000)
local day = tonumber(ARGV[1])
local historyAge = tonumber(ARGV[2])
redis.call('ZREMRANGEBYSCORE', KEYS[1], '-inf', now - day)
redis.call('ZREMRANGEBYSCORE', KEYS[2], '-inf', now - historyAge)
for i = 5, #ARGV, 2 do
  local id = ARGV[i]
  local readAt = tonumber(redis.call('ZSCORE', KEYS[2], id))
  if ARGV[i + 1] == 'read' then
    if not readAt or readAt <= now - day then
      redis.call('ZADD', KEYS[2], now, id)
    end
    redis.call('ZREM', KEYS[1], id)
  elseif not readAt or readAt <= now - day then
    redis.call('ZADD', KEYS[1], 'NX', now, id)
  end
end
for i = 1, 2 do
  local maximum = tonumber(ARGV[i + 2])
  local excess = redis.call('ZCARD', KEYS[i]) - maximum
  if excess > 0 then redis.call('ZREMRANGEBYRANK', KEYS[i], 0, excess - 1) end
end
redis.call('PEXPIRE', KEYS[1], day)
redis.call('PEXPIRE', KEYS[2], historyAge)
return 1
`;

@Injectable()
export class ArticleEngagementService {
	public static UnavailableError = class extends Error {};

	constructor(
		@Inject(DI.redis) private redisClient: Redis,
		private articleService: ArticleService,
	) {}

	private exposureKey(viewerId: string): string {
		return `article:engagement:exposure:${viewerId}`;
	}

	private readsKey(viewerId: string): string {
		return `article:engagement:reads:${viewerId}`;
	}

	private async cached<T>(operation: () => Promise<T>): Promise<T> {
		if (this.redisClient.status !== 'ready') throw new ArticleEngagementService.UnavailableError();
		let timeout: NodeJS.Timeout | undefined;
		try {
			return await Promise.race([
				operation(),
				new Promise<never>((_, reject) => { timeout = setTimeout(() => reject(new ArticleEngagementService.UnavailableError()), REDIS_TIMEOUT); }),
			]);
		} catch {
			throw new ArticleEngagementService.UnavailableError();
		} finally {
			clearTimeout(timeout);
		}
	}

	public async track(viewerId: string, events: readonly ArticleTrackingEvent[]): Promise<void> {
		const groups = new Map<string, ArticleTrackingEvent[]>();
		for (const event of events) groups.set(event.articleId, [...(groups.get(event.articleId) ?? []), event]);
		const accepted = await Promise.all([...groups].map(async ([articleId, articleEvents]) => {
			const article = await this.articleService.getArticle(articleId, { id: viewerId }).catch(error => {
				if (error instanceof ArticleService.NoSuchArticleError) return null;
				throw error;
			});
			if (!article) return null;
			const threshold = getArticleReadThreshold(article.content[0].text as string);
			// 两个条件必须来自同一条事件，不能把两次未达标上报拼成有效阅读。
			const read = articleEvents.some(event => event.type === 'read' &&
				typeof event.activeMs === 'number' && event.activeMs >= threshold &&
				typeof event.progress === 'number' && event.progress >= ARTICLE_READ_MIN_PROGRESS);
			if (!read && !articleEvents.some(event => event.type === 'exposure')) return null;
			return { articleId, type: read && article.userId !== viewerId ? 'read' : 'exposure' };
		}));
		const writes = accepted.filter(event => event !== null);
		if (writes.length === 0) return;
		await this.cached(() => this.redisClient.eval(recordEvents, 2, this.exposureKey(viewerId), this.readsKey(viewerId),
			DAY, HISTORY_AGE, EXPOSURE_LIMIT, HISTORY_LIMIT, ...writes.flatMap(event => [event.articleId, event.type])));
	}

	public async getSignals(viewerId: string, articleIds: readonly string[]): Promise<{ seenIds: Set<string>; readIds: Set<string> }> {
		const ids = [...new Set(articleIds)];
		const empty = () => ({ seenIds: new Set<string>(), readIds: new Set<string>() });
		if (ids.length === 0) return empty();
		try {
			const [exposures, reads] = await this.cached(() => Promise.all([
				this.redisClient.zmscore(this.exposureKey(viewerId), ...ids),
				this.redisClient.zmscore(this.readsKey(viewerId), ...ids),
			]));
			const now = Date.now();
			const signals = empty();
			for (let index = 0; index < ids.length; index++) {
				const readAt = reads[index] == null ? 0 : Number(reads[index]);
				const exposedAt = exposures[index] == null ? 0 : Number(exposures[index]);
				if (Math.max(readAt, exposedAt) > now - DAY) signals.seenIds.add(ids[index]);
				if (readAt > now - HISTORY_AGE) signals.readIds.add(ids[index]);
			}
			return signals;
		} catch {
			// 偏好统计故障时按无行为信号排序，不中断文章列表。
			return empty();
		}
	}

	public async getRecentReads(viewerId: string, limit = HISTORY_LIMIT): Promise<Array<{ articleId: string; readAt: number }>> {
		const count = Math.max(0, Math.min(HISTORY_LIMIT, Math.floor(limit)));
		if (!Number.isFinite(count) || count === 0) return [];
		try {
			const rows = await this.cached(() => this.redisClient.zrevrangebyscore(this.readsKey(viewerId), '+inf',
				`(${Date.now() - HISTORY_AGE}`, 'WITHSCORES', 'LIMIT', 0, count));
			const reads: Array<{ articleId: string; readAt: number }> = [];
			for (let index = 0; index < rows.length; index += 2) reads.push({ articleId: rows[index], readAt: Number(rows[index + 1]) });
			return reads;
		} catch {
			return [];
		}
	}
}

/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import * as mfm from 'mfm-js';
import type { entities } from 'misskey-js';
import { misskeyApi } from '@/utility/misskey-api.js';
import { REMOTE_SEARCH_DELAY } from '@/composables/use-search-query.js';

export const MAX_TOPIC_LENGTH = 128;
export const MAX_TOPICS = 1;
export const TOPIC_RESULT_LIMIT = 10;
export const TOPIC_SEARCH_DELAY = REMOTE_SEARCH_DELAY;
export type TopicTrend = entities.HashtagsTrendResponse[number];

export function topicKey(tag: string): string {
	return tag.normalize('NFKC').toLowerCase();
}

export function parseTopic(value: string): string | null {
	const tag = value.trim().replace(/^#/, '');
	if (!tag || /\s/u.test(tag) || Array.from(tag).length > MAX_TOPIC_LENGTH || Array.from(topicKey(tag)).length > MAX_TOPIC_LENGTH) return null;
	const nodes = mfm.parse(`#${tag}`);
	return nodes.length === 1 && nodes[0].type === 'hashtag' && nodes[0].props.hashtag === tag ? tag : null;
}

export function uniqueTopics(values: string[]): string[] {
	const seen = new Set<string>();
	return values.flatMap(value => {
		const tag = parseTopic(value);
		if (tag == null || seen.has(topicKey(tag))) return [];
		seen.add(topicKey(tag));
		return [tag];
	});
}

export function parseTopics(value: string): string[] {
	return uniqueTopics(value.split(/\s+/u));
}

/** Shared, bounded cache; concurrent pickers reuse the same public search request. */
export function createTopicSearch(fetchTopics: (query: string) => Promise<string[]>, { ttl = 60_000, capacity = 40 } = {}): (query: string) => Promise<string[]> {
	const cache = new Map<string, { expires: number; tags: string[] }>();
	const pending = new Map<string, Promise<string[]>>();
	return (query: string): Promise<string[]> => {
		const tag = query === '' ? '' : parseTopic(query);
		if (tag == null) return Promise.resolve([]);
		const key = topicKey(tag);
		const hit = cache.get(key);
		if (hit && hit.expires > Date.now()) {
			cache.delete(key);
			cache.set(key, hit);
			return Promise.resolve([...hit.tags]);
		}
		cache.delete(key);
		const inFlight = pending.get(key);
		if (inFlight) return inFlight.then(tags => [...tags]);
		const request = fetchTopics(key).then(values => {
			const tags = uniqueTopics(values).slice(0, TOPIC_RESULT_LIMIT);
			cache.set(key, { tags, expires: Date.now() + ttl });
			while (cache.size > capacity) cache.delete(cache.keys().next().value!);
			return tags;
		}).finally(() => pending.delete(key));
		pending.set(key, request);
		return request.then(tags => [...tags]);
	};
}

let trendSnapshot: { expires: number; topics: TopicTrend[] } | undefined;
let trendRequest: Promise<TopicTrend[]> | undefined;

function copyTopicTrends(topics: TopicTrend[]): TopicTrend[] {
	return topics.map(topic => ({ ...topic, chart: [...topic.chart] }));
}

export function readTopicTrends(): Promise<TopicTrend[]> {
	if (trendSnapshot && trendSnapshot.expires > Date.now()) return Promise.resolve(copyTopicTrends(trendSnapshot.topics));
	if (!trendRequest) {
		trendRequest = misskeyApi('hashtags/trend', {}, undefined, AbortSignal.timeout(10_000)).then(values => {
			const seen = new Set<string>();
			const topics = values.flatMap(value => {
				const tag = parseTopic(value.tag);
				if (tag == null || seen.has(topicKey(tag))) return [];
				seen.add(topicKey(tag));
				return [{ ...value, tag, chart: Array.isArray(value.chart) ? [...value.chart] : [] }];
			}).slice(0, TOPIC_RESULT_LIMIT);
			trendSnapshot = { topics, expires: Date.now() + 60_000 };
			return topics;
		}).finally(() => { trendRequest = undefined; });
	}
	return trendRequest.then(copyTopicTrends);
}

const searchTopicNames = createTopicSearch(async query => {
	const signal = AbortSignal.timeout(10_000);
	return misskeyApi('hashtags/search', { query, limit: TOPIC_RESULT_LIMIT }, undefined, signal);
});

export function searchTopics(query: string): Promise<string[]> {
	// 名称和统计共用热门快照，避免两个缓存各自过期后显示不同批次的数据。
	return query === '' ? readTopicTrends().then(topics => topics.map(topic => topic.tag)) : searchTopicNames(query);
}

/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { computed, ref, watch } from 'vue';
import type { entities } from 'misskey-js';
import { url as base } from '@@/js/config.js';
import { useInterval } from '@@/js/use-interval.js';
import { tryParseUrl } from '@@/js/url.js';

export function useRssFeed(widgetProps: { url: string; refreshIntervalSec: number }, onRefreshed?: () => void) {
	const feedItems = ref<entities.FetchRssResponse['items']>([]);
	const fetching = ref(true);
	const loadFailed = ref(false);
	const fetchEndpoint = computed(() => {
		const url = new URL('/api/fetch-rss', base);
		url.searchParams.set('url', widgetProps.url);
		return url.toString();
	});
	let intervalClear: (() => void) | null | undefined = null;
	let requestInProgress = false;

	async function refresh() {
		if (requestInProgress) return;
		requestInProgress = true;
		fetching.value = true;
		loadFailed.value = false;
		const endpoint = fetchEndpoint.value;
		try {
			const res = await window.fetch(endpoint, {});
			if (!res.ok) throw new Error('Failed to fetch RSS');
			const feed: entities.FetchRssResponse = await res.json();
			if (!Array.isArray(feed.items)) throw new Error('Invalid RSS response');
			if (endpoint !== fetchEndpoint.value) return;
			feedItems.value = feed.items.filter((item) => {
				if (typeof item.link !== 'string' || !item.link.trim() || typeof item.title !== 'string' || !item.title.trim()) return false;
				const itemUrl = tryParseUrl(item.link, base);
				return itemUrl != null && ['http:', 'https:'].includes(itemUrl.protocol);
			});
			onRefreshed?.();
		} catch {
			if (endpoint === fetchEndpoint.value) loadFailed.value = true;
		} finally {
			fetching.value = false;
			requestInProgress = false;
			// 配置在拉取时变化，旧响应不覆盖新订阅，并在当前请求结束后拉取新地址。
			if (endpoint !== fetchEndpoint.value) void refresh();
		}
	}

	watch(fetchEndpoint, refresh);
	watch(() => widgetProps.refreshIntervalSec, () => {
		if (intervalClear != null) {
			intervalClear();
		}
		intervalClear = useInterval(refresh, Math.max(10000, widgetProps.refreshIntervalSec * 1000), {
			immediate: true,
			afterMounted: true,
		});
	}, { immediate: true });

	return { feedItems, fetching, loadFailed, refresh };
}

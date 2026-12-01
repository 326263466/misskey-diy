/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { onActivated, onDeactivated, ref, watch } from 'vue';
import type { Channels, IChannelConnection, entities } from 'misskey-js';
import { createVisibilityAwareInterval } from '@@/js/interval.js';
import { useDocumentVisibility } from '@@/js/use-document-visibility.js';
import { useStream } from '@/stream.js';
import { store } from '@/store.js';
import { prefer } from '@/preferences.js';
import { misskeyApi } from '@/utility/misskey-api.js';
import { isArticle } from '@/utility/article.js';

type Listener = { updated: (article: entities.Page) => void; unavailable: () => void };
type Capture = { listeners: Set<Listener>; fetching: boolean; retry: boolean; article: entities.Page | null; unavailable: boolean };
const captures = new Map<string, Capture>();
const pendingRefreshes = new Map<string, Capture>();
const MAX_PARALLEL_REFRESHES = 4;
let refreshingCount = 0;
let connection: IChannelConnection<Channels['article']> | null = null;
let stopPolling: (() => void) | null = null;

function updated(article: entities.Page) {
	const capture = captures.get(article.id);
	if (!capture) return;
	if (capture.article?.updatedAt && article.updatedAt && capture.article.updatedAt > article.updatedAt) return;
	capture.article = article;
	capture.unavailable = false;
	capture.retry = false;
	for (const listener of capture.listeners) listener.updated(article);
}

function unavailable({ id }: { id: string }) {
	const capture = captures.get(id);
	if (!capture) return;
	capture.article = null;
	capture.unavailable = true;
	capture.retry = false;
	for (const listener of capture.listeners) listener.unavailable();
}

function refresh(id: string, capture: Capture) {
	if (capture.fetching) return;
	if (store.s.realtimeMode) {
		connection?.send(capture.retry ? 'refresh' : 'subscribe', { id });
		return;
	}
	pendingRefreshes.set(id, capture);
	drainRefreshes();
}

function drainRefreshes() {
	while (refreshingCount < MAX_PARALLEL_REFRESHES && pendingRefreshes.size > 0) {
		const [id, capture] = pendingRefreshes.entries().next().value!;
		pendingRefreshes.delete(id);
		if (captures.get(id) !== capture || store.s.realtimeMode) continue;
		refreshingCount++;
		void fetchArticle(id, capture).finally(() => {
			refreshingCount--;
			drainRefreshes();
		});
	}
}

async function fetchArticle(id: string, capture: Capture) {
	capture.fetching = true;
	try {
		// pages/show 不累计阅读量，适合更新已展示的内容。
		const article = await misskeyApi('pages/show', { pageId: id });
		if (captures.get(id) !== capture || store.s.realtimeMode) return;
		if (isArticle(article)) updated(article);
		else unavailable({ id });
	} catch (error) {
		if (captures.get(id) === capture && !store.s.realtimeMode && (error as { code?: string }).code === 'NO_SUCH_PAGE') unavailable({ id });
	} finally {
		capture.fetching = false;
	}
}

export function subscribeArticle(id: string, listener: Listener) {
	let capture = captures.get(id);
	const first = !capture;
	if (!capture) {
		capture = { listeners: new Set(), fetching: false, retry: false, article: null, unavailable: false };
		captures.set(id, capture);
	}
	capture.listeners.add(listener);
	if (capture.article) listener.updated(capture.article);
	else if (capture.unavailable) listener.unavailable();
	if (store.s.realtimeMode && !connection) {
		connection = useStream().useChannel('article');
		connection.on('ready', () => {
			for (const articleId of captures.keys()) connection?.send('subscribe', { id: articleId });
		});
		connection.on('updated', updated);
		connection.on('unavailable', unavailable);
		connection.on('retry', ({ id: articleId }) => {
			const current = captures.get(articleId);
			if (current) current.retry = true;
		});
	} else if (!store.s.realtimeMode && connection) {
		for (const articleId of captures.keys()) connection.send('unsubscribe', { id: articleId });
		connection.dispose();
		connection = null;
	}
	if (first) void refresh(id, capture);
	if (!stopPolling) {
		const interval = prefer.s.pollingInterval === 1 ? 22500 : prefer.s.pollingInterval === 2 ? 15000 : 10000;
		stopPolling = createVisibilityAwareInterval(() => {
			for (const [articleId, current] of captures) {
				if (!store.s.realtimeMode || current.retry) void refresh(articleId, current);
			}
		}, interval);
	}
	return () => {
		capture.listeners.delete(listener);
		if (capture.listeners.size === 0) {
			connection?.send('unsubscribe', { id });
			pendingRefreshes.delete(id);
			captures.delete(id);
		}
		if (captures.size === 0) {
			connection?.dispose();
			connection = null;
			stopPolling?.();
			stopPolling = null;
		}
	};
}

export function useArticleCapture(source: () => entities.Page | null, options: Listener & { active: () => boolean }) {
	const activated = ref(true);
	const visibility = useDocumentVisibility();
	onActivated(() => { activated.value = true; });
	onDeactivated(() => { activated.value = false; });
	watch([() => source()?.id, () => options.active() && activated.value && visibility.value === 'visible', () => options.active() ? store.s.realtimeMode : false], ([id, active], _previous, onCleanup) => {
		if (id && active) onCleanup(subscribeArticle(id, options));
	}, { immediate: true });
}

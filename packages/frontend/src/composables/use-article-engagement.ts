/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { onActivated, onBeforeUnmount, onDeactivated, ref, toValue, watch } from 'vue';
import { ARTICLE_READ_MIN_PROGRESS, getArticleReadThreshold } from 'misskey-js';
import type { MaybeRefOrGetter } from 'vue';
import { $i } from '@/i.js';
import { misskeyApi } from '@/utility/misskey-api.js';

type ArticleEvent = { articleId: string; type: 'exposure' } | { articleId: string; type: 'read'; activeMs: number; progress: number };
type Account = { id: string; token: string };
type QueuedEvent = { key: string; account: Account; event: ArticleEvent; attempts: number; retryAt: number };
type Article = { id: string; text?: string };

const EXPOSURE_DWELL = 1000;
const DEDUP_TTL = 24 * 60 * 60 * 1000;
const MAX_RECORDS = 2000;
const BATCH_SIZE = 20;
const recentEvents = new Map<string, number>();
const pendingEvents = new Map<string, QueuedEvent>();
const inFlightKeys = new Set<string>();
let queueTimer: number | undefined;
let inFlightReport: Promise<void> | null = null;
let queueListening = false;

function getAccount(): Account | null {
	return $i?.id && $i.token ? { id: $i.id, token: $i.token } : null;
}

function matchesAccount(account: Account): boolean {
	return account.id === $i?.id && account.token === $i?.token;
}

function trimMap<T>(map: Map<string, T>): void {
	while (map.size > MAX_RECORDS) map.delete(map.keys().next().value!);
}

function queueVisibilityChanged(): void {
	if (queueTimer !== undefined) window.clearTimeout(queueTimer);
	queueTimer = undefined;
	scheduleQueue();
}

function scheduleQueue(): void {
	if (pendingEvents.size === 0 && !inFlightReport) {
		if (queueListening) window.document.removeEventListener('visibilitychange', queueVisibilityChanged);
		queueListening = false;
		return;
	}
	if (!queueListening) {
		window.document.addEventListener('visibilitychange', queueVisibilityChanged);
		queueListening = true;
	}
	if (inFlightReport || queueTimer !== undefined || window.document.visibilityState !== 'visible') return;
	const nextRetry = Math.min(...Array.from(pendingEvents.values(), event => event.retryAt));
	queueTimer = window.setTimeout(() => {
		queueTimer = undefined;
		void reportEvents();
	}, Math.max(100, nextRetry - Date.now()));
}

function reportEvents(): Promise<void> {
	if (inFlightReport) return inFlightReport;
	if (window.document.visibilityState !== 'visible') return Promise.resolve();
	const batch: QueuedEvent[] = [];
	for (const [key, queued] of pendingEvents) {
		if (!matchesAccount(queued.account)) {
			pendingEvents.delete(key);
			continue;
		}
		if (queued.retryAt <= Date.now() && batch.length < BATCH_SIZE) {
			pendingEvents.delete(key);
			batch.push(queued);
			inFlightKeys.add(key);
		}
	}
	if (batch.length === 0) {
		scheduleQueue();
		return Promise.resolve();
	}
	inFlightReport = sendBatch(batch).finally(() => {
		inFlightReport = null;
		scheduleQueue();
	});
	return inFlightReport;
}

async function sendBatch(batch: QueuedEvent[]): Promise<void> {
	const controller = new AbortController();
	const timeout = window.setTimeout(() => controller.abort(), 10_000);
	try {
		// 队列保留产生事件时的身份，账号切换不能把旧事件交给新账号。
		await misskeyApi('articles/track', { events: batch.map(queued => queued.event) }, batch[0].account.token, controller.signal);
		for (const queued of batch) recentEvents.set(queued.key, Date.now());
		trimMap(recentEvents);
	} catch {
		for (const queued of batch) {
			queued.attempts++;
			if (queued.attempts >= 3 || !matchesAccount(queued.account)) continue;
			queued.retryAt = Date.now() + 1000 * 4 ** (queued.attempts - 1);
			pendingEvents.set(queued.key, queued);
		}
		trimMap(pendingEvents);
	} finally {
		window.clearTimeout(timeout);
		for (const queued of batch) inFlightKeys.delete(queued.key);
	}
}

/** 刷新推荐前等候已达标的事件；失败交给退避，不拖住推荐请求。 */
export async function flushArticleEngagement(): Promise<void> {
	if (queueTimer !== undefined) window.clearTimeout(queueTimer);
	queueTimer = undefined;
	const queuedKeys = new Set(pendingEvents.keys());
	if (inFlightReport) await inFlightReport;
	while (window.document.visibilityState === 'visible' && Array.from(queuedKeys).some(key => {
		const queued = pendingEvents.get(key);
		return queued && matchesAccount(queued.account) && queued.retryAt <= Date.now();
	})) {
		await reportEvents();
	}
	scheduleQueue();
}

function enqueueEvent(account: Account, event: ArticleEvent): void {
	if (!matchesAccount(account)) return;
	const now = Date.now();
	for (const [key, recordedAt] of recentEvents) {
		if (now - recordedAt >= DEDUP_TTL) recentEvents.delete(key);
	}
	const key = JSON.stringify([account.id, event.articleId, event.type]);
	if (recentEvents.has(key) || pendingEvents.has(key) || inFlightKeys.has(key)) return;
	pendingEvents.set(key, { key, account, event, attempts: 0, retryAt: now });
	trimMap(pendingEvents);
	scheduleQueue();
}

type VisibilityListener = (entry: IntersectionObserverEntry) => void;
const visibilityListeners = new Map<Element, Set<VisibilityListener>>();
let observer: IntersectionObserver | undefined;

function observeElement(element: HTMLElement, listener: VisibilityListener): () => void {
	if (typeof IntersectionObserver === 'undefined') return () => {};
	observer ??= new IntersectionObserver(entries => {
		for (const entry of entries) {
			for (const callback of visibilityListeners.get(entry.target) ?? []) callback(entry);
		}
	}, { threshold: [0, 0.1] });
	const listeners = visibilityListeners.get(element) ?? new Set<VisibilityListener>();
	listeners.add(listener);
	visibilityListeners.set(element, listeners);
	observer.observe(element);
	return () => {
		listeners.delete(listener);
		if (listeners.size === 0) {
			visibilityListeners.delete(element);
			observer?.unobserve(element);
		}
		if (visibilityListeners.size === 0) {
			observer?.disconnect();
			observer = undefined;
		}
	};
}

function getVisibleBody(element: HTMLElement): { progress: number } | null {
	if (!element.isConnected) return null;
	const rect = element.getBoundingClientRect();
	if (rect.width <= 0 || rect.height <= 0) return null;
	let top = Math.max(0, rect.top);
	let bottom = Math.min(window.innerHeight, rect.bottom);
	let left = Math.max(0, rect.left);
	let right = Math.min(window.innerWidth, rect.right);
	for (let ancestor: HTMLElement | null = element; ancestor; ancestor = ancestor.parentElement) {
		const style = getComputedStyle(ancestor);
		if (style.visibility === 'hidden' || style.visibility === 'collapse') return null;
		if (ancestor === element) continue;
		const clipsX = /^(auto|scroll|hidden|clip)$/.test(style.overflowX || style.overflow);
		const clipsY = /^(auto|scroll|hidden|clip)$/.test(style.overflowY || style.overflow);
		if (!clipsX && !clipsY) continue;
		const bounds = ancestor.getBoundingClientRect();
		if (clipsX) {
			left = Math.max(left, bounds.left + ancestor.clientLeft);
			right = Math.min(right, bounds.left + ancestor.clientLeft + ancestor.clientWidth);
		}
		if (clipsY) {
			top = Math.max(top, bounds.top + ancestor.clientTop);
			bottom = Math.min(bottom, bounds.top + ancestor.clientTop + ancestor.clientHeight);
		}
	}
	if (bottom <= top || right <= left) return null;
	return { progress: Math.min(1, Math.max(0, (bottom - rect.top) / rect.height)) };
}

function useArticleEngagement(
	article: MaybeRefOrGetter<Article | null>,
	element: MaybeRefOrGetter<HTMLElement | null>,
	enabled: MaybeRefOrGetter<boolean>,
	type: ArticleEvent['type'],
): void {
	const active = ref(true);
	onActivated(() => { active.value = true; });
	onDeactivated(() => { active.value = false; });
	let update = () => {};
	const stop = watch([
		() => toValue(element),
		() => toValue(article)?.id,
		() => type === 'read' ? toValue(article)?.text : undefined,
		() => $i?.id,
		() => $i?.token,
	], ([target, articleId, text], _previous, onCleanup) => {
		update = () => {};
		const account = getAccount();
		if (!target || !articleId || !account) return;
		const threshold = type === 'read' ? getArticleReadThreshold(text ?? '') : EXPOSURE_DWELL;
		let observed = false;
		let exposed = false;
		let reported = false;
		let activeMs = 0;
		let activeSince: number | null = null;
		let progress = 0;
		let timer: number | undefined;
		const clearTimer = () => {
			if (timer !== undefined) window.clearTimeout(timer);
			timer = undefined;
		};
		const isActive = () => active.value && toValue(enabled) && target.isConnected && toValue(article)?.id === articleId && window.document.visibilityState === 'visible' && matchesAccount(account);
		update = () => {
			const now = Date.now();
			if (activeSince !== null) activeMs += Math.max(0, now - activeSince);
			activeSince = null;
			if (type === 'exposure') {
				if (!isActive() || !exposed) {
					clearTimer();
					reported = false;
					return;
				}
				if (timer === undefined && !reported) {
					timer = window.setTimeout(() => {
						timer = undefined;
						if (!isActive() || !exposed) return;
						reported = true;
						enqueueEvent(account, { articleId, type: 'exposure' });
					}, EXPOSURE_DWELL);
				}
				return;
			}
			clearTimer();
			const visible = observed && isActive() ? getVisibleBody(target) : null;
			if (!visible) {
				reported = false;
				return;
			}
			progress = Math.max(progress, visible.progress);
			if (reported) return;
			if (activeMs >= threshold && progress >= ARTICLE_READ_MIN_PROGRESS) {
				reported = true;
				enqueueEvent(account, { articleId, type: 'read', activeMs: Math.min(3_600_000, Math.floor(activeMs)), progress });
				return;
			}
			activeSince = now;
			// 停留已达标时等待真实滚动，不用轮询长文进度。
			if (activeMs < threshold) timer = window.setTimeout(update, threshold - activeMs);
		};
		const sessionUpdate = update;
		const unobserve = observeElement(target, entry => {
			observed = true;
			exposed = entry.isIntersecting && entry.intersectionRatio >= 0.1;
			sessionUpdate();
		});
		window.document.addEventListener('visibilitychange', sessionUpdate);
		if (type === 'read') {
			// 捕获嵌套滚动容器；长正文即使可见比例不到 10% 也能累计阅读。
			window.addEventListener('scroll', sessionUpdate, true);
			window.addEventListener('resize', sessionUpdate);
		}
		onCleanup(() => {
			clearTimer();
			unobserve();
			window.document.removeEventListener('visibilitychange', sessionUpdate);
			window.removeEventListener('scroll', sessionUpdate, true);
			window.removeEventListener('resize', sessionUpdate);
		});
	}, { immediate: true, flush: 'post' });
	watch([active, () => toValue(enabled)], () => update(), { flush: 'sync' });
	onBeforeUnmount(stop);
}

export function useArticleExposure(
	article: MaybeRefOrGetter<{ id: string } | null>,
	element: MaybeRefOrGetter<HTMLElement | null>,
	enabled: MaybeRefOrGetter<boolean> = true,
): void {
	useArticleEngagement(article, element, enabled, 'exposure');
}

export function useArticleReading(
	article: MaybeRefOrGetter<{ id: string; text: string } | null>,
	element: MaybeRefOrGetter<HTMLElement | null>,
	enabled: MaybeRefOrGetter<boolean> = true,
): void {
	useArticleEngagement(article, element, enabled, 'read');
}

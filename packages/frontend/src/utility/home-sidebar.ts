/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { onBeforeUnmount, onMounted } from 'vue';
import type { entities } from 'misskey-js';
import { $i } from '@/i.js';
import { Cache } from '@/utility/cache.js';
import { misskeyApi } from '@/utility/misskey-api.js';

type HomeSidebar = {
	announcements: entities.Announcement[] | null;
	rankings: Record<'today' | 'consecutive' | 'total', entities.CheckinRankingResponse['items'] | null>;
};

const caches = new Map<string, Cache<HomeSidebar>>();
const refreshes = new Map<string, Promise<HomeSidebar>>();
const freshUntil = new Map<string, number>();
const rankingLimit = 5;

function getHomeSidebarCache(): Cache<HomeSidebar> {
	const account = $i?.id ?? '';
	let cache = caches.get(account);
	if (!cache) {
		cache = new Cache(Infinity, async () => {
			const signal = AbortSignal.timeout(5000);
			const [active, archived, today, consecutive, total] = await Promise.allSettled([
				misskeyApi('announcements', { isActive: true, page: 1, pageSize: 3 }, undefined, signal),
				misskeyApi('announcements', { isActive: false, page: 1, pageSize: 3 }, undefined, signal),
				misskeyApi('checkin/ranking', { type: 'today', offset: 0, limit: rankingLimit }, undefined, signal),
				misskeyApi('checkin/ranking', { type: 'consecutive', offset: 0, limit: rankingLimit }, undefined, signal),
				misskeyApi('checkin/ranking', { type: 'total', offset: 0, limit: rankingLimit }, undefined, signal),
			]);
			const previous = cache?.value.value;
			const announcements = [active, archived].flatMap(result => result.status === 'fulfilled' ? result.value.items : []);
			const complete = [active, archived, today, consecutive, total].every(result => result.status === 'fulfilled');
			freshUntil.set(account, complete ? Date.now() + 5 * 60 * 1000 : 0);
			return {
				announcements: active.status === 'rejected' || archived.status === 'rejected' ? previous?.announcements ?? null
					: [...new Map(announcements.map(item => [item.id, item])).values()].sort((a, b) => b.createdAt.localeCompare(a.createdAt) || b.id.localeCompare(a.id)).slice(0, 3),
				rankings: {
					today: today.status === 'fulfilled' ? today.value.items.slice(0, rankingLimit) : previous?.rankings.today ?? null,
					consecutive: consecutive.status === 'fulfilled' ? consecutive.value.items.slice(0, rankingLimit) : previous?.rankings.consecutive ?? null,
					total: total.status === 'fulfilled' ? total.value.items.slice(0, rankingLimit) : previous?.rankings.total ?? null,
				},
			};
		});
		caches.set(account, cache);
	}
	return cache;
}

export function refreshHomeSidebar(force = false): Promise<HomeSidebar> {
	const account = $i?.id ?? '';
	const pending = refreshes.get(account);
	if (pending) return pending;
	const cache = getHomeSidebarCache();
	if (force || Date.now() >= (freshUntil.get(account) ?? 0)) cache.delete();
	const request = cache.fetch().finally(() => { refreshes.delete(account); });
	refreshes.set(account, request);
	return request;
}

export function useHomeSidebar() {
	const cache = getHomeSidebarCache();
	const refresh = () => {
		if (window.document.visibilityState !== 'hidden') void refreshHomeSidebar();
	};
	onMounted(() => {
		refresh();
		window.addEventListener('focus', refresh);
		window.addEventListener('online', refresh);
		window.document.addEventListener('visibilitychange', refresh);
	});
	onBeforeUnmount(() => {
		window.removeEventListener('focus', refresh);
		window.removeEventListener('online', refresh);
		window.document.removeEventListener('visibilitychange', refresh);
	});
	return cache.value;
}

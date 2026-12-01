/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import type { entities } from 'misskey-js';
import { $i } from '@/i.js';
import { Cache } from '@/utility/cache.js';
import { misskeyApi } from '@/utility/misskey-api.js';
import { publishCheckinStatus } from '@/composables/use-checkin-status.js';

type HomeSidebar = {
	announcements: entities.Announcement[];
	rankings: Record<'today' | 'consecutive' | 'total', entities.CheckinRankingResponse['items'] | null>;
};

const caches = new Map<string, Cache<HomeSidebar>>();
const refreshes = new Map<string, Promise<HomeSidebar>>();
const rankingLimit = 5;

export function getHomeSidebarCache(): Cache<HomeSidebar> {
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
			return {
				announcements: previous && (active.status === 'rejected' || archived.status === 'rejected') ? previous.announcements
					: [...new Map(announcements.map(item => [item.id, item])).values()]
						.sort((a, b) => b.createdAt.localeCompare(a.createdAt) || b.id.localeCompare(a.id)).slice(0, 3),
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

export function refreshHomeSidebar(): Promise<HomeSidebar> {
	const account = $i?.id ?? '';
	const pending = refreshes.get(account);
	if (pending) return pending;
	const cache = getHomeSidebarCache();
	// delete invalidates freshness but deliberately retains the currently rendered snapshot.
	cache.delete();
	const request = cache.fetch().finally(() => { refreshes.delete(account); });
	refreshes.set(account, request);
	return request;
}

// Resolve both cards before the home shell is shown: no empty card or skeleton is painted first.
export async function prepareHomeSidebar(): Promise<void> {
	const accountId = $i?.id;
	await Promise.allSettled([
		getHomeSidebarCache().fetch(),
		accountId ? misskeyApi('i/checkin-status', {}, undefined, AbortSignal.timeout(5000)).then(status => {
			if ($i?.id === accountId) publishCheckinStatus(accountId, status, { broadcast: false });
		}) : Promise.resolve(),
	]);
}

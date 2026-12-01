/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import type { entities } from 'misskey-js';
import { $i } from '@/i.js';
import { store } from '@/store.js';
import { misskeyApi } from '@/utility/misskey-api.js';
import { createSearchCache } from '@/utility/search-cache.js';

export type UserSuggestions = { items: entities.UserLite[]; hasMore: boolean; nextOffset: number | null };
export const userSuggestionCache = createSearchCache<UserSuggestions>();

export function getRecentUsers(signal?: AbortSignal): Promise<entities.UserLite[]> {
	const userIds = store.s.recentlyUsedUsers;
	return userIds.length ? misskeyApi('users/show', { userIds }, undefined, signal) : Promise.resolve([]);
}

export function rememberUser(id: string): void {
	store.set('recentlyUsedUsers', [id, ...store.s.recentlyUsedUsers.filter(recentId => recentId !== id)].slice(0, 16));
}

export function userSuggestionKey(query: string, host: string | undefined, offset: number): string {
	return JSON.stringify([$i?.id ?? null, query.trim().toLowerCase(), host?.trim().toLowerCase(), offset]);
}

export function searchUserSuggestions(query: string, host: string | undefined, offset: number, signal: AbortSignal): Promise<UserSuggestions> {
	query = query.trim();
	host = host?.trim().toLowerCase();
	return userSuggestionCache.fetch(userSuggestionKey(query, host, offset), async requestSignal => {
		try {
			return await misskeyApi('users/search-suggestions', { query, host, offset, limit: 10 }, undefined, requestSignal);
		} catch (error) {
			// Mentioning remains available when directory search is restricted.
			if (requestSignal.aborted || !(error && typeof error === 'object' && 'code' in error && error.code === 'ROLE_PERMISSION_DENIED')) throw error;
			const found = await misskeyApi('users/search-by-username-and-host', { username: query, host, offset, limit: 11, detail: false }, undefined, requestSignal);
			return { items: found.slice(0, 10), hasMore: found.length > 10, nextOffset: found.length > 10 ? offset + 10 : null };
		}
	}, signal);
}

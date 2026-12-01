/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { onScopeDispose, ref, shallowRef, watch } from 'vue';
import type { Ref } from 'vue';
import type { entities } from 'misskey-js';
import { searchUserSuggestions, userSuggestionCache, userSuggestionKey } from '@/utility/user-suggestions.js';
import { REMOTE_SEARCH_DELAY } from '@/composables/use-search-query.js';

/** Shared by mention suggestions and the user selector; search results are never treated as the full directory. */
export function useUserSearch(query: Ref<string>, host: Ref<string | undefined>, enabled: Ref<boolean>) {
	const items = shallowRef<entities.UserLite[]>([]);
	const fetching = ref(false);
	const failed = ref(false);
	const nextOffset = ref<number | null>(null);
	let timer: number | undefined;
	let controller: AbortController | undefined;
	let version = 0;

	function cancel(options: { preserveState?: boolean } = {}) {
		version++;
		window.clearTimeout(timer);
		timer = undefined;
		controller?.abort();
		controller = undefined;
		if (!options.preserveState) fetching.value = false;
	}

	async function run(append = false) {
		if (!enabled.value || (!query.value.trim() && !host.value?.trim())) return;
		cancel();
		const revision = version;
		const currentController = new AbortController();
		controller = currentController;
		fetching.value = true;
		failed.value = false;
		const offset = append ? nextOffset.value : 0;
		if (offset == null) { fetching.value = false; return; }
		try {
			const result = await searchUserSuggestions(query.value, host.value, offset, currentController.signal);
			if (revision !== version || currentController.signal.aborted) return;
			items.value = [...new Map([...(append ? items.value : []), ...result.items].map(user => [user.id, user])).values()];
			nextOffset.value = result.hasMore ? result.nextOffset : null;
		} catch {
			if (revision === version && !currentController.signal.aborted) failed.value = true;
		} finally {
			if (revision === version) fetching.value = false;
		}
	}

	watch([() => query.value.trim(), () => host.value?.trim().toLowerCase(), enabled], () => {
		cancel();
		items.value = [];
		nextOffset.value = null;
		failed.value = false;
		if (!enabled.value || (!query.value.trim() && !host.value?.trim())) return;
		const cached = userSuggestionCache.get(userSuggestionKey(query.value, host.value, 0));
		if (cached) {
			items.value = cached.items;
			nextOffset.value = cached.hasMore ? cached.nextOffset : null;
			return;
		}
		fetching.value = true;
		timer = window.setTimeout(() => { void run(); }, REMOTE_SEARCH_DELAY);
	}, { immediate: true, flush: 'sync' });
	onScopeDispose(cancel);

	function loadMore() { if (!fetching.value && nextOffset.value != null) void run(true); }

	function retry() { if (!fetching.value) void run(items.value.length > 0); }

	return { items, fetching, failed, nextOffset, loadMore, retry, cancel };
}

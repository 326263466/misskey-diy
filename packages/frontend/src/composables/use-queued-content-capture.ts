/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { onActivated, onDeactivated, onScopeDispose, ref, watch } from 'vue';
import { useDocumentVisibility } from '@@/js/use-document-visibility.js';
import { store } from '@/store.js';

export function useQueuedContentCapture<T extends { id: string }>(
	source: () => readonly T[],
	active: () => boolean,
	subscribe: (item: T) => () => void,
) {
	const subscriptions = new Map<string, () => void>();
	const visibility = useDocumentVisibility();
	const activated = ref(true);
	onActivated(() => { activated.value = true; });
	onDeactivated(() => { activated.value = false; });

	function stopAll() {
		for (const stop of subscriptions.values()) stop();
		subscriptions.clear();
	}

	watch([
		() => active() && activated.value && visibility.value === 'visible' ? source() : [],
		() => store.s.realtimeMode,
	], ([items, realtime], [, previousRealtime]) => {
		if (realtime !== previousRealtime) stopAll();
		const ids = new Set(items.map(item => item.id));
		for (const [id, stop] of subscriptions) {
			if (!ids.has(id)) {
				stop();
				subscriptions.delete(id);
			}
		}
		for (const item of items) {
			if (!subscriptions.has(item.id)) subscriptions.set(item.id, subscribe(item));
		}
	}, { immediate: true });

	onScopeDispose(stopAll);
}

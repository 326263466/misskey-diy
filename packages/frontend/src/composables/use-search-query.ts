/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { readonly, shallowRef, watch } from 'vue';
import type { Ref } from 'vue';

export const REMOTE_SEARCH_DELAY = 250;
export const LOCAL_SEARCH_DELAY = 150;

/** 输入立即更新；只延迟远程搜索参数，清空时立即恢复列表。 */
export function useSearchQuery<T extends string | null | undefined>(source: Ref<T>, delay = REMOTE_SEARCH_DELAY, composing?: Ref<boolean>) {
	const normalized = () => (source.value == null ? source.value : source.value.trim()) as T;
	const query = shallowRef<T>(normalized());
	watch([normalized, () => composing?.value ?? false], ([value, isComposing], _previous, onCleanup) => {
		if (isComposing) return;
		if (!value || value === query.value) {
			query.value = value;
			return;
		}
		const timer = window.setTimeout(() => { query.value = value; }, delay);
		onCleanup(() => window.clearTimeout(timer));
	}, { flush: 'sync' });
	return readonly(query);
}

/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { onScopeDispose, readonly, ref, toValue, watch } from 'vue';
import type { MaybeRefOrGetter } from 'vue';

export function useLoadingIndicator(loading: MaybeRefOrGetter<boolean | undefined>, minimumDuration: MaybeRefOrGetter<number> = 400) {
	const showing = ref(false);
	let startedAt = 0;
	let timer: number | undefined;

	watch([() => Boolean(toValue(loading)), () => toValue(minimumDuration)], ([pending, duration]) => {
		window.clearTimeout(timer);
		timer = undefined;
		if (pending) {
			if (!showing.value) startedAt = performance.now();
			showing.value = true;
			return;
		}
		const remaining = duration - (performance.now() - startedAt);
		if (showing.value && remaining > 0) {
			// 只延长反馈，不阻塞请求结果的渲染。
			timer = window.setTimeout(() => {
				showing.value = false;
				timer = undefined;
			}, remaining);
		} else {
			showing.value = false;
		}
	}, { immediate: true, flush: 'sync' });

	onScopeDispose(() => window.clearTimeout(timer));
	return readonly(showing);
}

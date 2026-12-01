/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { computed, onMounted, onScopeDispose, ref, toValue } from 'vue';
import type { MaybeRefOrGetter } from 'vue';
import { prefer } from '@/preferences.js';

export function useModalMotion(duration: MaybeRefOrGetter<number> = 150) {
	const query = window.matchMedia('(prefers-reduced-motion: reduce)');
	const reduced = ref(query.matches);
	const update = (event: MediaQueryListEvent) => { reduced.value = event.matches; };
	onMounted(() => query.addEventListener('change', update));
	onScopeDispose(() => query.removeEventListener('change', update));
	return computed(() => prefer.s.animation && !reduced.value ? toValue(duration) : 0);
}

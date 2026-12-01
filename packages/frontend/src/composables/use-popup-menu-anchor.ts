/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { shallowReactive, watch } from 'vue';

const openMenus = shallowReactive(new WeakMap<HTMLElement, number>());

export function isPopupMenuOpen(anchor: HTMLElement | null): boolean {
	return anchor != null && openMenus.has(anchor);
}

/** Keep hover controls visible until their menu (including its closing animation) unmounts. */
export function usePopupMenuAnchor(anchor: () => HTMLElement | null | undefined): void {
	watch(anchor, (element, _previous, onCleanup) => {
		if (element == null) return;
		openMenus.set(element, (openMenus.get(element) ?? 0) + 1);

		onCleanup(() => {
			const remaining = (openMenus.get(element) ?? 1) - 1;
			if (remaining > 0) {
				openMenus.set(element, remaining);
			} else {
				openMenus.delete(element);
			}
		});
	}, { immediate: true });
}

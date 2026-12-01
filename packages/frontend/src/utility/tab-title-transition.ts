/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

function resetWidth(el: Element): void {
	if (el instanceof HTMLElement) el.style.width = '';
}

export const tabTitleTransition = {
	onEnter(el: Element): void {
		if (!(el instanceof HTMLElement)) return;
		const width = el.getBoundingClientRect().width;
		el.style.width = '0';
		el.style.paddingLeft = '0';
		el.offsetWidth; // Apply the collapsed width before expanding.
		el.style.width = `${width}px`;
		el.style.paddingLeft = '';
	},
	onLeave(el: Element): void {
		if (!(el instanceof HTMLElement)) return;
		el.style.width = `${el.getBoundingClientRect().width}px`;
		el.style.paddingLeft = '';
		el.offsetWidth; // Apply the measured width before collapsing.
		el.style.width = '0';
		el.style.paddingLeft = '0';
	},
	onAfterEnter: resetWidth,
	onAfterLeave: resetWidth,
};

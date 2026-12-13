/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */
import { getHTMLElementOrNull } from '@/utility/get-dom-node-or-null.js';

type FocusTrapOptions = {
	zIndex: number;
	hasInteractionWithOtherFocusTrappedEls?: boolean;
};

const focusTrapElements = new Map<HTMLElement, FocusTrapOptions>();
const ignoreElements = [
	'script',
	'style',
];

function shouldIgnoreElement(el: HTMLElement): boolean {
	return ignoreElements.includes(el.tagName.toLowerCase()) || el.hasAttribute('data-toast-host');
}

function containsFocusTrappedElements(el: HTMLElement): boolean {
	return Array.from(focusTrapElements.keys()).some((focusTrapElement) => {
		return el.contains(focusTrapElement);
	});
}

function getHighestZIndexElement(): { el: HTMLElement; zIndex: number; } | null {
	let highestZIndexElement: HTMLElement | null = null;
	let highestZIndex = -Infinity;

	focusTrapElements.forEach(({ zIndex }, el) => {
		if (zIndex > highestZIndex) {
			highestZIndex = zIndex;
			highestZIndexElement = el;
		}
	});

	return highestZIndexElement == null ? null : {
		el: highestZIndexElement,
		zIndex: highestZIndex,
	};
}

function restoreFocusTrap(el: HTMLElement, highestZIndexElement: ReturnType<typeof getHighestZIndexElement>): void {
	if (el.inert === true) {
		el.inert = false;
	}

	if (el.parentElement != null && el !== window.document.body) {
		el.parentElement.childNodes.forEach((siblingNode) => {
			const siblingEl = getHTMLElementOrNull(siblingNode);
			if (!siblingEl) return;
			if (
				siblingEl !== el &&
				(
					highestZIndexElement == null ||
					siblingEl === highestZIndexElement.el ||
					siblingEl.contains(highestZIndexElement.el) ||
					highestZIndexElement.el.contains(siblingEl)
				)
			) {
				siblingEl.inert = false;
			} else if (
				highestZIndexElement != null &&
				siblingEl !== highestZIndexElement.el &&
				!siblingEl.contains(highestZIndexElement.el) &&
				!highestZIndexElement.el.contains(siblingEl) &&
				!shouldIgnoreElement(siblingEl)
			) {
				siblingEl.inert = true;
			} else {
				siblingEl.inert = false;
			}
		});
		restoreFocusTrap(el.parentElement, highestZIndexElement);
	}
}

function applyFocusTrap(el: HTMLElement, hasInteractionWithOtherFocusTrappedEls: boolean): void {
	if (el.inert === true) {
		el.inert = false;
	}

	if (el.parentElement != null && el !== window.document.body) {
		el.parentElement.childNodes.forEach((siblingNode) => {
			const siblingEl = getHTMLElementOrNull(siblingNode);
			if (!siblingEl) return;
			if (
				siblingEl !== el &&
				(
					hasInteractionWithOtherFocusTrappedEls === false ||
					(!focusTrapElements.has(siblingEl) && !containsFocusTrappedElements(siblingEl))
				) &&
				!shouldIgnoreElement(siblingEl)
			) {
				siblingEl.inert = true;
			}
		});
		applyFocusTrap(el.parentElement, hasInteractionWithOtherFocusTrappedEls);
	}
}

export function focusTrap(el: HTMLElement, options: FocusTrapOptions): { release: () => void } {
	const highest = getHighestZIndexElement();
	if (highest && options.zIndex < highest.zIndex) {
		focusTrapElements.set(el, options);
		applyFocusTrap(highest.el, focusTrapElements.get(highest.el)?.hasInteractionWithOtherFocusTrappedEls ?? false);
	} else {
		applyFocusTrap(el, options.hasInteractionWithOtherFocusTrappedEls ?? false);
		focusTrapElements.set(el, options);
	}

	return {
		release: () => {
			focusTrapElements.delete(el);
			restoreFocusTrap(el, getHighestZIndexElement());
		},
	};
}

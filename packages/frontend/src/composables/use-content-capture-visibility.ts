/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { computed, onUnmounted, ref, watch } from 'vue';
import type { Ref } from 'vue';

type CaptureVisibilityListener = (isNearViewport: boolean) => void;

const CAPTURE_ROOT_MARGIN = '200% 0px';
const captureDocumentVisibility = ref(window.document.visibilityState);
const captureVisibilityListeners = new Map<HTMLElement, Set<CaptureVisibilityListener>>();
const captureVisibilityStates = new WeakMap<HTMLElement, boolean>();
let captureVisibilityObserver: IntersectionObserver | null = null;

window.document.addEventListener('visibilitychange', () => {
	captureDocumentVisibility.value = window.document.visibilityState;
});

function getCaptureVisibilityObserver(): IntersectionObserver | null {
	if (typeof window.IntersectionObserver !== 'function') return null;

	if (captureVisibilityObserver == null) {
		captureVisibilityObserver = new window.IntersectionObserver((entries) => {
			for (const entry of entries) {
				const element = entry.target as HTMLElement;
				captureVisibilityStates.set(element, entry.isIntersecting);
				for (const listener of captureVisibilityListeners.get(element) ?? []) {
					listener(entry.isIntersecting);
				}
			}
		}, {
			rootMargin: CAPTURE_ROOT_MARGIN,
		});
	}

	return captureVisibilityObserver;
}

function observeCaptureVisibility(element: HTMLElement, listener: CaptureVisibilityListener): () => void {
	const observer = getCaptureVisibilityObserver();
	if (observer == null) {
		listener(true);
		return () => {};
	}

	let listeners = captureVisibilityListeners.get(element);
	if (listeners == null) {
		listeners = new Set();
		captureVisibilityListeners.set(element, listeners);
		observer.observe(element);
	}
	listeners.add(listener);

	const currentState = captureVisibilityStates.get(element);
	if (currentState != null) listener(currentState);

	return () => {
		const currentListeners = captureVisibilityListeners.get(element);
		if (currentListeners == null) return;
		currentListeners.delete(listener);
		if (currentListeners.size > 0) return;

		captureVisibilityListeners.delete(element);
		captureVisibilityStates.delete(element);
		observer.unobserve(element);
	};
}

export function useContentCaptureVisibility(rootEl?: Ref<HTMLElement | null>): Readonly<Ref<boolean>> {
	const isNearViewport = ref(rootEl == null);
	let stopObserving: (() => void) | null = null;

	if (rootEl != null) {
		watch(rootEl, (element) => {
			stopObserving?.();
			stopObserving = null;
			isNearViewport.value = false;

			if (element != null) {
				stopObserving = observeCaptureVisibility(element, (isVisible) => {
					isNearViewport.value = isVisible;
				});
			}
		}, { immediate: true });
	}

	onUnmounted(() => {
		stopObserving?.();
	});

	return computed(() => captureDocumentVisibility.value === 'visible' && isNearViewport.value);
}

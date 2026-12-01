/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { ref, shallowRef, watch, onBeforeUnmount } from 'vue';
import type { Ref } from 'vue';

export type TooltipPointerPosition = { x: number; y: number };

export function useTooltip(
	elRef: Ref<HTMLElement | { $el: HTMLElement } | null | undefined>,
	onShow: (showing: Ref<boolean>, pointerPosition: Ref<TooltipPointerPosition | null>) => void,
	delay?: number,
): void {
	let isHovering = false;
	const pointerPosition = shallowRef<TooltipPointerPosition | null>(null);

	// iOS(Androidも？)では、要素をタップした直後に(おせっかいで)mouseoverイベントを発火させたりするため、それを無視するためのフラグ
	// 無視しないと、画面に触れてないのにツールチップが出たりし、ユーザビリティが損なわれる
	// TODO: 一度でもタップすると二度とマウスでツールチップ出せなくなるのをどうにかする 定期的にfalseに戻すとか...？
	let shouldIgnoreMouseover = false;

	let timeoutId: number;

	let changeShowingState: (() => void) | null;

	let autoHidingTimer: number | null = null;

	const open = () => {
		close();
		if (!isHovering) return;
		if (elRef.value == null) return;
		const el = elRef.value instanceof Element ? elRef.value : elRef.value.$el;
		if (!window.document.body.contains(el)) return; // openしようとしたときに既に元要素がDOMから消えている場合があるため

		const showing = ref(true);
		onShow(showing, pointerPosition);
		changeShowingState = () => {
			showing.value = false;
		};

		autoHidingTimer = window.setInterval(() => {
			if (elRef.value == null || !window.document.body.contains(elRef.value instanceof Element ? elRef.value : elRef.value.$el)) {
				if (!isHovering) return;
				isHovering = false;
				window.clearTimeout(timeoutId);
				close();
				if (autoHidingTimer != null) window.clearInterval(autoHidingTimer);
			}
		}, 1000);
	};

	const close = () => {
		if (changeShowingState != null) {
			changeShowingState();
			changeShowingState = null;
		}
	};

	const onMousemove = (event: MouseEvent) => {
		if (shouldIgnoreMouseover) return;
		pointerPosition.value = { x: event.clientX, y: event.clientY };
	};

	const onMouseover = (event: MouseEvent) => {
		if (shouldIgnoreMouseover) return;
		onMousemove(event);
		if (isHovering) return;
		isHovering = true;
		timeoutId = window.setTimeout(open, delay ?? 300);
	};

	const onMouseleave = () => {
		if (!isHovering) return;
		isHovering = false;
		window.clearTimeout(timeoutId);
		if (autoHidingTimer != null) window.clearInterval(autoHidingTimer);
		close();
	};

	const onTouchstart = () => {
		shouldIgnoreMouseover = true;
		pointerPosition.value = null;
		if (isHovering) return;
		isHovering = true;
		timeoutId = window.setTimeout(open, delay ?? 600);
	};

	const onTouchend = () => {
		if (!isHovering) return;
		isHovering = false;
		window.clearTimeout(timeoutId);
		if (autoHidingTimer != null) window.clearInterval(autoHidingTimer);
		close();
	};

	const addListeners = (el: HTMLElement) => {
		el.addEventListener('mouseover', onMouseover, { passive: true });
		el.addEventListener('mousemove', onMousemove, { passive: true });
		el.addEventListener('mouseleave', onMouseleave, { passive: true });
		el.addEventListener('touchstart', onTouchstart, { passive: true });
		el.addEventListener('touchend', onTouchend, { passive: true });
		el.addEventListener('click', close, { passive: true });
	};

	const removeListeners = (el: HTMLElement) => {
		el.removeEventListener('mouseover', onMouseover);
		el.removeEventListener('mousemove', onMousemove);
		el.removeEventListener('mouseleave', onMouseleave);
		el.removeEventListener('touchstart', onTouchstart);
		el.removeEventListener('touchend', onTouchend);
		el.removeEventListener('click', close);
	};

	let boundEl: HTMLElement | null = null;

	// 动态组件换成新元素时，关闭旧预览并把事件移到新元素。
	watch(() => elRef.value == null ? null : elRef.value instanceof Element ? elRef.value : elRef.value.$el, (el) => {
		if (el === boundEl) return;
		if (boundEl != null) {
			removeListeners(boundEl);
			onMouseleave();
		}
		boundEl = el;
		if (boundEl != null) addListeners(boundEl);
	}, {
		immediate: true,
		flush: 'post',
	});

	onBeforeUnmount(() => {
		close();
		if (boundEl != null) {
			removeListeners(boundEl);
			boundEl = null;
		}
	});
}

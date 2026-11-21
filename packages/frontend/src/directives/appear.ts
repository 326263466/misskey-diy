/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { throttle } from 'throttle-debounce';
import { getBodyScrollHeight, getScrollContainer } from '@@/js/scroll.js';
import type { Directive } from 'vue';
import type { Awaitable } from '@/types/misc.js';

const cleanups = new WeakMap<HTMLElement, () => void>();

export const appearDirective = {
	mounted(src, binding) {
		const fn = binding.value;
		if (fn == null) return;

		if (binding.modifiers.scroll) {
			const container = getScrollContainer(src);
			const scrollTarget = container ?? window;
			const getPosition = () => container?.scrollTop ?? window.scrollY;
			let previousPosition = getPosition();
			const isVisible = () => {
				const rect = src.getBoundingClientRect();
				const containerTop = container ? container.getBoundingClientRect().top + container.clientTop : 0;
				const top = Math.max(0, containerTop);
				const bottom = Math.min(window.innerHeight, containerTop + (container?.clientHeight ?? window.innerHeight));
				return src.isConnected && rect.bottom > top && rect.top < bottom;
			};
			const check = throttle(500, () => {
				if (isVisible()) fn();
			});
			const onScroll = () => {
				const position = getPosition();
				const advanced = binding.modifiers.up ? position < previousPosition : position > previousPosition;
				previousPosition = position;
				const height = container?.clientHeight ?? window.innerHeight;
				const scrollHeight = container?.scrollHeight ?? getBodyScrollHeight();
				// 分页只响应向列表边界的实际滚动，挂载、重排和短列表不自行续页。
				if (advanced && scrollHeight > height + 1 && isVisible()) check();
			};
			scrollTarget.addEventListener('scroll', onScroll, { passive: true });
			cleanups.set(src, () => {
				check.cancel();
				scrollTarget.removeEventListener('scroll', onScroll);
			});
			return;
		}

		const check = throttle<IntersectionObserverCallback>(500, (entries) => {
			if (entries.at(-1)?.isIntersecting) {
				fn();
			}
		});

		const observer = new IntersectionObserver(check);
		observer.observe(src);

		cleanups.set(src, () => {
			check.cancel();
			observer.disconnect();
		});
	},

	beforeUnmount(src) {
		cleanups.get(src)?.();
		cleanups.delete(src);
	},
} as Directive<HTMLElement, (() => Awaitable<void>) | null | undefined>;

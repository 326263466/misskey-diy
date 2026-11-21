<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<div ref="rootEl" :class="{ [$style.animated]: prefer.s.animation }">
	<div v-if="isPulling" :class="$style.frame" :style="`--frame-min-height: ${Math.round(pullDistance / (PULL_BRAKE_BASE + (pullDistance / PULL_BRAKE_FACTOR)))}px;`">
		<div :class="$style.frameContent">
			<span :class="$style.indicator">
				<MkLoading v-if="isRefreshing" em/>
				<i v-else class="ti ti-arrow-bar-to-down" :class="[$style.icon, { [$style.refresh]: isPulledEnough }]"></i>
			</span>
			<div :class="$style.text">
				<template v-if="isPulledEnough">{{ i18n.ts.releaseToRefresh }}</template>
				<template v-else-if="isRefreshing">{{ i18n.ts.refreshing }}</template>
				<template v-else>{{ i18n.ts.pullDownToRefresh }}</template>
			</div>
		</div>
	</div>

	<slot></slot>
</div>
</template>

<script lang="ts" setup>
import { onBeforeUnmount, onMounted, ref, useTemplateRef } from 'vue';
import { getScrollContainer } from '@@/js/scroll.js';
import { i18n } from '@/i18n.js';
import { isHorizontalSwipeSwiping } from '@/utility/touch.js';
import { haptic } from '@/utility/haptic.js';
import { isAccountSessionErrorHandled } from '@/utility/account-session-error.js';
import { prefer } from '@/preferences.js';
import * as os from '@/os.js';

const SCROLL_STOP = 10;
const FIRE_THRESHOLD = 200;
const RELEASE_TRANSITION_DURATION = 200;
const PULL_BRAKE_BASE = 1.5;
const PULL_BRAKE_FACTOR = 170;

const isPulling = ref(false);
const isPulledEnough = ref(false);
const isRefreshing = ref(false);
const pullDistance = ref(0);

let startScreenY: number | null = null;
let disposed = false;
let cancelAnimation: (() => void) | null = null;
let finishFeedback: (() => void) | null = null;
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

const rootEl = useTemplateRef('rootEl');
let scrollEl: HTMLElement | null = null;

const props = withDefaults(defineProps<{
	refresher: () => Promise<void>;
}>(), {
	refresher: () => Promise.resolve(),
});

const emit = defineEmits<{
	(ev: 'refresh'): void;
}>();

// When at the top of the page, disable vertical overscroll so passive touch listeners can take over.
function lockDownScroll() {
	if (scrollEl == null) return;
	scrollEl.style.touchAction = 'pan-x pan-down pinch-zoom';
	scrollEl.style.overscrollBehavior = 'auto none';
}

function unlockDownScroll() {
	if (scrollEl == null) return;
	scrollEl.style.touchAction = 'auto';
	scrollEl.style.overscrollBehavior = 'auto contain';
}

function startPull(screenY: number): boolean {
	// 回弹结束前也保持锁定，避免旧收尾覆盖下一次手势。
	if (disposed || isPulling.value) return false;
	if ((scrollEl?.scrollTop ?? window.scrollY) !== 0) {
		unlockDownScroll();
		return false;
	}

	lockDownScroll();
	isPulling.value = true;
	startScreenY = screenY;
	pullDistance.value = 0;
	isPulledEnough.value = false;
	return true;
}

function moveStartByMouse(event: MouseEvent) {
	if (event.button !== 1 || event.defaultPrevented || !startPull(event.screenY)) return;
	event.preventDefault();
	window.addEventListener('mousemove', moving, { passive: true });
	window.addEventListener('mouseup', onPullEnd, { passive: true });
	window.addEventListener('blur', onPullCancel);
}

function moveStartByTouch(event: TouchEvent) {
	if (event.touches.length !== 1) {
		onPullCancel();
		return;
	}
	if (!startPull(event.touches[0].screenY)) return;
	window.addEventListener('touchstart', onAdditionalTouchStart, { capture: true, passive: true });
	window.addEventListener('touchmove', moving, { passive: true });
	window.addEventListener('touchend', onPullEnd, { passive: true });
	window.addEventListener('touchcancel', onPullEnd, { passive: true });
	window.addEventListener('blur', onPullCancel);
}

function onAdditionalTouchStart(event: TouchEvent) {
	if (event.touches.length > 1) onPullCancel();
}

function stopTracking() {
	window.removeEventListener('mousemove', moving);
	window.removeEventListener('mouseup', onPullEnd);
	window.removeEventListener('touchstart', onAdditionalTouchStart, true);
	window.removeEventListener('touchmove', moving);
	window.removeEventListener('touchend', onPullEnd);
	window.removeEventListener('touchcancel', onPullEnd);
	window.removeEventListener('blur', onPullCancel);
}

function moveBySystem(to: number): Promise<void> {
	cancelAnimation?.();
	if (disposed) return Promise.resolve();
	const from = pullDistance.value;
	if (from - to < 1 || !prefer.s.animation || reducedMotion.matches) {
		pullDistance.value = to;
		return Promise.resolve();
	}

	return new Promise(resolve => {
		const startTime = performance.now();
		let frame: number;
		const finish = () => {
			window.cancelAnimationFrame(frame);
			cancelAnimation = null;
			resolve();
		};
		const update = (now: number) => {
			if (disposed) {
				finish();
				return;
			}
			const progress = !prefer.s.animation || reducedMotion.matches ? 1 : Math.min((now - startTime) / RELEASE_TRANSITION_DURATION, 1);
			pullDistance.value = to + (from - to) * (1 - progress) ** 3;
			if (progress < 1) frame = window.requestAnimationFrame(update);
			else finish();
		};
		cancelAnimation = finish;
		frame = window.requestAnimationFrame(update);
	});
}

function onPullEnd(event: MouseEvent | TouchEvent) {
	if ('button' in event && event.button !== 1) return;
	const canceled = event.type === 'touchcancel' || ('touches' in event && event.touches.length > 0);
	void onPullRelease(!canceled && isPulledEnough.value);
}

function onPullCancel() {
	void onPullRelease(false);
}

async function onPullRelease(refresh: boolean) {
	if (disposed || startScreenY === null) return;
	stopTracking();
	startScreenY = null;
	isPulledEnough.value = false;
	isRefreshing.value = refresh;
	const feedback = refresh ? new Promise<void>(resolve => {
		const timer = window.setTimeout(() => {
			finishFeedback = null;
			resolve();
		}, 400);
		finishFeedback = () => { window.clearTimeout(timer); resolve(); };
	}) : Promise.resolve();
	try {
		if (refresh) {
			void moveBySystem(FIRE_THRESHOLD);
			emit('refresh');
			if (disposed) return;
			await props.refresher();
		}
	} catch (error) {
		if (!disposed && !isAccountSessionErrorHandled(error)) os.toast(i18n.ts.somethingHappened, 'error');
	} finally {
		await feedback;
		if (!disposed) {
			await moveBySystem(0);
			if (!disposed) {
				isPulling.value = false;
				isRefreshing.value = false;
			}
		}
	}
}

function toggleScrollLockOnTouchEnd() {
	if (disposed) return;
	const scrollPos = scrollEl?.scrollTop ?? window.scrollY;
	if (scrollPos === 0) {
		lockDownScroll();
	} else {
		unlockDownScroll();
	}
}

function moving(event: MouseEvent | TouchEvent) {
	if (disposed || startScreenY === null) return;
	if ((scrollEl?.scrollTop ?? window.scrollY) > SCROLL_STOP + pullDistance.value || isHorizontalSwipeSwiping.value || ('touches' in event && event.touches.length !== 1)) {
		pullDistance.value = 0;
		void onPullRelease(false);
		return;
	}

	const screenY = 'touches' in event ? event.touches[0].screenY : event.screenY;
	pullDistance.value = Math.max(screenY - startScreenY, 0);
	const pulledEnough = pullDistance.value >= FIRE_THRESHOLD;
	if (pulledEnough && !isPulledEnough.value) haptic();
	isPulledEnough.value = pulledEnough;
}

onMounted(() => {
	if (rootEl.value == null) return;
	scrollEl = getScrollContainer(rootEl.value);
	lockDownScroll();
	rootEl.value.addEventListener('mousedown', moveStartByMouse, { passive: false }); // preventDefaultするため
	rootEl.value.addEventListener('touchstart', moveStartByTouch, { passive: true });
	rootEl.value.addEventListener('touchend', toggleScrollLockOnTouchEnd, { passive: true });
});

onBeforeUnmount(() => {
	disposed = true;
	finishFeedback?.();
	stopTracking();
	cancelAnimation?.();
	unlockDownScroll();
	if (rootEl.value) rootEl.value.removeEventListener('mousedown', moveStartByMouse);
	if (rootEl.value) rootEl.value.removeEventListener('touchstart', moveStartByTouch);
	if (rootEl.value) rootEl.value.removeEventListener('touchend', toggleScrollLockOnTouchEnd);
});
</script>

<style lang="scss" module>
.frame {
	position: relative;
	overflow: clip;

	width: 100%;
	min-height: var(--frame-min-height, 0px);

	mask-image: linear-gradient(90deg, #000 0%, #000 80%, transparent);
	-webkit-mask-image: -webkit-linear-gradient(90deg, #000 0%, #000 80%, transparent);

	pointer-events: none;
}

.frameContent {
	position: absolute;
	bottom: 0;
	width: 100%;
	margin: 5px 0;
	display: flex;
	flex-direction: column;
	align-items: center;

	> .text {
		margin: 5px 0;
		font-size: 90%;
	}
}

.indicator {
	display: grid;
	place-items: center;
	width: 1em;
	height: 1em;
	margin: 6px 0;
}

.icon.refresh { transform: rotate(180deg); }

.animated .icon {
	@media (prefers-reduced-motion: no-preference) {
		transition: transform .15s ease;
	}
}
</style>

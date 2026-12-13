<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<Transition
	:enterActiveClass="prefer.s.animation ? $style.transition_root_enterActive : ''"
	:leaveActiveClass="prefer.s.animation ? $style.transition_root_leaveActive : ''"
	:enterFromClass="prefer.s.animation ? $style.transition_root_enterFrom : ''"
	:leaveToClass="prefer.s.animation ? $style.transition_root_leaveTo : ''"
	:duration="{ enter: prefer.s.animation ? openAnimDuration : 0, leave: prefer.s.animation ? closeAnimDuration : 0 }"
	appear
	@afterLeave="onAfterLeave"
>
	<div v-show="showing" ref="rootEl" v-hotkey.global="keymap" :class="$style.root" :style="{ zIndex }" tabindex="-1">
		<div :class="[$style.bg]" class="_modalBg"></div>
		<div ref="mainEl" :class="$style.main">
			<div
				ref="itemsEl"
				:class="[$style.items, { [$style.itemsTransition]: enableSlideTransition }]"
				:style="{ translate: `${contentsOffset}px 0` }"
				@transitionend.self="onSlideTransitionFinished"
				@transitioncancel.self="onSlideTransitionFinished"
			>
				<div v-for="(content, i) in contents" :key="content.url" ref="itemEl" :class="$style.item">
					<XItem
						:ref="(comp) => { items.set(i, comp as InstanceType<typeof XItem>); }"
						v-model:pixelatedZoom="pixelatedZoom"
						:content="content"
						:user="user"
						:initiallyRevealed="props.initiallyRevealedContentIds?.includes(content.id) ?? false"
						:activated="activatedIndexes.has(i)"
						@close="onItemClose"
						@horizontalSwipe="onHorizontalSwipe"
						@prev="onPrev"
						@next="onNext"
						@cancelHorizontalSwipe="onCancelHorizontalSwipe"
					/>
				</div>
			</div>

			<button v-if="!isTouchUsing && contents.length > 1" ref="prevButton" type="button" class="_button" :class="[$style.prevButton, { [$style.pressed]: pressedDirection === 'prev', [$style.feedback]: feedbackDirection === 'prev' }]" :disabled="currentIndex === 0" :aria-label="i18n.ts.scrollLeft" @click="onPrev">
				<div :class="$style.buttonIcon">
					<i class="ti ti-arrow-left" aria-hidden="true"></i>
				</div>
			</button>
			<button v-if="!isTouchUsing && contents.length > 1" ref="nextButton" type="button" class="_button" :class="[$style.nextButton, { [$style.pressed]: pressedDirection === 'next', [$style.feedback]: feedbackDirection === 'next' }]" :disabled="currentIndex === contents.length - 1" :aria-label="i18n.ts.scrollRight" @click="onNext">
				<div :class="$style.buttonIcon">
					<i class="ti ti-arrow-right" aria-hidden="true"></i>
				</div>
			</button>
		</div>
	</div>
</Transition>
</template>

<script lang="ts" setup>
import { ref, watch, nextTick, onBeforeUnmount, onMounted, useTemplateRef } from 'vue';
import * as Misskey from 'misskey-js';
import XItem from './MkLightbox.item.vue';
import type { Content } from './MkLightbox.item.vue';
import type { Keymap } from '@/utility/hotkey.js';
import * as os from '@/os.js';
import { prefer } from '@/preferences.js';
import { isTouchUsing } from '@/utility/touch.js';
import { focusTrap } from '@/utility/focus-trap.js';
import { usePopupDismissal } from '@/composables/use-popup-dismissal.js';
import { i18n } from '@/i18n.js';

const props = withDefaults(defineProps<{
	defaultIndex?: number;
	contents: Content[];
	initiallyRevealedContentIds?: string[];
	user?: Misskey.entities.User | null; // DriveFileのuserはnullになることがある。その場合に使用する所有者情報
}>(), {
});

const emit = defineEmits<{
	(ev: 'closed'): void;
}>();

const rootEl = useTemplateRef('rootEl');
const prevButton = useTemplateRef('prevButton');
const nextButton = useTemplateRef('nextButton');
const pressedDirection = ref<'prev' | 'next' | null>(null);
const feedbackDirection = ref<'prev' | 'next' | null>(null);
const pressDuration = 120;
const releaseDuration = 220;
let pressTimer: number | null = null;
let releaseTimer: number | null = null;
const activatedIndexes = ref(new Set<number>());
const items = new Map<number, InstanceType<typeof XItem> | null>();
const currentIndex = ref(props.defaultIndex ?? 0);

const pixelatedZoom = ref(false);

watch(currentIndex, (newIndex, oldIndex) => {
	activatedIndexes.value.add(newIndex);

	nextTick(() => {
		if (oldIndex != null && items.has(oldIndex)) {
			items.get(oldIndex)?.onDeactive();
		}
		if (items.has(newIndex)) {
			items.get(newIndex)?.onActive();
		}
	});
}, { immediate: true });

watch(currentIndex, (newIndex) => {
	for (let i = 0; i < props.contents.length; i++) {
		const content = props.contents[i];
		if (content.sourceElement != null) {
			content.sourceElement.style.visibility = i === newIndex ? 'hidden' : '';
		}
	}
}, { immediate: false });

const openAnimDuration = 200;
const closeAnimDuration = 200;
const slideAnimDuration = 300;
const zIndex = os.claimZIndex('high');
const showing = ref(true);
const screenWidth = ref(window.innerWidth);
const contentsOffset = ref(currentIndex.value * -window.innerWidth);
const enableSlideTransition = ref(false);
let currentScrollLeft = contentsOffset.value;

function onResize() {
	screenWidth.value = window.innerWidth;
	scrollToCurrentIndex(prefer.s.animation);
}

window.addEventListener('resize', onResize, { passive: true });

function onHorizontalSwipe(offset: number) {
	if (currentIndex.value === 0 && offset > 0) { // これ以上戻れない
		contentsOffset.value = currentScrollLeft + (offset / 3);
	} else if (currentIndex.value === props.contents.length - 1 && offset < 0) { // これ以上進めない
		contentsOffset.value = currentScrollLeft + (offset / 3);
	} else {
		contentsOffset.value = currentScrollLeft + offset;
	}
}

function scrollToCurrentIndex(withAnimation = true) {
	const targetOffset = currentIndex.value * -screenWidth.value;
	currentScrollLeft = targetOffset;

	if (!withAnimation || contentsOffset.value === targetOffset) {
		enableSlideTransition.value = false;
		contentsOffset.value = targetOffset;
		return;
	}

	enableSlideTransition.value = true;
	contentsOffset.value = targetOffset;
}

/** ギャラリーそのものを閉じるための内部処理（閉じる処理を書く場合は `close` か、item内では `closeThis` を使う） */
function closeGallery() {
	clearNavigationPress();
	showing.value = false;
}

function close() {
	const item = items.get(currentIndex.value);
	if (item != null) {
		item.closeThis();
	} else {
		closeGallery();
	}
}

usePopupDismissal({
	element: () => rootEl.value,
	isShowing: () => showing.value,
	onEscape: close,
});

function onSlideTransitionFinished(ev: TransitionEvent) {
	if (ev.propertyName !== 'translate') return;
	enableSlideTransition.value = false;
}

function onCancelHorizontalSwipe() {
	scrollToCurrentIndex();
}

function clearNavigationPress() {
	if (pressTimer !== null) window.clearTimeout(pressTimer);
	if (releaseTimer !== null) window.clearTimeout(releaseTimer);
	pressTimer = null;
	releaseTimer = null;
	pressedDirection.value = null;
	feedbackDirection.value = null;
}

function showNavigationPress(direction: 'prev' | 'next') {
	clearNavigationPress();
	pressedDirection.value = direction;
	feedbackDirection.value = direction;
	pressTimer = window.setTimeout(() => {
		pressTimer = null;
		pressedDirection.value = null;
		// 首尾按钮在回弹完成后再隐藏，保留最后一次切换的反馈。
		releaseTimer = window.setTimeout(() => {
			releaseTimer = null;
			feedbackDirection.value = null;
		}, releaseDuration + 50);
	}, pressDuration);
}

function navigate(direction: 'prev' | 'next') {
	if (!showing.value || !rootEl.value?.isConnected || rootEl.value.closest('[inert]')) return;
	const targetIndex = currentIndex.value + (direction === 'prev' ? -1 : 1);
	if (targetIndex >= 0 && targetIndex < props.contents.length) {
		if (!isTouchUsing) showNavigationPress(direction);
		// 到边界后按钮会禁用并隐藏，将焦点留在灯箱内。
		if ((targetIndex === 0 && window.document.activeElement === prevButton.value)
			|| (targetIndex === props.contents.length - 1 && window.document.activeElement === nextButton.value)) {
			rootEl.value.focus({ preventScroll: true });
		}
		currentIndex.value = targetIndex;
	}
	scrollToCurrentIndex();
}

function onNext() {
	navigate('next');
}

function onPrev() {
	navigate('prev');
}

function onItemClose() {
	closeGallery();
}

function onAfterLeave() {
	restoreSourceElements();
	emit('closed');
}

function restoreSourceElements() {
	for (const content of props.contents) {
		if (content.sourceElement != null) {
			content.sourceElement.style.visibility = '';
		}
	}
}

let releaseFocusTrap: (() => void) | null = null;

onMounted(() => {
	watch([showing], ([showing]) => {
		if (showing === true) {
			if (rootEl.value != null) {
				const { release } = focusTrap(rootEl.value, { zIndex });

				releaseFocusTrap = release;
				rootEl.value.focus();
			}
		} else {
			releaseFocusTrap?.();
			releaseFocusTrap = null;
		}
	}, { immediate: true });
});

const keymap = {
	'arrowleft': {
		allowRepeat: true,
		callback: (event) => { if (!event.isComposing && event.keyCode !== 229) onPrev(); },
	},
	'arrowright': {
		allowRepeat: true,
		callback: (event) => { if (!event.isComposing && event.keyCode !== 229) onNext(); },
	},
} as const satisfies Keymap;

onBeforeUnmount(() => {
	clearNavigationPress();
	releaseFocusTrap?.();
	releaseFocusTrap = null;
	restoreSourceElements();
	items.clear();
	window.removeEventListener('resize', onResize);
});

defineExpose({
	close,
});
</script>

<style lang="scss" module>
.transition_root_enterActive,
.transition_root_leaveActive {
	> .bg {
		transition: opacity v-bind("closeAnimDuration + 'ms'"); // 子Itemコンポーネントがフェードイン/アウトするdurationと合わせる
	}
}
.transition_root_enterFrom,
.transition_root_leaveTo {
	pointer-events: none;
	> .bg {
		opacity: 0;
	}
}

.root {
	position: fixed;
	top: 0;
	left: 0;
	width: 100%;
	height: 100%;
}

.bg {
}

.main {
	position: absolute;
	width: 100%;
	height: 100%;
}

.items {
	position: absolute;
	display: flex;
	width: calc(v-bind("screenWidth + 'px'") * v-bind("contents.length"));
	height: 100dvh;
	overflow: clip;
	contain: strict;
}

.itemsTransition {
	pointer-events: none;
	transition: translate v-bind("slideAnimDuration + 'ms'") cubic-bezier(0.45, 0, 0.55, 1);
}

.item {
	width: 100dvw;
	height: 100dvh;
	overflow: clip;
	contain: strict;
	flex-shrink: 0;
}

.prevButton,
.nextButton {
	position: absolute;
	top: 0;
	width: 70px;
	height: 100%;
	display: grid;
	place-items: center;
}
.prevButton {
	--arrowShift: -3px;
	left: 0;
}
.nextButton {
	--arrowShift: 3px;
	right: 0;
}

.prevButton,
.nextButton {
	&:disabled:not(.feedback) { visibility: hidden; }

	&:not(:disabled):active .buttonIcon,
	&.pressed .buttonIcon {
		scale: .95;
		transition-duration: 90ms;
	}
}

// 仅切换箭头在悬停时循环轻移，圆形按钮和命中区域保持固定。
@keyframes arrowHover {
	0%, 100% { translate: 0 0; }
	50% { translate: var(--arrowShift) 0; }
}

@media (hover: hover) and (prefers-reduced-motion: no-preference) {
	:global(html[data-animation='on']) :is(.prevButton, .nextButton):not(:disabled):hover .buttonIcon > i {
		animation: arrowHover 800ms ease-in-out infinite;
	}
}

.buttonIcon {
	width: 45px;
	height: 45px;
	display: grid;
	place-items: center;
	background-color: rgba(0, 0, 0, 0.3);
	border-radius: 100%;
	color: #fff;
	transition: scale v-bind("releaseDuration + 'ms'") cubic-bezier(0.2, 0.8, 0.2, 1);

	:global(html[data-animation='off']) & { transition: none; }
	@media (prefers-reduced-motion: reduce) { transition: none; }
}
</style>

<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<MkModal
	ref="modal"
	v-slot="{ type }"
	:class="$style.modal"
	:waitForPosition="true"
	:zPriority="'middle'"
	:preferType="prefer.s.emojiPickerStyle"
	:hasInteractionWithOtherFocusTrappedEls="true"
	:transparentBg="true"
	:manualShowing="manualShowing"
	:anchorElement="anchorElement"
	:allowSideFlip="false"
	:boundaryElement="boundaryElement"
	:anchor="{ x: 'center', y: 'top' }"
	align="right"
	:nonModal="hover"
	:useHistory="!hover"
	:popupAnimation="popupAnimation"
	@click="close"
	@esc="close"
	@opening="opening"
	@close="onClose"
	@closed="emit('closed')"
>
	<div class="_popup _shadow" :class="[$style.viewport, { [$style.drawer]: type === 'drawer' }]">
	<MkEmojiPicker
		ref="picker"
		class="_acrylic"
		:showPinned="showPinned"
		:pinnedEmojis="pinnedEmojis"
		:asReactionPicker="asReactionPicker"
		:targetNote="targetNote"
		:asDrawer="type === 'drawer'"
		:autoFocus="!hover"
		:compact="compact"
		@chosen="chosen"
		@esc="close"
		@focusin="cancelHoverClose"
		@focusout="scheduleHoverClose"
	/>
	</div>
</MkModal>
</template>

<script lang="ts" setup>
import * as Misskey from 'misskey-js';
import { computed, nextTick, onBeforeUnmount, onMounted, ref, useTemplateRef, watch } from 'vue';
import MkModal from '@/components/MkModal.vue';
import MkEmojiPicker from '@/components/MkEmojiPicker.vue';
import { prefer } from '@/preferences.js';

const props = withDefaults(defineProps<{
	manualShowing?: boolean | null;
	anchorElement?: HTMLElement | null;
	showPinned?: boolean;
	pinnedEmojis?: string[],
	asReactionPicker?: boolean;
	targetNote?: Misskey.entities.Note | null;
	choseAndClose?: boolean;
	hover?: boolean;
	compact?: boolean;
}>(), {
	manualShowing: null,
	showPinned: true,
	pinnedEmojis: undefined,
	asReactionPicker: false,
	choseAndClose: true,
	hover: false,
	compact: false,
});

const emit = defineEmits<{
	(ev: 'done', v: string): void;
	(ev: 'close'): void;
	(ev: 'closed'): void;
}>();

const modal = useTemplateRef('modal');
const picker = useTemplateRef('picker');
const boundaryElement = computed(() => props.anchorElement?.closest<HTMLElement>('[data-popup-boundary], [data-emoji-picker-boundary], ._pageContent') ?? null);
let chosenOnce = false;
let focusTimer: number | undefined;
let hoverCloseTimer: number | undefined;
let pointerInside = props.hover;
let preserveContentsOnOpen = false;
let closedByHover = false;
const closing = ref(false);
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
const prefersReducedMotion = ref(reducedMotion.matches);
const popupAnimation = computed(() => prefer.s.animation && !prefersReducedMotion.value
	? { enter: 220, leave: 140, scale: 0.96 }
	: { enter: 0, leave: 0, scale: 1 });

function onReducedMotionChange(event: MediaQueryListEvent) {
	prefersReducedMotion.value = event.matches;
}

function cancelHoverClose() {
	window.clearTimeout(hoverCloseTimer);
	hoverCloseTimer = undefined;
}

function pickerHasFocus() {
	return (picker.value?.$el as HTMLElement | undefined)?.contains(window.document.activeElement);
}

function scheduleHoverClose() {
	cancelHoverClose();
	if (!props.hover || pointerInside || pickerHasFocus()) return;
	// 留出跨越按钮和面板间隙的时间，避免沿途闪关。
	hoverCloseTimer = window.setTimeout(() => {
		if (props.hover && !pointerInside && !pickerHasFocus()) closeFromHover();
	}, 260);
}

function onPointerMove(event: PointerEvent) {
	if (!props.hover || event.pointerType !== 'mouse') return;
	const panel = picker.value?.$el as HTMLElement | undefined;
	const inside = [props.anchorElement, panel].some(element => {
		if (!element?.isConnected) return false;
		const rect = element.getBoundingClientRect();
		return event.clientX >= rect.left - 8 && event.clientX <= rect.right + 8 && event.clientY >= rect.top - 8 && event.clientY <= rect.bottom + 8;
	});
	pointerInside = inside;
	if (inside) {
		cancelHoverClose();
		resumeHoverClose();
	} else if (hoverCloseTimer == null && !closing.value) {
		scheduleHoverClose();
	}
}

function onWindowBlur() {
	if (props.hover) close();
}

function close() {
	closedByHover = false;
	if (closing.value) return;
	cancelHoverClose();
	closing.value = true;
	modal.value?.close();
}

function closeFromHover() {
	if (closing.value) return;
	cancelHoverClose();
	closedByHover = true;
	closing.value = true;
	modal.value?.close();
}

function resumeHoverClose() {
	if (!closing.value || !closedByHover) return;
	closedByHover = false;
	closing.value = false;
	preserveContentsOnOpen = true;
	modal.value?.open();
}

function onClose() {
	window.clearTimeout(focusTimer);
	cancelHoverClose();
	emit('close');
}

function chosen(emoji: string) {
	if (props.choseAndClose && chosenOnce) return;
	if (props.choseAndClose) chosenOnce = true;
	emit('done', emoji);
	if (props.choseAndClose) {
		close();
	}
}

function opening() {
	closing.value = false;
	chosenOnce = false;
	if (!preserveContentsOnOpen) picker.value?.reset();
	preserveContentsOnOpen = false;
	focus();
}

function focus() {
	if (props.hover) return;
	cancelHoverClose();
	resumeHoverClose();
	if (closing.value) return;
	picker.value?.focus();

	// 何故かちょっと待たないとフォーカスされない
	window.clearTimeout(focusTimer);
	focusTimer = window.setTimeout(() => {
		if (!props.hover && !closing.value) picker.value?.focus();
	}, 10);
}

watch(() => props.hover, hover => {
	cancelHoverClose();
	if (!hover) void nextTick(focus);
});

onMounted(() => {
	window.document.addEventListener('pointermove', onPointerMove, { passive: true });
	window.addEventListener('blur', onWindowBlur);
	reducedMotion.addEventListener('change', onReducedMotionChange);
});

onBeforeUnmount(() => {
	window.clearTimeout(focusTimer);
	cancelHoverClose();
	window.document.removeEventListener('pointermove', onPointerMove);
	window.removeEventListener('blur', onWindowBlur);
	reducedMotion.removeEventListener('change', onReducedMotionChange);
});

defineExpose({ close, focus });
</script>

<style lang="scss" module>
.modal :global(._modalBg) {
	-webkit-backdrop-filter: none;
	backdrop-filter: none;
}

.viewport {
	width: max-content;
	max-width: calc(100dvw - 32px);
	max-height: calc(100dvh - 32px);
	margin-inline: auto;
	overflow: auto;
	overscroll-behavior: contain;
	scrollbar-width: thin;
}

.drawer {
	border-radius: 24px;
	border-bottom-right-radius: 0;
	border-bottom-left-radius: 0;
}
</style>

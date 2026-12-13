<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<MkModal
	ref="modal"
	v-slot="{ type, maxHeight }"
	:class="$style.modal"
	:admin="admin"
	:waitForPosition="true"
	:zPriority="'middle'"
	:preferType="prefer.s.emojiPickerStyle"
	:hasInteractionWithOtherFocusTrappedEls="true"
	:transparentBg="true"
	:manualShowing="manualShowing"
	:anchorElement="anchorElement"
	:allowSideFlip="false"
	keepAnchorVisible
	:boundaryElement="boundaryElement"
	:anchor="{ x: 'center', y: 'top' }"
	align="right"
	:nonModal="hover"
	:useHistory="!hover"
	@click="close"
	@esc="close"
	@opening="opening"
	@close="onClose"
	@closed="emit('closed')"
>
	<MkEmojiPicker
		ref="picker"
		class="_acrylic"
		:showPinned="showPinned"
		:pinnedEmojis="pinnedEmojis"
		:asReactionPicker="asReactionPicker"
		:targetNote="targetNote"
		:asDrawer="type === 'drawer'"
		:maxHeight="type === 'popup' ? maxHeight : undefined"
		:autoFocus="!hover"
		:compact="compact"
		@chosen="chosen"
		@esc="close"
		@focusin="cancelHoverClose"
		@focusout="scheduleHoverClose"
	/>
</MkModal>
</template>

<script lang="ts" setup>
import * as Misskey from 'misskey-js';
import { computed, nextTick, onBeforeUnmount, onMounted, ref, useTemplateRef, watch } from 'vue';
import MkModal from '@/components/MkModal.vue';
import MkEmojiPicker from '@/components/MkEmojiPicker.vue';
import { prefer } from '@/preferences.js';

const props = withDefaults(defineProps<{
	admin?: boolean;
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
	admin: undefined,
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

function cancelHoverClose() {
	window.clearTimeout(hoverCloseTimer);
	hoverCloseTimer = undefined;
}

function pickerHasFocus() {
	return picker.value?.rootEl?.contains(window.document.activeElement);
}

function scheduleHoverClose() {
	cancelHoverClose();
	if (!props.hover || pointerInside || pickerHasFocus()) return;
	// 留出跨越按钮和面板间隙的时间，避免沿途闪关。
	hoverCloseTimer = window.setTimeout(() => {
		if (props.hover && !pointerInside && !pickerHasFocus()) closeFromHover();
	}, 150);
}

function onPointerMove(event: PointerEvent) {
	if (!props.hover || event.pointerType !== 'mouse') return;
	const inside = [props.anchorElement, picker.value?.rootEl].some(element => {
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

watch([() => props.manualShowing, () => props.anchorElement], ([showing, anchor], [wasShowing, previousAnchor]) => {
	if (showing === false) {
		window.clearTimeout(focusTimer);
		closing.value = true;
	} else if (showing && wasShowing && anchor !== previousAnchor) {
		opening();
	}
}, { flush: 'post' });

onMounted(() => {
	watch(() => props.hover, (hover, _, onCleanup) => {
		if (!hover) return;
		window.document.addEventListener('pointermove', onPointerMove, { passive: true });
		window.addEventListener('blur', onWindowBlur);
		onCleanup(() => {
			window.document.removeEventListener('pointermove', onPointerMove);
			window.removeEventListener('blur', onWindowBlur);
		});
	}, { immediate: true });
});

onBeforeUnmount(() => {
	window.clearTimeout(focusTimer);
	cancelHoverClose();
});

defineExpose({ close, focus });
</script>

<style lang="scss" module>
.modal :global(._modalBg) {
	-webkit-backdrop-filter: none;
	backdrop-filter: none;
}
</style>

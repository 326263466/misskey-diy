<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<MkModal
	ref="modal"
	v-slot="{ maxHeight }"
	:anchorElement="anchorElement"
	:returnFocusTo="anchorElement"
	:preferType="anchorElement ? 'popup' : 'dialog'"
	:allowSideFlip="false"
	:waitForPosition="true"
	:transparentBg="true"
	:hasInteractionWithOtherFocusTrappedEls="true"
	zPriority="middle"
	align="left"
	@click="close"
	@esc="close"
	@opened="focus"
	@closed="onClosed"
>
	<MkPickerPanel ref="panel" :label="i18n.ts.addMfmFunction" :dismiss="close" :class="$style.root" :style="{ '--MI-mfmPickerAvailableHeight': maxHeight == null ? undefined : `${maxHeight}px` }" @keydown.esc.stop.prevent="close">
		<div ref="listbox" role="listbox" tabindex="0" :aria-label="i18n.ts.addMfmFunction" :aria-activedescendant="`${listId}-${activeIndex}`" :class="$style.options" @keydown="onKeydown">
			<button v-for="(option, index) in options" :id="`${listId}-${index}`" :key="option.tag" type="button" class="_button" :class="[$style.option, { [$style.active]: activeIndex === index }]" role="option" tabindex="-1" :aria-selected="activeIndex === index" @pointerdown.prevent @pointermove="activeIndex = index" @click="choose(option.tag)">
				<i :class="[option.icon, $style.optionIcon]" aria-hidden="true"></i>
				<span :class="$style.optionLabel">{{ option.label }}</span>
			</button>
		</div>
	</MkPickerPanel>
</MkModal>
</template>

<script lang="ts" setup>
import { nextTick, onMounted, ref, useId, useTemplateRef, watch } from 'vue';
import { MFM_TAGS } from '@@/js/const.js';
import MkModal from '@/components/MkModal.vue';
import MkPickerPanel from '@/components/MkPickerPanel.vue';
import { i18n } from '@/i18n.js';

const props = defineProps<{
	anchorElement?: HTMLElement | null;
	closeRequested?: boolean;
}>();
const emit = defineEmits<{
	(ev: 'choose', tag: string): void;
	(ev: 'closed'): void;
}>();
const modal = useTemplateRef('modal');
const panel = useTemplateRef('panel');
const listbox = useTemplateRef('listbox');
const listId = useId();
const activeIndex = ref(0);
const icons: Record<string, string> = {
	tada: 'ti ti-confetti',
	jelly: 'ti ti-wave-sine',
	twitch: 'ti ti-bolt',
	shake: 'ti ti-arrows-horizontal',
	spin: 'ti ti-rotate-clockwise',
	jump: 'ti ti-arrow-up',
	bounce: 'ti ti-arrows-move-vertical',
	flip: 'ti ti-flip-horizontal',
	x2: 'ti ti-multiplier-2x',
	x3: 'ti ti-zoom-in',
	x4: 'ti ti-zoom-in-area',
	scale: 'ti ti-arrows-maximize',
	position: 'ti ti-arrows-move',
	fg: 'ti ti-palette',
	bg: 'ti ti-paint',
	border: 'ti ti-border-all',
	font: 'ti ti-typography',
	blur: 'ti ti-blur',
	rainbow: 'ti ti-rainbow',
	sparkle: 'ti ti-sparkles',
	rotate: 'ti ti-rotate',
	ruby: 'ti ti-text-caption',
	unixtime: 'ti ti-clock',
};
const options = MFM_TAGS.map(tag => ({
	tag: tag === 'font' ? 'font.serif' : tag,
	label: i18n.ts._mfm._functions[tag as keyof typeof i18n.ts._mfm._functions],
	icon: icons[tag],
}));
let closing = false;
let pendingTag: string | undefined;

function focus(): void {
	window.requestAnimationFrame(() => {
		if (!closing) panel.value?.focus(listbox.value);
	});
}

function close(): void {
	if (closing) return;
	closing = true;
	modal.value?.close();
}

function onClosed(): void {
	if (pendingTag && !props.closeRequested) emit('choose', pendingTag);
	pendingTag = undefined;
	emit('closed');
}

function choose(tag: string): void {
	if (closing || props.closeRequested) return;
	pendingTag = tag;
	close();
}

function onKeydown(event: KeyboardEvent): void {
	if (closing || props.closeRequested || event.isComposing || event.keyCode === 229) return;
	switch (event.key) {
		case 'ArrowDown': activeIndex.value = (activeIndex.value + 1) % options.length; break;
		case 'ArrowUp': activeIndex.value = (activeIndex.value + options.length - 1) % options.length; break;
		case 'Home': activeIndex.value = 0; break;
		case 'End': activeIndex.value = options.length - 1; break;
		case 'Enter':
		case ' ':
			event.preventDefault();
			choose(options[activeIndex.value].tag);
			return;
		default: return;
	}
	event.preventDefault();
	void nextTick(() => listbox.value?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest' }));
}

onMounted(() => {
	watch(() => props.closeRequested, requested => { if (requested) close(); }, { immediate: true });
});
</script>

<style lang="scss" module>
.root {
	width: min(224px, calc(100vw - 24px));
	max-height: min(360px, calc(100dvh - 24px), var(--MI-mfmPickerAvailableHeight, 100dvh));
}

.options {
	display: flex;
	flex-direction: column;
	min-height: 0;
	overflow-y: auto;
	overscroll-behavior: contain;
	scrollbar-gutter: stable;
	&:focus-visible { outline: none; }
	&:focus-visible .active { outline: 2px solid var(--MI_THEME-focus); outline-offset: -2px; }
}
.option {
	display: grid;
	grid-template-columns: 24px minmax(0, 1fr);
	align-items: center;
	gap: 8px;
	flex: none;
	min-height: 36px;
	box-sizing: border-box;
	padding: 6px 10px;
	border-radius: calc(var(--MI-radius) / 2);
	text-align: start;
	&.active {
		background: var(--MI_THEME-accentedBg);
		.optionIcon { color: var(--MI_THEME-accent); }
	}
	&:focus-visible { outline: 2px solid var(--MI_THEME-focus); outline-offset: -2px; }
}
.optionIcon { text-align: center; font-size: 17px; color: var(--MI_THEME-fgTransparentWeak); }
.optionLabel { overflow-wrap: anywhere; font-size: 14px; line-height: 1.4; }

@media (pointer: coarse) {
	.option { min-height: var(--MI-mobileTouchTarget); }
}
</style>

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
	@esc="onEscape"
	@opened="focus"
	@closed="onClosed"
>
	<section ref="root" class="_popup _shadow" :class="$style.root" :style="{ maxHeight: maxHeight ? `min(320px, calc(100dvh - 24px), ${maxHeight}px)` : undefined }" role="dialog" tabindex="-1" :aria-label="helpOpen ? i18n.ts.help : i18n.ts.addMfmFunction">
		<div :class="$style.searchArea">
			<div v-if="!helpOpen" :class="$style.searchBox">
				<i class="ti ti-search" aria-hidden="true"></i>
				<input ref="input" v-model="query" :class="$style.input" :placeholder="i18n.ts.search" :aria-label="i18n.ts.search" role="combobox" aria-autocomplete="list" :aria-expanded="true" :aria-controls="listId" :aria-activedescendant="options[activeIndex] ? `${listId}-${activeIndex}` : undefined" autocomplete="off" autocapitalize="off" spellcheck="false" @keydown="onKeydown" @compositionstart="composing = true" @compositionend="composing = false">
			</div>
			<button ref="helpButton" type="button" class="_button" :class="$style.headerButton" :aria-label="helpOpen ? i18n.ts.goBack : i18n.ts.help" :title="helpOpen ? i18n.ts.goBack : i18n.ts.help" @click="toggleHelp"><i :class="helpOpen ? 'ti ti-arrow-left' : 'ti ti-help-circle'" aria-hidden="true"></i></button>
			<button type="button" class="_button" :class="$style.headerButton" :aria-label="i18n.ts.close" @click="close"><i class="ti ti-x" aria-hidden="true"></i></button>
		</div>
		<div v-if="helpOpen" class="_selectable" :class="$style.help">
			<MkMarkdown :text="helpContent"/>
		</div>
		<template v-else>
			<div ref="results" :class="$style.results">
				<div :id="listId" role="listbox" :aria-label="i18n.ts.addMfmFunction" :class="$style.options">
					<button v-for="(option, index) in options" :id="`${listId}-${index}`" :key="option.tag" type="button" class="_button" :class="[$style.option, { [$style.active]: activeIndex === index }]" role="option" tabindex="-1" :aria-selected="activeIndex === index" :title="option.label" @pointerdown.prevent @pointermove="activeIndex = index" @click="choose(option.tag)">
						<i :class="[option.icon, $style.optionIcon]" aria-hidden="true"></i>
						<span :class="$style.optionLabel">{{ option.label }}</span>
					</button>
				</div>
				<p v-if="!options.length" :class="$style.empty" role="status">{{ i18n.ts.notFound }}</p>
			</div>
		</template>
	</section>
</MkModal>
</template>

<script lang="ts" setup>
import { computed, nextTick, onMounted, ref, useId, useTemplateRef, watch } from 'vue';
import { MFM_TAGS } from '@@/js/const.js';
import MkMarkdown from '@/components/MkMarkdown.vue';
import MkModal from '@/components/MkModal.vue';
import helpContent from '@/content/mfm-guide.md?raw';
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
const root = useTemplateRef('root');
const input = useTemplateRef('input');
const results = useTemplateRef('results');
const helpButton = useTemplateRef('helpButton');
const listId = useId();
const query = ref('');
const composing = ref(false);
const activeIndex = ref(0);
const helpOpen = ref(false);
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
const functions = MFM_TAGS.map(tag => ({
	tag: tag === 'font' ? 'font.serif' : tag,
	label: i18n.ts._mfm._functions[tag as keyof typeof i18n.ts._mfm._functions],
	icon: icons[tag],
}));
const options = computed(() => {
	const terms = query.value.normalize('NFKC').trim().toLocaleLowerCase().split(/\s+/).filter(Boolean);
	return functions.filter(option => {
		const text = `${option.tag} ${option.label}`.normalize('NFKC').toLocaleLowerCase();
		return terms.every(term => text.includes(term));
	});
});
let closing = false;
let pendingTag: string | undefined;

function focus(): void {
	window.requestAnimationFrame(() => {
		if (!closing && !root.value?.contains(window.document.activeElement)) root.value?.focus({ preventScroll: true });
	});
}

function toggleHelp(): void {
	if (closing || props.closeRequested) return;
	composing.value = false;
	helpOpen.value = !helpOpen.value;
	void nextTick(() => {
		if (closing) return;
		if (!helpOpen.value && query.value.trim()) input.value?.focus({ preventScroll: true });
		else helpButton.value?.focus({ preventScroll: true });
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
	if (closing || composing.value || props.closeRequested) return;
	pendingTag = tag;
	close();
}

function onEscape(): void {
	if (!composing.value) close();
}

function onKeydown(event: KeyboardEvent): void {
	if (event.isComposing || composing.value || event.keyCode === 229) return;
	if (event.key === 'Escape') {
		event.preventDefault();
		event.stopPropagation();
		close();
		return;
	}
	if (closing || props.closeRequested) return;
	if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
		event.preventDefault();
		if (!options.value.length) return;
		const direction = event.key === 'ArrowDown' ? 1 : -1;
		activeIndex.value = (activeIndex.value + direction + options.value.length) % options.value.length;
		void nextTick(() => results.value?.querySelector(`[id="${listId}-${activeIndex.value}"]`)?.scrollIntoView({ block: 'nearest' }));
	} else if (event.key === 'Enter') {
		event.preventDefault();
		const tag = options.value[activeIndex.value]?.tag;
		if (tag) choose(tag);
	}
}

watch(options, () => {
	activeIndex.value = 0;
	if (results.value) results.value.scrollTop = 0;
});
onMounted(() => {
	watch(() => props.closeRequested, requested => { if (requested) close(); }, { immediate: true });
});
</script>

<style lang="scss" module>
@use '../styles/search.scss' as search;

.root {
	display: flex;
	flex-direction: column;
	box-sizing: border-box;
	width: min(300px, calc(100vw - 24px));
	max-height: min(320px, calc(100dvh - 24px));
	border: var(--MI-divider);
	border-radius: var(--MI-radius);
	color: var(--MI_THEME-fg);
	overflow: hidden;
	outline: none;
}

.headerButton {
	display: grid;
	place-items: center;
	flex-shrink: 0;
	width: 32px;
	height: 32px;
	color: var(--MI_THEME-fgTransparentWeak);
	&:hover { color: var(--MI_THEME-fg); }
	&:focus-visible { outline: 2px solid var(--MI_THEME-focus); outline-offset: -2px; border-radius: calc(var(--MI-radius) / 2); }
}
.help {
	min-height: 0;
	overflow-y: auto;
	overscroll-behavior: contain;
	padding: 8px 12px;
	:global(.md-editor-preview) {
		padding: 0;
		font-size: 13px;
		h1 { margin: 0 0 8px; font-size: 16px; }
		h2 { margin: 16px 0 8px; font-size: 14px; }
		:global(.md-editor-code) { margin: 10px 0; }
		:global(.md-editor-code pre code) { padding: 8px; font-size: 12px; }
	}
}
.searchArea { display: flex; align-items: center; justify-content: space-between; gap: 4px; flex-shrink: 0; padding: 6px; border-bottom: var(--MI-divider); }
.searchBox {
	--MI-searchHeight: 32px;
	@include search.container;
	flex: 1;
	gap: 6px;
	padding-inline: 8px;
	font-size: 13px;
	> i { @include search.icon; font-size: 14px; }
}
.input { @include search.input; }
.results { min-height: 0; overflow-y: auto; overscroll-behavior: contain; padding: 4px; scrollbar-gutter: stable; }
.options { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 2px; }
.option {
	display: flex;
	align-items: center;
	gap: 6px;
	min-width: 0;
	min-height: 36px;
	box-sizing: border-box;
	padding: 6px 8px;
	border-radius: calc(var(--MI-radius) / 2);
	text-align: start;
	&.active { background: color-mix(in srgb, var(--MI_THEME-fg) 6%, transparent); }
	&:focus-visible { outline: 2px solid var(--MI_THEME-focus); outline-offset: -2px; }
}
.optionIcon { flex-shrink: 0; font-size: 16px; color: var(--MI_THEME-fgTransparentWeak); }
.optionLabel { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 13px; }
.empty { margin: 0; padding: 12px; text-align: center; color: var(--MI_THEME-fgTransparentWeak); font-size: 13px; }

@media (pointer: coarse) {
	.searchBox { --MI-searchHeight: 40px; font-size: 16px; }
	.headerButton { width: var(--MI-mobileTouchTarget); height: var(--MI-mobileTouchTarget); }
	.option { min-height: var(--MI-mobileTouchTarget); }
}
</style>

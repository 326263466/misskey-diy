<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<MkModal ref="modal" v-slot="{ maxHeight }" preferType="popup" :anchorElement="anchorElement" :returnFocusTo="anchorElement" :allowSideFlip="false" align="left" :transparentBg="true" :hasInteractionWithOtherFocusTrappedEls="true" :zPriority="'middle'" @click="close" @esc="close" @opened="focus" @closed="onClosed">
	<section ref="root" class="_popup _shadow" :class="$style.root" :style="{ maxHeight: maxHeight ? `min(320px, 70dvh, ${maxHeight}px)` : undefined, height: closingHeight == null ? undefined : `${closingHeight}px` }" role="dialog" tabindex="-1" :aria-label="i18n.ts._topics.title">
		<header :class="$style.header">
			<div :class="$style.searchBox">
				<i class="ti ti-search" aria-hidden="true"></i>
				<input :id="inputId" ref="input" v-model="query" :class="$style.input" :disabled="disabled" :placeholder="i18n.ts._topics.search" :aria-label="i18n.ts._topics.search" role="combobox" aria-autocomplete="list" :aria-expanded="true" :aria-controls="listId" :aria-activedescendant="activeIndex >= 0 && options[activeIndex] ? `${listId}-${activeIndex}` : undefined" :aria-describedby="invalid ? hintId : undefined" :aria-invalid="invalid" autocomplete="off" autocapitalize="off" spellcheck="false" @keydown="onKeydown" @compositionstart="composing = true" @compositionend="composing = false">
				<MkLoading v-if="loading" inline em :class="$style.loading"/>
			</div>
			<button v-if="selectedTopic" type="button" class="_button" :class="$style.cancel" :disabled="disabled || composing" :aria-label="i18n.tsx._topics.remove({ tag: selectedTopic })" @click.stop="cancelSelection">{{ i18n.ts.cancel }}</button>
			<button type="button" class="_button" :class="$style.close" :aria-label="i18n.ts.close" @click="close"><i class="ti ti-x" aria-hidden="true"></i></button>
		</header>
		<p v-if="invalid" :id="hintId" :class="[$style.hint, $style.invalid]">{{ i18n.ts._topics.invalid }}</p>
		<div ref="resultsEl" :class="$style.results">
			<p v-if="failed" :class="$style.message" role="status">{{ i18n.ts._topics.searchFailed }} <button type="button" class="_textButton" :disabled="disabled" @click="search()">{{ i18n.ts._topics.retry }}</button></p>
			<div :id="listId" role="listbox" :aria-label="i18n.ts._topics.results" :aria-busy="loading">
				<button v-for="(option, index) in options" :id="`${listId}-${index}`" :key="`${option.kind}:${topicKey(option.tag)}`" type="button" class="_button" role="option" tabindex="-1" :aria-label="option.kind === 'create' ? i18n.tsx._topics.create({ tag: option.tag }) : option.tag" :aria-describedby="`${listId}-${index}-details`" :aria-selected="isSelected(option.tag)" :disabled="disabled" :aria-disabled="disabled" :class="[$style.option, { [$style.active]: activeIndex === index, [$style.selected]: isSelected(option.tag), [$style.create]: option.kind === 'create' }]" @pointerdown.prevent @pointermove="activeIndex = index" @click="choose(option.tag)">
					<span v-if="option.rank" :class="$style.rank" aria-hidden="true">{{ option.rank }}</span>
					<span v-else :class="$style.topicIcon" aria-hidden="true"><i :class="option.kind === 'create' ? 'ti ti-plus' : 'ti ti-hash'"></i></span>
					<span :class="$style.optionText">
						<span :class="$style.optionName" :title="option.tag">{{ option.kind === 'create' ? i18n.tsx._topics.create({ tag: option.tag }) : `#${option.tag}` }}</span>
						<span :id="`${listId}-${index}-details`" :class="$style.details" :title="option.details">{{ option.details }}</span>
					</span>
					<span v-if="option.bars.length" :class="$style.trend" :title="i18n.ts._topics.trend" aria-hidden="true"><span v-for="(height, barIndex) in option.bars" :key="barIndex" :class="$style.bar" :style="{ height: `${height}%` }"></span></span>
					<i v-if="isSelected(option.tag)" class="ti ti-check" :class="$style.check" aria-hidden="true"></i>
				</button>
			</div>
			<p v-if="!loading && !failed && !invalid && options.length === 0" :class="$style.message" role="status">{{ i18n.ts._topics.empty }}</p>
		</div>
	</section>
</MkModal>
</template>

<script lang="ts" setup>
import { computed, nextTick, onBeforeUnmount, ref, useId, useTemplateRef, watch } from 'vue';
import type { TopicTrend } from '@/utility/topic-picker.js';
import MkModal from '@/components/MkModal.vue';
import MkLoading from '@/components/global/MkLoading.vue';
import number from '@/filters/number.js';
import { i18n } from '@/i18n.js';
import { TOPIC_RESULT_LIMIT, TOPIC_SEARCH_DELAY, parseTopic, readTopicTrends, searchTopics, topicKey, uniqueTopics } from '@/utility/topic-picker.js';

const props = withDefaults(defineProps<{
	anchorElement?: HTMLElement;
	selected?: string[];
	disabled?: boolean;
}>(), { selected: () => [] });
const emit = defineEmits<{ (ev: 'choose', tag: string): void; (ev: 'remove', tag: string): void; (ev: 'closed'): void }>();
type OptionKind = 'trending' | 'results' | 'create';
type TopicOption = { tag: string; kind: OptionKind; rank?: number; details: string; bars: number[] };
const modal = useTemplateRef('modal');
const root = useTemplateRef('root');
const input = useTemplateRef('input');
const resultsEl = useTemplateRef('resultsEl');
const inputId = useId();
const listId = useId();
const hintId = useId();
const query = ref('');
const composing = ref(false);
const results = ref<string[]>([]);
const trends = ref<TopicTrend[]>([]);
const loading = ref(false);
const failed = ref(false);
const activeIndex = ref(-1);
const candidate = computed(() => parseTopic(query.value));
const invalid = computed(() => query.value.trim() !== '' && candidate.value == null);
const selectedTopic = computed(() => uniqueTopics(props.selected)[0]);
const trendByTag = computed(() => new Map(trends.value.map(topic => [topicKey(topic.tag), topic])));
const options = computed<TopicOption[]>(() => {
	if (invalid.value || composing.value) return [];
	const tags = uniqueTopics(results.value).slice(0, TOPIC_RESULT_LIMIT);
	if (query.value.trim()) {
		const matches = tags.map(tag => makeOption(tag, 'results'));
		const tag = candidate.value;
		return tag && !isSelected(tag) && !tags.some(result => topicKey(result) === topicKey(tag)) ? [...matches, makeOption(tag, 'create')] : matches;
	}
	return tags.map((tag, index) => makeOption(tag, 'trending', index + 1));
});
let timeout: number | undefined;
let generation = 0;
let closed = false;
const closingHeight = ref<number | null>(null);
let pendingSelection: { type: 'choose' | 'remove'; tag: string } | undefined;

function isSelected(tag: string): boolean { return props.selected.some(selected => topicKey(selected) === topicKey(tag)); }

function makeOption(tag: string, kind: OptionKind, rank?: number): TopicOption {
	const trend = kind === 'create' ? undefined : trendByTag.value.get(topicKey(tag));
	const details: string[] = [];
	if (trend) {
		if (Number.isFinite(trend.totalUsersCount) && trend.totalUsersCount >= 0) details.push(i18n.tsx._topics.participants({ n: number(trend.totalUsersCount) }));
		if (Number.isFinite(trend.usersCount) && trend.usersCount >= 0) details.push(i18n.tsx._topics.recentPeak({ n: number(trend.usersCount) }));
	}
	const chart = trend?.chart.slice(0, 20) ?? [];
	const peak = chart.length && chart.every(value => Number.isFinite(value) && value >= 0) ? Math.max(...chart) : 0;
	// 接口按由近到远返回，反转后让最新统计在右侧；不标注固定时间跨度。
	const bars = peak > 0 ? [...chart].reverse().map(value => value / peak * 100) : [];
	return { tag, kind, rank, bars, details: details.join(' · ') || (kind === 'create' ? i18n.ts._topics.createHint : i18n.ts._topics[kind]) };
}

function focus(): void {
	window.requestAnimationFrame(() => {
		if (!closed && !root.value?.contains(window.document.activeElement)) root.value?.focus({ preventScroll: true });
	});
}

function close(): void {
	if (closed) return;
	closingHeight.value = root.value?.offsetHeight ?? null;
	closed = true;
	generation++;
	window.clearTimeout(timeout);
	modal.value?.close();
}

function onClosed(): void {
	// Keep the anchor and selected option stable throughout the leave animation.
	if (!props.disabled && pendingSelection) {
		if (pendingSelection.type === 'choose') emit('choose', pendingSelection.tag);
		else emit('remove', pendingSelection.tag);
	}
	pendingSelection = undefined;
	emit('closed');
}

async function search(): Promise<void> {
	window.clearTimeout(timeout);
	const request = ++generation;
	if (closed || props.disabled || composing.value || invalid.value) { loading.value = false; return; }
	loading.value = true;
	failed.value = false;
	try {
		const searchQuery = query.value.trim() ? candidate.value! : '';
		const [tags, metadata] = await Promise.all([searchTopics(searchQuery), searchQuery ? Promise.resolve(trends.value) : readTopicTrends()]);
		if (closed || generation !== request) return;
		results.value = tags;
		trends.value = metadata;
		activeIndex.value = -1;
	} catch {
		if (closed || generation !== request) return;
		failed.value = true;
	} finally {
		if (!closed && generation === request) loading.value = false;
	}
}

watch([() => query.value.trim(), composing], () => {
	if (closed) return;
	generation++;
	window.clearTimeout(timeout);
	results.value = [];
	activeIndex.value = -1;
	failed.value = false;
	loading.value = false;
	if (composing.value || invalid.value || props.disabled || closed) return;
	if (!query.value.trim()) { void search(); return; }
	loading.value = true;
	timeout = window.setTimeout(() => { void search(); }, TOPIC_SEARCH_DELAY);
}, { immediate: true });

function choose(value: string): void {
	if (props.disabled || closed || composing.value) return;
	const tag = parseTopic(value);
	if (tag == null) return;
	if (!isSelected(tag)) pendingSelection = { type: 'choose', tag };
	close();
}

function cancelSelection(): void {
	if (props.disabled || closed || composing.value) return;
	const tag = selectedTopic.value;
	if (!tag || !isSelected(tag)) return;
	pendingSelection = { type: 'remove', tag };
	close();
}

function onKeydown(event: KeyboardEvent): void {
	if (event.isComposing || composing.value || event.keyCode === 229) return;
	if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); close(); return; }
	if (props.disabled || closed) return;
	if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
		event.preventDefault();
		const direction = event.key === 'ArrowDown' ? 1 : -1;
		const length = options.value.length;
		if (!length) return;
		activeIndex.value = activeIndex.value < 0 ? direction > 0 ? 0 : length - 1 : (activeIndex.value + direction + length) % length;
		void nextTick(() => resultsEl.value?.querySelector(`[id="${listId}-${activeIndex.value}"]`)?.scrollIntoView({ block: 'nearest' }));
	} else if (event.key === 'Enter') {
		event.preventDefault();
		const tag = options.value[activeIndex.value]?.tag ?? candidate.value;
		if (tag) choose(tag);
	}
}

watch(() => props.disabled, disabled => { if (disabled) close(); });
onBeforeUnmount(() => { closed = true; generation++; window.clearTimeout(timeout); });
</script>

<style lang="scss" module>
@use '../styles/search.scss' as search;

.root {
	--MI-topicPicker-muted: var(--MI_THEME-fgTransparentWeak);
	--MI-topicPicker-hover: color-mix(in srgb, var(--MI_THEME-fg) 8%, var(--MI_THEME-popup));
	--MI-topicPicker-selected: color-mix(in srgb, var(--MI_THEME-fg) 8%, var(--MI_THEME-popup));

	display: flex;
	flex-direction: column;
	box-sizing: border-box;
	width: min(300px, calc(100vw - 32px));
	max-height: min(320px, 70dvh);
	color: var(--MI_THEME-fg);
	border: var(--MI-divider);
	overflow: hidden;
	outline: none;
}
.header {
	display: flex;
	align-items: center;
	gap: 4px;
	flex-shrink: 0;
	box-sizing: border-box;
	padding: 6px;
	border-bottom: var(--MI-divider);
}
.close { display: grid; place-items: center; flex-shrink: 0; width: 28px; height: 28px; border-radius: calc(var(--MI-radius) / 2); color: var(--MI-topicPicker-muted); }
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
.hint { margin: 4px 10px; color: var(--MI-topicPicker-muted); font-size: 11px; line-height: 1.4; }
.invalid { color: var(--MI_THEME-error); }
.results { flex: 0 1 auto; box-sizing: border-box; min-height: 0; overflow-y: auto; overscroll-behavior: contain; }
.results > [role="listbox"] { display: flex; flex-direction: column; gap: 1px; }
.cancel { display: grid; place-items: center; flex-shrink: 0; min-height: 28px; padding: 4px 8px; border-radius: calc(var(--MI-radius) / 2); color: var(--MI-topicPicker-muted); font-size: 12px; line-height: 1.4; }
.message { margin: 12px 8px; color: var(--MI-topicPicker-muted); font-size: 12px; line-height: 1.4; }
.option { display: flex; align-items: center; flex-shrink: 0; gap: 8px; box-sizing: border-box; width: 100%; min-height: 44px; padding: 4px 10px; font-size: 13px; line-height: 1.4; text-align: start; }
.close:enabled:hover, .cancel:enabled:hover, .option:enabled:hover, .option.active:enabled { background: var(--MI-topicPicker-hover); }
.close:focus-visible, .option:focus-visible, .cancel:focus-visible { outline: 2px solid var(--MI_THEME-focus); outline-offset: -2px; }
.option.selected { background: var(--MI-topicPicker-selected); }
.topicIcon { display: grid; place-items: center; flex-shrink: 0; width: 16px; height: 16px; color: var(--MI-topicPicker-muted); font-size: 14px; }
.selected .topicIcon, .create .topicIcon { color: inherit; }
.rank { flex-shrink: 0; width: 16px; color: var(--MI-topicPicker-muted); font-size: 12px; font-variant-numeric: tabular-nums; text-align: center; }
.optionText { display: flex; flex: 1; flex-direction: column; gap: 2px; min-width: 0; }
.optionName, .details { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.details { color: var(--MI-topicPicker-muted); font-size: 11px; line-height: 1.4; }
.trend { display: flex; align-items: flex-end; flex-shrink: 0; gap: 1px; width: 36px; height: 16px; color: var(--MI-topicPicker-muted); }
.bar { flex: 1; min-width: 0; background: currentColor; border-radius: 1px 1px 0 0; opacity: .65; }
.check { display: grid; place-items: center; flex-shrink: 0; width: 16px; height: 16px; font-size: 14px; }
.create { color: var(--MI_THEME-fg); }
.loading { flex: none; font-size: .75em; }

@media (pointer: coarse) {
	.header { padding: 4px 6px; }
	.close { width: var(--MI-mobileTouchTarget); height: var(--MI-mobileTouchTarget); }
	.cancel { min-height: var(--MI-mobileTouchTarget); font-size: 14px; }
	.searchBox { --MI-searchHeight: 40px; font-size: 16px; }
	.option { min-height: 48px; padding: 6px 10px; font-size: 14px; }
	.details { font-size: 12px; }
}
</style>

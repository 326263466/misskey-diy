<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<div :class="$style.field">
	<button :id="id" ref="trigger" type="button" class="_button" :class="$style.trigger" :disabled="disabled" aria-haspopup="dialog" :aria-expanded="opened" :aria-describedby="hintId" @click="open">
		<span :title="selectedNames || undefined">{{ selectedNames || i18n.ts._article.selectTags }}</span>
		<i class="ti ti-chevron-down" aria-hidden="true"></i>
	</button>
	<span :id="hintId" :class="$style.hint">{{ i18n.ts._article.tagsLimit }} · {{ model.length }}/{{ maxTags }}</span>
</div>
<Teleport to="body">
	<MkModalWindow v-if="opened" ref="modal" :width="360" :height="400" autoHeight closeButtonRight :returnFocusTo="trigger" :hasInteractionWithOtherFocusTrappedEls="true" zPriority="middle" role="dialog" :aria-label="i18n.ts._article.selectTags" @close="close" @closed="opened = false">
		<template #header>{{ i18n.ts._article.tags }}</template>
		<template #headerActions><span :class="$style.count" :title="i18n.ts._article.tagsLimit">{{ model.length }}/{{ maxTags }}</span></template>
		<section :class="$style.popup">
			<div :class="$style.searchArea">
				<div :class="$style.searchBox">
					<i class="ti ti-search" aria-hidden="true"></i>
					<input ref="input" :value="inputValue" :class="$style.input" :disabled="disabled" :placeholder="i18n.ts._article.tagsHint" :aria-label="i18n.ts._article.tagsHint" role="combobox" aria-autocomplete="list" aria-expanded="true" :aria-controls="optionsId" :aria-activedescendant="activeIndex >= 0 && options[activeIndex] ? `${optionsId}-${activeIndex}` : undefined" :aria-invalid="queryLength > CONTENT_LIMITS.articleTag" :aria-describedby="hasStatus ? popupHintId : undefined" autocomplete="off" autocapitalize="off" spellcheck="false" @input="onInput" @compositionstart="composing = true" @compositionend="onCompositionEnd" @keydown="onKeydown">
					<MkLoading v-if="searching" inline em :class="$style.loading"/>
					<button v-else-if="inputValue" type="button" class="_button" :class="$style.clear" :disabled="disabled" :aria-label="i18n.ts.clear" @click="clearQuery"><i class="ti ti-x" aria-hidden="true"></i></button>
				</div>
			</div>
			<div :id="optionsId" :class="$style.options" role="listbox" aria-multiselectable="true" :aria-label="i18n.ts._article.tags" :aria-busy="searching">
				<button v-for="(tag, index) in options" :id="`${optionsId}-${index}`" :key="tagKey(tag)" type="button" class="_button" :class="[$style.option, { [$style.active]: index === activeIndex, [$style.selected]: isSelected(tag) }]" role="option" :aria-label="tag" :aria-describedby="metadata.get(tagKey(tag))?.details ? `${optionsId}-${index}-details` : undefined" :aria-selected="isSelected(tag)" :disabled="optionDisabled(tag)" tabindex="-1" @pointermove="!optionDisabled(tag) && (activeIndex = index)" @mousedown.prevent @click="choose(tag)">
					<i class="ti ti-hash" :class="$style.tagIcon" aria-hidden="true"></i>
					<span :class="$style.optionText">
						<span :class="$style.optionName" :title="tag">{{ tag }}</span>
						<span v-if="metadata.get(tagKey(tag))?.details" :id="`${optionsId}-${index}-details`" :class="$style.details" :title="metadata.get(tagKey(tag))?.details">{{ metadata.get(tagKey(tag))?.details }}</span>
					</span>
					<span v-if="metadata.get(tagKey(tag))?.bars.length" :class="$style.trend" :title="i18n.ts._topics.trend" aria-hidden="true"><span v-for="(height, barIndex) in metadata.get(tagKey(tag))?.bars" :key="barIndex" :class="$style.bar" :style="{ height: `${height}%` }"></span></span>
					<i v-if="isSelected(tag)" class="ti ti-check" :class="$style.check" aria-hidden="true"></i>
				</button>
			</div>
			<div v-if="hasStatus" :id="popupHintId" :class="$style.status" role="status">
				<span v-if="queryLength > CONTENT_LIMITS.articleTag">{{ i18n.tsx._dialog.charactersExceeded({ current: queryLength, max: CONTENT_LIMITS.articleTag }) }}</span>
				<span v-else-if="failed">{{ i18n.ts._article.tagsSearchFailed }} <button type="button" class="_textButton" :disabled="disabled" @click="search">{{ i18n.ts.retry }}</button></span>
				<span v-else-if="!composing && !searching && !options.length">{{ i18n.ts._article.tagsNotFound }}</span>
				<span v-else-if="atLimit">{{ i18n.ts._article.tagsLimit }}</span>
			</div>
		</section>
	</MkModalWindow>
</Teleport>
</template>

<script lang="ts" setup>
import { computed, nextTick, onBeforeUnmount, ref, shallowRef, useId, useTemplateRef, watch } from 'vue';
import { CONTENT_LIMITS } from 'misskey-js';
import type { TopicTrend } from '@/utility/topic-picker.js';
import MkModalWindow from '@/components/MkModalWindow.vue';
import MkLoading from '@/components/global/MkLoading.vue';
import number from '@/filters/number.js';
import { i18n } from '@/i18n.js';
import { misskeyApi } from '@/utility/misskey-api.js';
import { readTopicTrends } from '@/utility/topic-picker.js';
import { REMOTE_SEARCH_DELAY } from '@/composables/use-search-query.js';

const props = defineProps<{ id: string; disabled?: boolean }>();
const model = defineModel<string[]>({ required: true });
const selectedNames = computed(() => model.value.join('、'));
const trigger = useTemplateRef('trigger');
const modal = useTemplateRef('modal');
const input = useTemplateRef('input');
const optionsId = useId();
const hintId = useId();
const popupHintId = useId();
const opened = ref(false);
const inputValue = ref('');
const query = ref('');
const composing = ref(false);
const maxTags = 3;
const queryLength = computed(() => Array.from(query.value).length);
const atLimit = computed(() => model.value.length >= maxTags);
const knownTags = shallowRef<string[]>([]);
const remoteTags = shallowRef<string[]>([]);
const remoteQuery = ref<string | null>(null);
const trends = shallowRef<TopicTrend[]>([]);
const metadata = computed(() => new Map(trends.value.map(trend => {
	const details: string[] = [];
	if (Number.isFinite(trend.totalUsersCount) && trend.totalUsersCount >= 0) details.push(i18n.tsx._topics.participants({ n: number(trend.totalUsersCount) }));
	if (Number.isFinite(trend.usersCount) && trend.usersCount >= 0) details.push(i18n.tsx._topics.recentPeak({ n: number(trend.usersCount) }));
	const chart = trend.chart.slice(0, 20);
	const peak = chart.length && chart.every(value => Number.isFinite(value) && value >= 0) ? Math.max(...chart) : 0;
	// 热门统计是站内话题讨论人数，并非绑定该标签的文章数量。
	const bars = peak > 0 ? [...chart].reverse().map(value => value / peak * 100) : [];
	return [tagKey(trend.tag), { details: details.join(' · '), bars }] as const;
})));
const options = computed(() => {
	if (composing.value || queryLength.value > CONTENT_LIMITS.articleTag) return [];
	const source = remoteQuery.value === query.value ? remoteTags.value : knownTags.value;
	const seen = new Set<string>();
	// 旧稿中已保存、当前名单之外的标签仍可取消，不改写其原始名称。
	return [...source, ...model.value].filter(tag => {
		const key = tagKey(tag);
		if (seen.has(key) || !key.includes(query.value) || (!isSelected(tag) && Array.from(tag).length > CONTENT_LIMITS.articleTag)) return false;
		seen.add(key);
		return true;
	});
});
const activeIndex = ref(-1);
const searching = ref(false);
const failed = ref(false);
const hasStatus = computed(() => queryLength.value > CONTENT_LIMITS.articleTag || atLimit.value || failed.value || (!composing.value && !searching.value && !options.value.length));
let timer: number | undefined;
let controller: AbortController | undefined;
let generation = 0;
let session = 0;
let closed = true;

function normalize(value: string) { return value.normalize('NFKC').toLowerCase().trim().replace(/^#+/u, '').trim(); }

function tagKey(value: string) { return value.normalize('NFKC').toLowerCase().trim(); }

function isSelected(tag: string) { return model.value.some(value => tagKey(value) === tagKey(tag)); }

function optionDisabled(tag: string) { return !!props.disabled || (atLimit.value && !isSelected(tag)); }

function cancelSearch() {
	window.clearTimeout(timer);
	controller?.abort();
	controller = undefined;
	generation++;
}

function open() {
	if (props.disabled || opened.value) return;
	closed = false;
	remoteQuery.value = null;
	inputValue.value = '';
	query.value = '';
	composing.value = false;
	activeIndex.value = -1;
	trends.value = [];
	opened.value = true;
	const currentSession = ++session;
	// 统计只作补充；读取失败不影响文章可选标签和连续多选。
	void readTopicTrends().then(values => { if (!closed && session === currentSession) trends.value = values; }).catch(() => {});
}

function close() {
	if (closed) return;
	closed = true;
	session++;
	cancelSearch();
	modal.value?.close();
}

function focus() { if (!closed) input.value?.focus({ preventScroll: true }); }

function clearQuery() {
	if (props.disabled || closed || composing.value) return;
	inputValue.value = '';
	query.value = '';
	focus();
}

function onInput(event: Event) {
	inputValue.value = (event.target as HTMLInputElement).value;
	if (!composing.value && !(event as InputEvent).isComposing) query.value = normalize(inputValue.value);
}

function onCompositionEnd(event: CompositionEvent) {
	inputValue.value = (event.target as HTMLInputElement).value;
	composing.value = false;
	query.value = normalize(inputValue.value);
}

function remove(tag: string) {
	if (!props.disabled) model.value = model.value.filter(value => value !== tag);
}

function choose(tag: string) {
	if (props.disabled || closed || composing.value || optionDisabled(tag) || !options.value.includes(tag)) return;
	const selectedTag = model.value.find(value => tagKey(value) === tagKey(tag));
	if (selectedTag !== undefined) remove(selectedTag);
	else model.value = [...model.value, tag];
	inputValue.value = '';
	query.value = '';
	activeIndex.value = -1;
}

function onKeydown(event: KeyboardEvent) {
	if (closed || props.disabled || event.isComposing || composing.value || event.keyCode === 229) return;
	if (event.key === 'Escape') {
		event.preventDefault();
		event.stopPropagation();
		close();
	} else if (event.key === 'Backspace' && !inputValue.value) {
		const tag = model.value.at(-1);
		if (tag) { event.preventDefault(); remove(tag); }
	} else if (event.key === 'Enter') {
		event.preventDefault();
		event.stopPropagation();
		const tag = options.value[activeIndex.value];
		if (tag) choose(tag);
	} else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
		event.preventDefault();
		const available = options.value.flatMap((tag, index) => optionDisabled(tag) ? [] : [index]);
		if (!available.length) return;
		const current = available.indexOf(activeIndex.value);
		const direction = event.key === 'ArrowDown' ? 1 : -1;
		activeIndex.value = available[current < 0 ? direction > 0 ? 0 : available.length - 1 : (current + direction + available.length) % available.length];
		void nextTick(() => window.document.getElementById(`${optionsId}-${activeIndex.value}`)?.scrollIntoView({ block: 'nearest' }));
	}
}

async function search() {
	cancelSearch();
	if (closed || props.disabled || composing.value || queryLength.value > CONTENT_LIMITS.articleTag) return;
	const request = generation;
	const value = query.value;
	const currentController = new AbortController();
	controller = currentController;
	searching.value = true;
	failed.value = false;
	try {
		const tags = await misskeyApi('articles/tags', { query: value, limit: 24 }, undefined, currentController.signal);
		if (closed || request !== generation) return;
		remoteTags.value = tags;
		remoteQuery.value = value;
		knownTags.value = [...new Set([...knownTags.value, ...tags])];
	} catch {
		if (!closed && request === generation) failed.value = true;
	} finally {
		if (!closed && request === generation) searching.value = false;
	}
}

watch([opened, query, composing], () => {
	cancelSearch();
	failed.value = false;
	searching.value = false;
	if (!opened.value || closed || props.disabled || composing.value || queryLength.value > CONTENT_LIMITS.articleTag) return;
	searching.value = true;
	if (!query.value) { void search(); return; }
	// 输入和本地候选即时更新，只对网络请求防抖。
	timer = window.setTimeout(() => { void search(); }, REMOTE_SEARCH_DELAY);
}, { flush: 'sync' });
watch([options, atLimit], () => { activeIndex.value = options.value.findIndex(tag => !optionDisabled(tag)); }, { flush: 'sync' });
watch(() => props.disabled, disabled => { if (disabled) close(); });
onBeforeUnmount(() => { closed = true; session++; cancelSearch(); });
</script>

<style lang="scss" module>
@use '../../styles/search.scss' as search;

.field { display: flex; flex-direction: column; min-width: 0; gap: 6px; }
.trigger { display: flex; align-items: center; justify-content: space-between; gap: 12px; box-sizing: border-box; min-width: 0; width: 100%; min-height: 40px; padding: 9px 12px; border: 1px solid var(--MI_THEME-inputBorder); border-radius: calc(var(--MI-radius) / 2); background: var(--MI_THEME-bg); color: var(--MI_THEME-fg); text-align: start; font-size: 13px; line-height: 1.4; }
.trigger > span { min-width: 0; overflow-wrap: anywhere; }
.trigger > i { flex-shrink: 0; color: var(--MI_THEME-fgTransparentWeak); }
.trigger:disabled { opacity: .5; }
.hint { color: var(--MI_THEME-fgTransparentWeak); font-size: 11px; line-height: 1.4; }
.popup { display: flex; flex-direction: column; box-sizing: border-box; width: 100%; max-height: min(354px, calc(70dvh - 46px)); overflow: hidden; color: var(--MI_THEME-fg); }
.count { color: var(--MI_THEME-fgTransparentWeak); font-size: 11px; font-variant-numeric: tabular-nums; }
.clear { display: grid; place-items: center; flex-shrink: 0; width: 28px; height: 28px; border-radius: calc(var(--MI-radius) / 2); color: var(--MI_THEME-fgTransparentWeak); font-size: 14px; }
.searchArea { flex-shrink: 0; padding: 6px 10px; border-bottom: var(--MI-divider); }
.searchBox { --MI-searchHeight: 32px; @include search.container; gap: 6px; padding-inline: 8px 2px; font-size: 13px; > i { @include search.icon; font-size: 14px; } }
.input { @include search.input; }
.loading { flex: none; margin-inline: 6px; font-size: .75em; }
.options { display: flex; flex-direction: column; flex: 0 1 auto; gap: 1px; min-height: 0; overflow-y: auto; overscroll-behavior: contain; }
.option { display: flex; align-items: center; flex-shrink: 0; gap: 8px; box-sizing: border-box; width: 100%; min-height: 44px; padding: 6px 8px; border-radius: calc(var(--MI-radius) / 2); text-align: start; font-size: 13px; line-height: 1.4; }
.optionText { display: flex; flex: 1; flex-direction: column; gap: 2px; min-width: 0; }
.optionName, .details { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.details { color: var(--MI_THEME-fgTransparentWeak); font-size: 11px; line-height: 1.4; }
.tagIcon, .check { flex-shrink: 0; width: 16px; font-size: 14px; text-align: center; }
.tagIcon { color: var(--MI_THEME-fgTransparentWeak); }
.option.selected { background: var(--MI_THEME-accentedBg); color: var(--MI_THEME-accent); }
.selected .tagIcon { color: inherit; }
.trend { display: flex; align-items: flex-end; flex-shrink: 0; gap: 1px; width: 40px; height: 18px; color: var(--MI_THEME-accent); }
.bar { flex: 1; min-width: 0; background: currentColor; border-radius: 1px 1px 0 0; opacity: .65; }
.option:disabled { opacity: .4; }
.clear:enabled:hover, .option:enabled:hover, .option.active:enabled { background: var(--MI_THEME-buttonHoverBg); }
.trigger:enabled:hover { border-color: var(--MI_THEME-inputBorderHover); }
.option.selected:enabled:hover, .option.selected.active:enabled { background: color-mix(in srgb, var(--MI_THEME-accent) 18%, var(--MI_THEME-popup)); }
.status { flex-shrink: 0; padding: 6px 12px 10px; color: var(--MI_THEME-fgTransparentWeak); font-size: 11px; line-height: 1.4; }
.trigger:focus-visible, .clear:focus-visible, .option:focus-visible { outline: 2px solid var(--MI_THEME-focus); outline-offset: -2px; }
</style>

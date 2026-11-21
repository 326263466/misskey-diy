<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<MkModal ref="modal" v-slot="{ maxHeight }" preferType="popup" :anchorElement="anchorElement" :returnFocusTo="anchorElement" :allowSideFlip="false" :transparentBg="true" :hasInteractionWithOtherFocusTrappedEls="true" align="left" zPriority="middle" @click="close" @esc="close" @opened="focus" @closed="onClosed">
	<section ref="root" class="_popup _shadow" :class="$style.root" :style="{ maxHeight: maxHeight ? `min(320px, 75dvh, ${maxHeight}px)` : undefined, height: closingHeight == null ? undefined : `${closingHeight}px` }" role="dialog" tabindex="-1" :aria-label="i18n.ts.selectChannel" @keydown="onKeydown">
		<header :class="$style.header">
			<div :class="$style.searchBox">
				<i class="ti ti-search" aria-hidden="true"></i>
				<input ref="input" v-model="query" :class="$style.input" type="search" enterkeyhint="search" :disabled="disabled" :placeholder="i18n.ts._channelPicker.searchPlaceholder" :aria-label="i18n.ts._channelPicker.searchPlaceholder" autocomplete="off" autocapitalize="off" spellcheck="false" @keydown="onSearchKeydown" @compositionstart="composing = true" @compositionend="composing = false">
			</div>
			<button v-if="selectedChannelId" type="button" class="_button" :class="$style.headerCancel" :aria-label="`${i18n.ts.cancel}: ${selectedChannelName}`" :disabled="disabled" @click.stop="cancelSelection">{{ i18n.ts.cancel }}</button>
			<button type="button" class="_button" :class="$style.close" :aria-label="i18n.ts.close" @click="close"><i class="ti ti-x" aria-hidden="true"></i></button>
		</header>
		<div :class="$style.categories" role="group" :aria-label="i18n.ts.selectChannel">
			<button v-for="category in categories" :key="category" type="button" class="_button" :class="[$style.category, { [$style.active]: tab === category && !query.trim() }]" :aria-pressed="tab === category && !query.trim()" :disabled="disabled" @click="selectCategory(category)">{{ category === 'featured' ? i18n.ts.recommended : i18n.ts._channelPicker[category] }}</button>
		</div>
		<div :class="$style.body">
			<div ref="resultsEl" :class="$style.results" :aria-busy="loading">
				<MkPagination v-if="paginator" :paginator="paginator" :pullToRefresh="false" :showReload="false" :disabled="disabled || composing || closed" :paged="false" compactLoadMore simple align="center">
					<template #loading>
						<div :class="$style.skeletons" aria-hidden="true">
							<div v-for="index in 3" :key="index" :class="$style.skeleton"><span :class="$style.skeletonThumbnail"></span><span :class="$style.skeletonText"><span></span><span></span><span></span></span></div>
						</div>
					</template>
					<template #error="{ retry }">
						<div :class="$style.message" role="status"><span>{{ i18n.tsx._channelPicker.loadFailed({ category: resultLabel }) }}</span><button type="button" class="_textButton" :disabled="disabled" @click="retry()">{{ i18n.ts.retry }}</button></div>
					</template>
					<template #empty><p :class="$style.message" role="status">{{ emptyMessage }}</p></template>
					<template #default="{ items }">
						<button v-for="channel in items" :key="channel.id" type="button" class="_button" :class="[$style.option, { [$style.selected]: channel.id === selectedChannelId }]" :aria-pressed="channel.id === selectedChannelId" :disabled="disabled" @click="choose(channel)">
							<span :class="[$style.thumbnail, { [$style.sensitiveThumbnail]: channel.isSensitive }]" aria-hidden="true">
								<MkImgWithBlurhash v-if="channel.bannerUrl && !channel.isSensitive" :src="channel.bannerUrl" :useBlurhash="false" :width="36" :height="36"/>
							</span>
							<span :class="$style.optionText">
								<span :class="$style.nameRow">
									<span :class="$style.name" :title="channel.name"><Mfm :text="channel.name" :plain="true" :nowrap="true"/></span>
									<span v-if="channel.isSensitive" :class="[$style.badge, $style.sensitiveBadge]">{{ i18n.ts.sensitive }}</span>
								</span>
								<span v-if="channel.description?.trim()" :class="$style.description"><Mfm :text="channel.description" :plain="true" :nowrap="true"/></span>
								<span :class="$style.metadata">
									<span :class="$style.stat" :title="i18n.tsx._channel.usersCount({ n: number(channel.usersCount) })">{{ compactNumber.format(channel.usersCount) }} {{ i18n.ts._channel.members }}</span>
									<span :class="$style.stat" :title="i18n.tsx._channel.notesCount({ n: number(channel.notesCount) })">{{ compactNumber.format(channel.notesCount) }} {{ i18n.ts.notes }}</span>
									<span v-if="channel.isFollowing" :class="[$style.badge, $style.followingBadge]">{{ i18n.ts.youFollowing }}</span>
								</span>
							</span>
							<i v-if="channel.id === selectedChannelId" class="ti ti-check" :class="$style.check" aria-hidden="true"></i>
						</button>
					</template>
				</MkPagination>
				<div v-else :class="$style.skeletons" aria-hidden="true">
					<div v-for="index in 3" :key="index" :class="$style.skeleton"><span :class="$style.skeletonThumbnail"></span><span :class="$style.skeletonText"><span></span><span></span><span></span></span></div>
				</div>
			</div>
		</div>
	</section>
</MkModal>
</template>

<script lang="ts" setup>
import { computed, markRaw, nextTick, onBeforeUnmount, ref, shallowRef, useTemplateRef, watch } from 'vue';
import type * as Misskey from 'misskey-js';
import { numberFormat } from '@@/js/intl-const.js';
import MkModal from '@/components/MkModal.vue';
import MkImgWithBlurhash from '@/components/MkImgWithBlurhash.vue';
import MkPagination from '@/components/MkPagination.vue';
import number from '@/filters/number.js';
import { i18n } from '@/i18n.js';
import { PagedPaginator } from '@/utility/paged-paginator.js';
import { onSearchKeydown } from '@/utility/search-keydown.js';
import { REMOTE_SEARCH_DELAY } from '@/composables/use-search-query.js';

type SelectedChannel = Pick<Misskey.entities.Channel, 'id' | 'name'> & Partial<Pick<Misskey.entities.Channel, 'description'>>;

const props = defineProps<{
	anchorElement?: HTMLElement;
	selectedId?: string;
	selectedChannel?: SelectedChannel | null;
	disabled?: boolean;
}>();
const emit = defineEmits<{
	(ev: 'choose', channel: Misskey.entities.Channel | null): void;
	(ev: 'closed'): void;
}>();

const categories = ['featured', 'mine', 'other'] as const;
type Category = typeof categories[number];
const compactNumber = new Intl.NumberFormat(numberFormat.resolvedOptions().locale, { notation: 'compact', maximumFractionDigits: 1 });
const modal = useTemplateRef('modal');
const root = useTemplateRef('root');
const input = useTemplateRef('input');
const resultsEl = useTemplateRef('resultsEl');
const query = ref('');
const tab = ref<Category>('featured');
const resultLabel = computed(() => {
	if (query.value.trim()) return i18n.ts._channelPicker.searchResults;
	if (tab.value === 'featured') return i18n.ts._channelPicker.featuredLabel;
	return tab.value === 'mine' ? i18n.ts._channelPicker.mineLabel : i18n.ts._channelPicker.otherLabel;
});
const emptyMessage = computed(() => {
	if (query.value.trim()) return i18n.ts._channelPicker.emptySearch;
	if (tab.value === 'featured') return i18n.ts._channelPicker.emptyFeatured;
	return tab.value === 'mine' ? i18n.ts._channelPicker.emptyMine : i18n.ts._channelPicker.emptyOther;
});
const composing = ref(false);
const categoryPaginators = {
	featured: markRaw(new PagedPaginator('channels/featured')),
	mine: markRaw(new PagedPaginator('channels/search', { params: { query: '', type: 'nameOnly', scope: 'mine' } })),
	other: markRaw(new PagedPaginator('channels/search', { params: { query: '', type: 'nameOnly', scope: 'other' } })),
};
const searchPaginator = shallowRef<PagedPaginator<'channels/search'> | null>(null);
const appliedQuery = ref('');
const closed = ref(false);
const closingHeight = ref<number | null>(null);
const closingPaginator = shallowRef<PagedPaginator<'channels/featured'> | PagedPaginator<'channels/search'> | null>(null);
let pendingChoice: Misskey.entities.Channel | null | undefined;
const paginator = computed(() => {
	if (closed.value) return closingPaginator.value;
	if (props.disabled || composing.value) return null;
	const search = query.value.trim();
	return search === '' ? categoryPaginators[tab.value] : appliedQuery.value === search ? searchPaginator.value : null;
});
const selectedChannelId = computed(() => props.selectedId ?? props.selectedChannel?.id);
const selectedChannelName = computed(() => {
	const id = selectedChannelId.value;
	const name = props.selectedChannel?.id === id ? props.selectedChannel?.name : paginator.value?.items.value.find(channel => channel.id === id)?.name;
	return name?.trim() || id;
});
const loading = computed(() => !closed.value && (paginator.value == null || paginator.value.fetching.value));
const categoryScroll = new Map<Category, number>();
let displayedCategory: Category | undefined;
let timer: number | undefined;
let generation = 0;

function focus(): void {
	window.requestAnimationFrame(() => {
		if (!closed.value && !root.value?.contains(window.document.activeElement)) root.value?.focus({ preventScroll: true });
	});
}

function close(): void {
	if (closed.value) return;
	closingHeight.value = root.value?.offsetHeight ?? null;
	closingPaginator.value = paginator.value;
	closed.value = true;
	generation++;
	window.clearTimeout(timer);
	for (const item of Object.values(categoryPaginators)) item.invalidate();
	searchPaginator.value?.invalidate();
	modal.value?.close();
}

function onClosed(): void {
	// Apply the selection after the exit animation so the anchor and results stay put.
	if (!props.disabled && pendingChoice !== undefined) emit('choose', pendingChoice);
	pendingChoice = undefined;
	emit('closed');
}

function selectCategory(category: Category): void {
	if (props.disabled || closed.value) return;
	tab.value = category;
	query.value = '';
}

function choose(channel: Pick<Misskey.entities.Channel, 'id'>): void {
	if (props.disabled || closed.value || composing.value) return;
	if (channel.id === selectedChannelId.value) {
		close();
		return;
	}
	const option = paginator.value?.items.value.find(item => item.id === channel.id);
	if (!option || option.isArchived) return;
	pendingChoice = option;
	close();
}

function cancelSelection(): void {
	if (props.disabled || closed.value || composing.value || !selectedChannelId.value) return;
	pendingChoice = null;
	close();
}

function onKeydown(event: KeyboardEvent): void {
	if (event.isComposing || composing.value || event.keyCode === 229) return;
	if (event.key === 'Enter' && event.target === input.value) {
		event.preventDefault();
		event.stopPropagation();
		return;
	}
	if (event.key === 'Escape') {
		event.preventDefault();
		event.stopPropagation();
		close();
	}
}

watch([() => query.value.trim(), tab, composing], () => {
	if (closed.value) return;
	const request = ++generation;
	window.clearTimeout(timer);
	if (displayedCategory) categoryScroll.set(displayedCategory, resultsEl.value?.scrollTop ?? 0);
	displayedCategory = undefined;
	searchPaginator.value?.invalidate();
	searchPaginator.value = null;
	appliedQuery.value = '';
	if (resultsEl.value) resultsEl.value.scrollTop = 0;
	if (closed.value || props.disabled || composing.value) return;
	const search = query.value.trim();
	if (search === '') {
		const category = tab.value;
		displayedCategory = category;
		void nextTick(() => {
			if (!closed.value && request === generation && resultsEl.value) resultsEl.value.scrollTop = categoryScroll.get(category) ?? 0;
		});
		return;
	}
	timer = window.setTimeout(() => {
		if (closed.value || props.disabled || composing.value || request !== generation) return;
		searchPaginator.value = markRaw(new PagedPaginator('channels/search', { params: { query: search, type: 'nameOnly' } }));
		appliedQuery.value = search;
	}, REMOTE_SEARCH_DELAY);
}, { immediate: true });

watch(() => props.disabled, disabled => { if (disabled) close(); });
onBeforeUnmount(() => {
	closed.value = true;
	generation++;
	window.clearTimeout(timer);
	for (const item of Object.values(categoryPaginators)) item.invalidate();
	searchPaginator.value?.invalidate();
});
</script>

<style lang="scss" module>
@use '../styles/search.scss' as search;

.root {
	--MI-channelPicker-muted: var(--MI_THEME-fgTransparentWeak);
	--MI-channelPicker-hover: color-mix(in srgb, var(--MI_THEME-fg) 8%, var(--MI_THEME-popup));
	--MI-channelPicker-selected: color-mix(in srgb, var(--MI_THEME-fg) 8%, var(--MI_THEME-popup));

	display: flex;
	flex-direction: column;
	box-sizing: border-box;
	width: min(300px, calc(100vw - 32px));
	max-height: min(320px, 75dvh);
	background: var(--MI_THEME-popup);
	color: var(--MI_THEME-fg);
	border: var(--MI-divider);
	overflow: hidden;
	outline: none;
}
.header { display: flex; align-items: center; gap: 4px; flex-shrink: 0; padding: 6px; }
.headerCancel { display: grid; place-items: center; flex-shrink: 0; min-height: 28px; padding: 4px 8px; border-radius: calc(var(--MI-radius) / 2); color: var(--MI-channelPicker-muted); font-size: 12px; line-height: 1.4; }
.close { display: grid; place-items: center; flex-shrink: 0; width: 28px; height: 28px; border-radius: calc(var(--MI-radius) / 2); color: var(--MI-channelPicker-muted); }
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
.body { display: flex; flex: 0 1 auto; min-height: 0; overflow: hidden; border-top: var(--MI-divider); }
.categories { display: flex; flex-shrink: 0; min-width: 0; padding: 0 10px 6px; gap: 4px; }
.category { display: grid; place-items: center; flex: 1; min-width: 0; min-height: 28px; padding: 4px 8px; border-radius: calc(var(--MI-radius) / 2); color: var(--MI-channelPicker-muted); text-align: center; font-size: 12px; line-height: 1.4; overflow-wrap: anywhere; }
.active { background: var(--MI-channelPicker-selected); font-weight: 600; }
.results { display: flex; flex-direction: column; gap: 1px; flex: 1 1 auto; min-width: 0; min-height: 0; overflow-y: auto; overscroll-behavior: contain; }
.option { display: flex; align-items: center; flex-shrink: 0; gap: 8px; box-sizing: border-box; width: 100%; min-height: 60px; padding: 4px 10px; text-align: start; }
.close:enabled:hover, .headerCancel:enabled:hover, .category:enabled:hover, .option:enabled:hover { background: var(--MI-channelPicker-hover); }
.close:focus-visible, .headerCancel:focus-visible, .category:focus-visible, .option:focus-visible { outline: 2px solid var(--MI_THEME-focus); outline-offset: -2px; }
.selected { background: var(--MI-channelPicker-selected); }
.thumbnail { display: grid; place-items: center; flex: 0 0 36px; width: 36px; height: 36px; overflow: hidden; border-radius: calc(var(--MI-radius) * 2 / 3); background: var(--MI_THEME-panelHighlight); }
.sensitiveThumbnail { background: color-mix(in srgb, var(--MI_THEME-warn) 8%, var(--MI_THEME-popup)); }
.optionText { display: flex; flex-direction: column; gap: 1px; min-width: 0; flex: 1; }
.nameRow { display: flex; align-items: center; gap: 5px; min-width: 0; }
.name { display: block; flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 13px; font-weight: 500; line-height: 1.4; }
.description { display: block; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: var(--MI-channelPicker-muted); font-size: 11px; line-height: 1.4; }
.metadata { display: flex; align-items: center; gap: 8px; min-width: 0; overflow: hidden; color: var(--MI-channelPicker-muted); font-size: 11px; line-height: 1.4; }
.stat { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.badge { flex-shrink: 0; max-width: 45%; padding: 1px 5px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; border-radius: calc(var(--MI-radius) / 3); font-size: 10px; line-height: 1.4; }
.sensitiveBadge { background: color-mix(in srgb, var(--MI_THEME-warn) 9%, var(--MI_THEME-popup)); color: var(--MI_THEME-warn); }
.followingBadge { background: var(--MI-channelPicker-selected); }
.check { flex-shrink: 0; color: var(--MI-channelPicker-muted); font-size: 14px; }
.skeletons { flex-shrink: 0; }
.skeleton { display: flex; align-items: center; gap: 10px; box-sizing: border-box; min-height: 60px; padding: 6px 10px; }
.skeletonThumbnail { flex: 0 0 36px; width: 36px; height: 36px; background: color-mix(in srgb, var(--MI_THEME-fg) 6%, var(--MI_THEME-popup)); border-radius: calc(var(--MI-radius) / 3); }
.skeletonText { display: flex; flex: 1; flex-direction: column; gap: 6px; min-width: 0; }
.skeletonText > span { display: block; width: 65%; height: 9px; background: color-mix(in srgb, var(--MI_THEME-fg) 6%, var(--MI_THEME-popup)); border-radius: calc(var(--MI-radius) / 3); }
.skeletonText > span:nth-child(2) { width: 85%; }
.skeletonText > span:nth-child(3) { width: 45%; }
.message { display: flex; flex: 1 0 auto; flex-direction: column; align-items: center; justify-content: center; gap: 8px; box-sizing: border-box; margin: 0; padding: 16px 12px; color: var(--MI-channelPicker-muted); text-align: center; font-size: .85em; line-height: 1.5; }

@media (pointer: coarse) {
	.header { padding: 4px 6px; }
	.close { width: var(--MI-mobileTouchTarget); height: var(--MI-mobileTouchTarget); }
	.headerCancel { min-height: var(--MI-mobileTouchTarget); font-size: 14px; }
	.searchBox { --MI-searchHeight: 40px; font-size: 16px; }
	.categories { padding-inline: 12px; }
	.category { min-height: 36px; font-size: 13px; }
	.option { min-height: 64px; padding: 6px 10px; }
	.name { font-size: 14px; }
	.description, .metadata { font-size: 12px; }
}
</style>

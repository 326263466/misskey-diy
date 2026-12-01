<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<Teleport v-if="toolbarTarget == null || active" :to="toolbarTarget ?? 'body'" :disabled="toolbarTarget == null">
<div ref="rootEl" v-bind="$attrs" :class="[$style.root, { [$style.compact]: compact, [$style.card]: effectiveCard, [$style.scrolled]: effectiveCard && scrolled, [$style.inHeader]: headerMode }]">
	<div :class="$style.toolbar">
		<div v-if="$slots.header" :class="$style.header"><slot name="header"></slot></div>
		<div :class="$style.control">
			<MkButton v-if="headerMode" small :active="order === 'oldest'" :aria-label="orderLabel" @click="toggleOrder"><i class="ti" :class="order === 'newest' ? 'ti-sort-descending' : 'ti-sort-ascending'" aria-hidden="true"></i> {{ orderLabel }}</MkButton>
			<button v-else v-tooltip="orderLabel" type="button" class="_button" :class="[$style.order, { [$style.active]: order === 'oldest' }]" :aria-label="orderLabel" @click="toggleOrder">
				<i class="ti" :class="order === 'newest' ? 'ti-sort-descending' : 'ti-sort-ascending'" aria-hidden="true"></i>
				<span :class="$style.orderLabel">{{ orderLabel }}</span>
			</button>
			<MkButton v-if="feedPaginator?.canSearch" :aria-label="searchLabel" :small="headerMode" :iconOnly="!headerMode" :transparent="!headerMode" :rounded="!headerMode" :active="!!feedPaginator.searchQuery.value" @click="selectSearch"><i class="ti ti-search" aria-hidden="true"></i><template v-if="headerMode"> {{ i18n.ts.search }}</template></MkButton>
			<MkButton v-if="canFilter" :aria-label="i18n.ts.filter" :small="headerMode" :iconOnly="!headerMode" :transparent="!headerMode" :rounded="!headerMode" :active="filterOpened" @click="filterOpened = !filterOpened"><i class="ti ti-filter" aria-hidden="true"></i><template v-if="headerMode"> {{ i18n.ts.filter }}</template></MkButton>
			<MkButton :aria-label="dateLabel" :small="headerMode" :iconOnly="!headerMode" :transparent="!headerMode" :rounded="!headerMode" :active="date != null" @click="selectDate"><i class="ti ti-calendar-clock" aria-hidden="true"></i><template v-if="headerMode"> {{ i18n.ts._datePicker.date }}</template></MkButton>
			<MkButton v-if="date != null" :aria-label="i18n.ts.clear" :small="headerMode" :iconOnly="!headerMode" :transparent="!headerMode" :rounded="!headerMode" @click="setDate(null)"><i class="ti ti-x" aria-hidden="true"></i><template v-if="headerMode"> {{ i18n.ts.clear }}</template></MkButton>
			<MkButton v-if="showReload" :aria-label="i18n.ts.reload" :disabled="paginator.fetching.value" :wait="showLoading && refreshing === paginator" :small="headerMode" :iconOnly="!headerMode" :transparent="!headerMode" :rounded="!headerMode" @click="reload"><i class="ti ti-refresh" aria-hidden="true"></i><template v-if="headerMode"> {{ i18n.ts.reload }}</template></MkButton>
		</div>
	</div>

	<slot v-if="filterOpened"></slot>
</div>
</Teleport>
</template>

<script lang="ts" setup generic="T extends IPaginator | IPagedPaginator">
import { computed, inject, onActivated, onDeactivated, ref, shallowRef, watch, useTemplateRef } from 'vue';
import type { IPaginator } from '@/utility/paginator.js';
import type { IPagedPaginator } from '@/utility/paged-paginator.js';
import MkButton from '@/components/MkButton.vue';
import { getScrollContainer } from '@@/js/scroll.js';
import { dateOnlyFormat } from '@@/js/intl-const.js';
import { i18n } from '@/i18n.js';
import MkDialog from '@/components/MkDialog.vue';
import * as os from '@/os.js';
import { formatDateTimeString } from '@/utility/format-time-string.js';
import { DI } from '@/di.js';

defineOptions({ inheritAttrs: false });

const props = withDefaults(defineProps<{
	paginator: T;
	canFilter?: boolean;
	filterOpened?: boolean;
	compact?: boolean;
	card?: boolean;
	inHeader?: boolean;
	showReload?: boolean;
	showLoading?: boolean;
	toolbarTarget?: HTMLElement | null;
}>(), {
	canFilter: false,
	filterOpened: false,
	compact: true,
	card: false,
	inHeader: false,
	showReload: true,
	showLoading: true,
	toolbarTarget: null,
});

const filterOpened = ref(props.filterOpened);
const refreshing = shallowRef<T | null>(null);

async function reload() {
	const paginator = props.paginator;
	if (refreshing.value === paginator || paginator.fetching.value) return;
	refreshing.value = paginator;
	try {
		await paginator.reload();
	} finally {
		if (refreshing.value === paginator) refreshing.value = null;
	}
}

const headerMode = computed(() => props.inHeader || props.toolbarTarget != null);
const pageActive = inject(DI.pageActive, ref(true));
const componentActive = ref(true);
const active = computed(() => pageActive.value && componentActive.value);
onActivated(() => { componentActive.value = true; });
onDeactivated(() => { componentActive.value = false; });

const rootEl = useTemplateRef('rootEl');
const effectiveCard = computed(() => props.card && props.toolbarTarget == null);
const scrolled = ref(false);
let scrollContainer: HTMLElement | null = null;

function onScroll() {
	scrolled.value = (scrollContainer?.scrollTop ?? window.scrollY) > 4;
}

watch([rootEl, effectiveCard], ([el, card], _previous, onCleanup) => {
	if (el == null || !card) {
		scrollContainer = null;
		scrolled.value = false;
		return;
	}
	scrollContainer = getScrollContainer(el);
	const target: EventTarget = scrollContainer ?? window;
	target.addEventListener('scroll', onScroll, { passive: true });
	onCleanup(() => target.removeEventListener('scroll', onScroll));
	onScroll();
}, { flush: 'post' });

const feedPaginator = computed(() => props.paginator.kind === 'feed' ? props.paginator as IPaginator : null);
const order = computed(() => props.paginator.kind === 'feed' ? props.paginator.order.value : props.paginator.controls?.order.value ?? 'newest');
const orderLabel = computed(() => order.value === 'newest' ? i18n.ts._order.newest : i18n.ts._order.oldest);

function toggleOrder() {
	const value = order.value === 'newest' ? 'oldest' : 'newest';
	const paginator = props.paginator;
	if (paginator.kind === 'page') {
		if (!paginator.controls) return;
		paginator.controls.order.value = value;
		void paginator.reset();
	} else {
		paginator.order.value = value;
		paginator.initialDirection = value === 'oldest' ? 'newer' : 'older';
		void paginator.reload();
	}
}

const feedDate = ref(feedPaginator.value?.initialDate ?? null);
watch(() => props.paginator, paginator => { feedDate.value = paginator.kind === 'feed' ? paginator.initialDate : null; });
const date = computed(() => props.paginator.kind === 'feed' ? feedDate.value : props.paginator.controls?.date.value ?? null);

const searchLabel = computed(() => feedPaginator.value?.searchQuery.value
	? `${i18n.ts.search}: ${feedPaginator.value.searchQuery.value}`
	: i18n.ts.search);
const dateLabel = computed(() => date.value == null
	? i18n.ts.dateAndTime
	: `${i18n.ts.dateAndTime}: ${dateOnlyFormat.format(new Date(date.value))}`);

function setDate(value: number | null, paginator: T = props.paginator) {
	if (paginator.kind === 'page') {
		if (!paginator.controls || paginator.controls.date.value === value) return;
		paginator.controls.date.value = value;
		void paginator.reset();
	} else {
		if (paginator.initialDate === value) return;
		paginator.initialDate = value;
		if (paginator === props.paginator) feedDate.value = value;
		void paginator.reload();
	}
}

function selectDate() {
	const paginator = props.paginator;
	const { dispose } = os.popup(MkDialog, {
		title: i18n.ts.dateAndTime,
		input: {
			type: 'date',
			default: formatDateTimeString(new Date(date.value ?? Date.now()), 'yyyy-MM-dd'),
		},
		okText: i18n.ts.apply,
	}, {
		done: ({ canceled, result }) => {
			if (canceled) return;
			if (result == null || result === '') {
				setDate(null, paginator);
				return;
			}
			if (typeof result !== 'string') return;
			const selectedDate = new Date(`${result}T00:00:00`).getTime();
			if (Number.isFinite(selectedDate)) setDate(selectedDate, paginator);
		},
		closed: () => dispose(),
	});
}

function selectSearch() {
	const paginator = feedPaginator.value;
	if (!paginator) return;
	const { dispose } = os.popup(MkDialog, {
		title: i18n.ts.search,
		input: { type: 'search', default: paginator.searchQuery.value ?? '' },
		okText: i18n.ts.apply,
	}, {
		done: ({ canceled, result }) => {
			if (canceled || (result != null && typeof result !== 'string')) return;
			const query = result?.trim() || null;
			if ((paginator.searchQuery.value || null) === query) return;
			paginator.searchQuery.value = query;
			paginator.reload();
		},
		closed: () => dispose(),
	});
}

</script>

<style lang="scss" module>
@use "../styles/page-header.scss";

.root {
	display: flex;
	flex-direction: column;
	max-width: 100%;
	min-width: 0;
	gap: 8px;
	margin-bottom: 10px;
}

.card {
	@include page-header.surface;
	background: var(--MI_THEME-panel);
	-webkit-backdrop-filter: none;
	backdrop-filter: none;
	transition: background 0.2s;
	padding: 0 var(--MI-pageToolbarInset, 12px);

	.toolbar {
		min-height: var(--height);
	}

	&.scrolled {
		background: color(from var(--MI_THEME-panel) srgb r g b / 0.85);
		-webkit-backdrop-filter: var(--MI-blur, blur(15px));
		backdrop-filter: var(--MI-blur, blur(15px));
	}
}

.control {
	display: flex;
	flex-wrap: wrap;
	align-items: center;
	justify-content: flex-end;
	gap: 4px;
	max-width: 100%;
	margin-left: auto;
}

.toolbar {
	// 标签、排序和按钮同一行时字号一致；只作用于工具栏，不影响展开后的筛选表单。
	--MI-toolbarFontSize: 1em;
	display: flex;
	max-width: 100%;
	min-width: 0;
	flex-wrap: wrap;
	align-items: center;
	gap: 8px 16px;
}

.header {
	flex: 1 1 240px;
	min-width: 0;
}

.order {
	flex: none;
	display: inline-flex;
	align-items: center;
	gap: 6px;
	height: 32px;
	padding: 0 12px;
	border-radius: 4px;
	color: var(--MI_THEME-fgTransparent);
	white-space: nowrap;

	&.active,
	&:hover {
		color: var(--MI_THEME-accent);
	}

	&:focus-visible {
		outline: 2px solid var(--MI_THEME-focus);
		outline-offset: 2px;
	}
}

.compact {
	margin-bottom: 0;
}

.inHeader {
	margin-bottom: 0;
	--MI-toolbarFontSize: 1rem;
	min-height: var(--MI-pageHeaderHeight);
	font-size: 1rem;
	color: var(--MI_THEME-pageHeaderFg);
	justify-content: center;

	.toolbar,
	.control {
		flex-wrap: wrap;
	}
	.toolbar { --MI-toolbarFontSize: 1rem; gap: 8px 16px; }

	.header { flex: 0 1 auto; min-width: 0; overflow-x: auto; scrollbar-width: none; }
	.control { flex: 0 1 auto; min-width: 0; gap: 8px; padding-block: .35rem; }

	.control > button {
		@include page-header.control;
	}

	.control i {
		line-height: 1;
	}
}
</style>

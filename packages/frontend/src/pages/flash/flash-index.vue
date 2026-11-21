<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<PageWithHeader hideHeader :class="[$style.root, { [$style.still]: !prefer.s.animation }]">
	<template v-if="!requiresSignin" #header>
		<MkPageHeader hideTitle tabsInline translucentOnScroll :class="[$style.toolbar, { [$style.mobileSearchOpen]: searchExpanded }]" :tabs="$i && !searchExpanded ? sections : []" :tab="selectedSection" @update:tab="selectSection">
			<template #actions>
				<div :class="$style.controls">
					<button v-if="directory !== 'my'" ref="mobileSearchButton" type="button" class="_button" :class="$style.mobileSearchToggle" :aria-label="i18n.ts.search" :title="i18n.ts.search" :aria-expanded="searchExpanded" :aria-controls="searchFormId" @click="openMobileSearch"><i class="ti ti-search" aria-hidden="true"></i></button>
					<form v-if="directory !== 'my'" :id="searchFormId" :class="$style.search" role="search" :aria-label="i18n.ts._play.searchPlaceholder" @submit.prevent="search" @keydown.esc="onMobileSearchEscape">
						<div :class="$style.searchField">
							<i class="ti ti-search" :class="$style.searchIcon" aria-hidden="true"></i>
							<input ref="searchInput" v-model="searchQuery" :class="$style.searchInput" type="search" maxlength="100" enterkeyhint="search" :placeholder="i18n.ts._play.searchPlaceholder" :aria-label="i18n.ts._play.searchPlaceholder" @keydown="onSearchKeydown($event, search)">
						</div>
						<button type="submit" class="_button" :class="$style.searchButton" :disabled="searchQuery.trim() === ''">{{ i18n.ts.search }}</button>
					</form>
					<button type="button" class="_button" :class="$style.mobileSearchClose" :aria-label="i18n.ts.close" :title="i18n.ts.close" @click="closeMobileSearch"><i class="ti ti-x" aria-hidden="true"></i></button>
					<div :class="$style.toolbarActions">
						<button v-if="publicDirectory" type="button" class="_button" :class="$style.sort" :title="`${i18n.ts._play.sortLabel}：${sortLabel}`" :aria-label="`${i18n.ts._play.sortLabel}：${sortLabel}`" aria-haspopup="menu" :aria-expanded="sortMenuOpen" @click="showSortMenu">
							<i class="ti ti-arrows-sort" aria-hidden="true"></i>
							<span>{{ sortLabel }}</span>
							<i class="ti ti-chevron-down" :class="$style.sortChevron" aria-hidden="true"></i>
						</button>
						<div :class="$style.viewSwitch" role="group" :aria-label="i18n.ts._play.viewLabel">
							<button type="button" class="_button" :class="[$style.viewButton, { [$style.viewActive]: viewMode === 'cards' }]" :title="i18n.ts._play.cardView" :aria-label="i18n.ts._play.cardView" :aria-pressed="viewMode === 'cards'" @click="viewMode = 'cards'"><i class="ti ti-layout-grid" aria-hidden="true"></i></button>
							<button type="button" class="_button" :class="[$style.viewButton, { [$style.viewActive]: viewMode === 'list' }]" :title="i18n.ts._play.listView" :aria-label="i18n.ts._play.listView" :aria-pressed="viewMode === 'list'" @click="viewMode = 'list'"><i class="ti ti-list" aria-hidden="true"></i></button>
						</div>
					</div>
					<MkButton v-if="$i" type="routerLink" to="/play/new" small :class="$style.create" :aria-label="i18n.ts._play.new" :title="i18n.ts._play.new"><i class="ti ti-plus" aria-hidden="true"></i><span :class="$style.createLabel">{{ i18n.ts._play.new }}</span></MkButton>
				</div>
			</template>
		</MkPageHeader>
	</template>
	<div class="_pageBody _gaps">
		<MkPagination v-if="paginator" :paginator="paginator" pageEmpty>
			<template #empty><MkResult type="empty" :page="true" :text="keyword !== '' ? i18n.ts._play.noResults : i18n.ts._play.empty"/></template>
			<template #default="{ items }">
				<div :class="[$style.items, { [$style.listItems]: viewMode === 'list' }]" role="list" :aria-label="listLabel">
					<MkFlashPreview v-for="item in items" :key="item.id" :flash="'flash' in item ? item.flash : item" :list="viewMode === 'list'" directory role="listitem" @deleted="paginator.reload()"/>
				</div>
			</template>
		</MkPagination>
		<MkResult v-else-if="requiresSignin" type="empty" :page="true" :text="i18n.ts.signinRequired">
			<MkButton primary @click="pleaseLogin()">{{ i18n.ts.login }}</MkButton>
		</MkResult>
		<MkResult v-else type="empty" :page="true" :text="i18n.ts._play.searchPlaceholder"/>
	</div>
</PageWithHeader>
</template>

<script lang="ts" setup>
import { computed, inject, markRaw, nextTick, onActivated, onBeforeUnmount, onDeactivated, onMounted, ref, useId, useTemplateRef, watch } from 'vue';
import MkButton from '@/components/MkButton.vue';
import MkPageHeader from '@/components/global/MkPageHeader.vue';
import MkFlashPreview from '@/components/MkFlashPreview.vue';
import MkPagination from '@/components/MkPagination.vue';
import { $i } from '@/i.js';
import { i18n } from '@/i18n.js';
import { useRouter } from '@/router.js';
import { PagedPaginator } from '@/utility/paged-paginator.js';
import { onSearchKeydown } from '@/utility/search-keydown.js';
import { prefer } from '@/preferences.js';
import * as os from '@/os.js';
import { pleaseLogin } from '@/utility/please-login.js';
import { openFlash } from '@/utility/flash-dialog.js';
import { DI } from '@/di.js';

const props = defineProps<{
	directory: 'featured' | 'latest' | 'search' | 'my' | 'liked';
	query?: string;
	sort?: string;
	id?: string;
}>();

const router = useRouter();
const pageActive = inject(DI.pageActive, ref(true));
const mounted = ref(false);
const activated = ref(true);
const active = computed(() => mounted.value && activated.value && pageActive.value);
let flashDialog: ReturnType<typeof openFlash> | null = null;
let dialogRevision = 0;

function disposeFlashDialog() {
	dialogRevision++;
	const dialog = flashDialog;
	flashDialog = null;
	dialog?.dispose();
}

function isCurrentDeepLink(id: string) {
	const route = router.currentRef.value;
	return route.route.path === '/play' && route.child?.route.path === '/:id' && route.child.props.get('id') === id;
}

watch([() => props.id, active], ([id, isActive]) => {
	disposeFlashDialog();
	if (!id || !isActive || !isCurrentDeepLink(id)) return;
	const revision = dialogRevision;
	const dialog = openFlash(id, {
		useHistory: false,
		onClosed: () => {
			if (revision !== dialogRevision) return;
			flashDialog = null;
			dialogRevision++;
			if (active.value && props.id === id && isCurrentDeepLink(id)) router.replace('/play');
		},
	});
	if (revision === dialogRevision) flashDialog = dialog;
	else dialog.dispose();
}, { flush: 'sync' });

onMounted(() => { mounted.value = true; });
onActivated(() => { activated.value = true; });
onDeactivated(() => { activated.value = false; });
onBeforeUnmount(disposeFlashDialog);

const tab = props.directory;
const searchPage = tab === 'search';
const keyword = props.query?.trim() ?? '';
const searchQuery = ref(props.query ?? '');
const searchExpanded = ref(false);
const searchFormId = useId();
const searchInput = useTemplateRef<HTMLInputElement>('searchInput');
const mobileSearchButton = useTemplateRef<HTMLButtonElement>('mobileSearchButton');

async function openMobileSearch() {
	searchExpanded.value = true;
	await nextTick();
	if (searchExpanded.value && searchInput.value?.getClientRects().length) searchInput.value.focus({ preventScroll: true });
}

async function closeMobileSearch() {
	searchExpanded.value = false;
	await nextTick();
	if (!searchExpanded.value && mobileSearchButton.value?.getClientRects().length) mobileSearchButton.value.focus({ preventScroll: true });
}

function onMobileSearchEscape(event: KeyboardEvent) {
	if (event.isComposing || !searchExpanded.value) return;
	event.preventDefault();
	event.stopPropagation();
	void closeMobileSearch();
}

const publicDirectory = tab !== 'my' && tab !== 'liked';
const requiresSignin = !publicDirectory && !$i;
const selectedSection = publicDirectory ? 'featured' : tab;
const sections = [
	{ key: 'featured', title: i18n.ts.all, to: '/play' },
	{ key: 'my', title: i18n.ts.mine, to: '/play/my' },
	{ key: 'liked', title: i18n.ts._play.likedTab, to: '/play/liked' },
];

function selectSection(key: string) {
	const section = sections.find(item => item.key === key);
	if (section) router.pushByPath(section.to);
}

const sortOrder = tab === 'latest' || props.sort === 'latest' ? 'latest' : 'popular';
const sortOptions = [
	{ value: 'popular' as const, label: i18n.ts._play.featured },
	{ value: 'latest' as const, label: i18n.ts._play.latest },
];
const sortLabel = sortOptions.find(option => option.value === sortOrder)!.label;
const sortMenuOpen = ref(false);
const viewMode = prefer.model('flashViewMode');
const listLabel = tab === 'my' ? i18n.ts._play.my : tab === 'liked' ? i18n.ts._play.liked : i18n.ts.play;

function directoryPath(sort: 'popular' | 'latest', query = '') {
	if (tab === 'liked') return `/play/liked${query === '' ? '' : `?q=${encodeURIComponent(query)}`}`;
	if (query === '') return sort === 'latest' ? '/play/latest' : '/play';
	const params = new URLSearchParams({ q: query, sort });
	return `/play/search?${params}`;
}

function search() {
	const trimmed = searchQuery.value.trim();
	if (trimmed === '') {
		if (keyword !== '') router.pushByPath(directoryPath(sortOrder));
		return;
	}
	router.pushByPath(directoryPath(sortOrder, trimmed));
}

async function showSortMenu(event: MouseEvent) {
	if (sortMenuOpen.value) return;
	const closeRequested = ref(false);
	let selectedSort: typeof sortOrder = sortOrder;
	sortMenuOpen.value = true;
	try {
		await os.popupMenu(sortOptions.map(option => ({
			type: 'radioOption',
			text: option.label,
			active: option.value === sortOrder,
			action: () => {
				selectedSort = option.value;
				closeRequested.value = true;
			},
		})), event.currentTarget, { closeRequested });
	} finally {
		sortMenuOpen.value = false;
	}
	if (selectedSort !== sortOrder) router.pushByPath(directoryPath(selectedSort, keyword));
}

const paginator = requiresSignin || (searchPage && keyword === '') ? null
	: tab === 'my' ? markRaw(new PagedPaginator('flash/my'))
	: tab === 'liked' ? markRaw(new PagedPaginator('flash/my-likes', { params: { search: keyword || undefined } }))
	: markRaw(new PagedPaginator('flash/list', { params: { query: keyword || undefined, sort: sortOrder } }));
</script>

<style lang="scss" module>
@use '../../styles/search.scss' as search;

.root {
	gap: var(--MI-margin);
	min-width: 0;
	container-type: inline-size;
	container-name: flash-directory;
	background: transparent;
}

.controls {
	display: flex;
	align-items: center;
	gap: 8px;
	min-width: 0;
	margin-inline-start: auto;
}

.toolbarActions {
	display: flex;
	flex-shrink: 0;
	align-items: center;
	gap: 4px;
	max-width: 100%;
}

.search {
	--MI-searchHeight: 30px;
	display: flex;
	align-items: center;
	gap: 8px;
	flex: 0 1 320px;
	width: 320px;
	max-width: 100%;
	min-width: 0;
	font-size: 1rem;
}

.searchField {
	@include search.container;
	flex: 1;
	gap: 6px;
	padding: 0 10px;
	border: var(--MI-divider);
	border-radius: 999px;
	background: var(--MI_THEME-panel);
}

.searchIcon {
	@include search.icon;
}

.searchInput {
	@include search.input;
}

.searchButton {
	@include search.button;
	min-width: 60px;
	height: var(--MI-searchHeight);
	border-radius: var(--MI-radius);
	font-size: 1rem;
	background: transparent;
	color: var(--MI_THEME-fgTransparentWeak);
	&:enabled:hover { background: var(--MI_THEME-panelHighlight); color: var(--MI_THEME-accent); }
}

.sort {
	display: inline-flex;
	align-items: center;
	justify-content: center;
	gap: 6px;
	height: 30px;
	padding: 0 8px;
	box-sizing: border-box;
	border-radius: var(--MI-radius);
	color: var(--MI_THEME-fgTransparentWeak);
	font-size: 1rem;
	white-space: nowrap;
	&:hover, &[aria-expanded="true"] { background: var(--MI_THEME-panelHighlight); }
}

.sortChevron { font-size: .8em; }

.viewSwitch {
	display: flex;
	gap: 2px;
	height: 30px;
	border-radius: var(--MI-radius);
	background: color-mix(in srgb, var(--MI_THEME-fg) 4%, var(--MI_THEME-panel));
}

.viewButton {
	display: grid;
	place-items: center;
	width: 30px;
	height: 30px;
	border-radius: var(--MI-radius);
	color: var(--MI_THEME-fgTransparentWeak);
	&:hover { background: var(--MI_THEME-panelHighlight); }
}

.viewActive {
	background: var(--MI_THEME-panelHighlight);
	color: var(--MI_THEME-accent);
}

.viewButton:focus-visible, .sort:focus-visible {
	outline: 2px solid var(--MI_THEME-focus);
	outline-offset: 2px;
}

.toolbar .create {
	display: flex;
	flex-shrink: 0;
	align-items: center;
	height: 30px;
	padding: 0 10px;
	font-size: 1rem;
	background: transparent;
	color: var(--MI_THEME-fgTransparentWeak);
	&:not(:disabled, [aria-disabled='true']):is(:hover, :active) { background: var(--MI_THEME-panelHighlight); }
}

.mobileSearchToggle,
.mobileSearchClose {
	display: none;
	flex-shrink: 0;
	align-items: center;
	justify-content: center;
	width: 30px;
	height: 30px;
	border-radius: var(--MI-radius);
	color: var(--MI_THEME-fgTransparentWeak);
	&:hover { background: var(--MI_THEME-panelHighlight); }
	&:focus-visible { outline: 2px solid var(--MI_THEME-focus); outline-offset: 2px; }
}

.items {
	display: grid;
	grid-template-columns: repeat(4, minmax(0, 1fr));
	align-items: stretch;
	gap: var(--MI-cardGap);
	width: 100%;
}

.items.listItems { grid-template-columns: minmax(0, 1fr); gap: var(--MI-cardGap); }

@container flash-directory (max-width: 900px) {
	.controls { flex-wrap: wrap; width: 100%; margin-inline-start: 0; }
	.search { flex: 1 1 280px; max-width: 320px; }
	.toolbarActions { margin-inline-start: auto; }
	.items { grid-template-columns: repeat(3, minmax(0, 1fr)); }
}

@container flash-directory (max-width: 640px) {
	.items { grid-template-columns: repeat(2, minmax(0, 1fr)); }
}

@container flash-directory (max-width: 520px) {
	.items { grid-template-columns: minmax(0, 1fr); }
}

@container flash-directory (max-width: 500px) {
	.sort { width: 30px; padding: 0; }
	.sort > span, .sortChevron { display: none; }
}

@container flash-directory (max-width: 600px) {
	.controls { flex: 0 0 auto; flex-wrap: nowrap; width: auto; gap: 6px; margin-inline-start: 0; }
	.search { display: none; }
	.mobileSearchToggle { display: inline-flex; }
	.toolbarActions { margin-inline-start: 0; }
	.sort { width: 30px; padding: 0; }
	.sort > span,
	.sortChevron { display: none; }
	.toolbar .create { display: grid; place-items: center; width: 30px; padding: 0; border-radius: var(--MI-radius); }
	.createLabel { display: none; }
	.mobileSearchOpen {
		.mobileSearchToggle,
		.toolbarActions,
		.create { display: none; }
		.controls { flex: 1; min-width: 0; }
		.search { display: flex; flex: 1; width: 100%; max-width: none; }
		.mobileSearchClose { display: inline-flex; }
	}
}

.still * { transition: none !important; }

@media (prefers-reduced-motion: reduce) {
	.root * { transition: none !important; }
}
</style>

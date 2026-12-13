<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<div class="_pageLayout">
	<PageWithHeader class="_pageContent" hideHeader :class="[$style.root, { [$style.still]: !prefer.s.animation }]">
		<template #header>
			<MkPageHeader hideTitle tabsInline translucentOnScroll :class="[$style.toolbar, { [$style.mobileSearchOpen]: searchExpanded }]" :tabs="searchExpanded ? [] : headerTabs" :tab="tab" @update:tab="selectSection">
				<template #actions>
					<div :class="$style.controls">
						<button ref="mobileSearchButton" type="button" class="_button" :class="$style.mobileSearchToggle" :aria-label="i18n.ts.search" :title="i18n.ts.search" :aria-expanded="searchExpanded" :aria-controls="searchFormId" @click="openMobileSearch"><i class="ti ti-search" aria-hidden="true"></i></button>
						<MkSearchBar :id="searchFormId" ref="searchInput" v-model="query" iconOnly :class="$style.search" :placeholder="i18n.ts._channel.searchPlaceholder" :clearable="tab === 'search' || query !== ''" @search="search" @clear="clearSearch" @keydown.esc="onMobileSearchEscape"/>
						<button type="button" class="_button" :class="$style.mobileSearchClose" :aria-label="i18n.ts.close" :title="i18n.ts.close" @click="closeMobileSearch"><i class="ti ti-x" aria-hidden="true"></i></button>
						<button v-if="tab === 'search' && routeQuery !== ''" type="button" class="_button" :class="[$style.scopeTrigger, { [$style.scopeActive]: routeType === 'nameOnly' }]" :title="searchTypeLabel" :aria-label="searchTypeLabel" aria-haspopup="menu" :aria-expanded="scopeMenuOpen" @click="showScopeMenu">
							<span>{{ searchTypeLabel }}</span>
							<i class="ti ti-chevron-down" aria-hidden="true"></i>
						</button>
						<MkButton v-if="$i?.policies.canCreateChannel" type="routerLink" small to="/channels/new" :class="$style.create" :aria-label="i18n.ts._channel.create" :title="i18n.ts._channel.create"><i class="ti ti-plus" aria-hidden="true"></i><span :class="$style.createLabel">{{ i18n.ts._channel.create }}</span></MkButton>
					</div>
				</template>
			</MkPageHeader>
		</template>
		<div class="_pageBody _gaps">
			<div :class="$style.list">
				<NestedRouterView :initialRoute="initialRoute"/>
			</div>
		</div>
	</PageWithHeader>
</div>
</template>

<script setup lang="ts">
import MkSearchBar from '@/components/MkSearchBar.vue';
import { computed, nextTick, ref, shallowRef, useId, useTemplateRef, watch } from 'vue';
import MkButton from '@/components/MkButton.vue';
import MkPageHeader from '@/components/global/MkPageHeader.vue';
import { i18n } from '@/i18n.js';
import { navigationIcons } from '@/navigation-icons.js';
import { $i } from '@/i.js';
import { definePage } from '@/page.js';
import { useRouter } from '@/router.js';
import { prefer } from '@/preferences.js';
import * as os from '@/os.js';

const router = useRouter();
const initialRoute = router.current.route.path === '/channels' ? router.current : router.resolve('/channels')!;
const currentRoute = shallowRef(initialRoute);

router.useListener('change', ({ resolved }) => {
	if (resolved.route.path === '/channels') currentRoute.value = resolved;
});

// 目录标签保留独立子路由，切换时工具栏保持挂载。
const items = [
	{ key: 'featured', title: i18n.ts._channel.recentlyUpdated, label: i18n.ts._channel.recentlyUpdated, to: '/channels' },
	{ key: 'following', title: i18n.ts._channel.following, label: i18n.ts.following, to: '/channels/following' },
	{ key: 'favorites', title: i18n.ts._channel.myFavorites, label: i18n.ts.favorites, to: '/channels/favorites' },
	{ key: 'owned', title: i18n.ts._channel.owned, label: i18n.ts.mine, to: '/channels/owned' },
	{ key: 'search', title: i18n.ts.search, label: i18n.ts.search, to: '/channels/search', hidden: true },
] as const;
const sections = items.filter(item => !('hidden' in item));
const headerTabs = sections.map(item => ({ key: item.key, title: item.label }));

function selectSection(key: string) {
	const section = sections.find(item => item.key === key);
	if (section) router.pushByPath(section.to);
}

const tab = computed(() => items.find(item => item.key === currentRoute.value.child?.route.name)?.key ?? 'featured');

// 关键词和范围保存在搜索页地址中，搜索框跟随地址，刷新、前进和后退都能恢复。
const routeQuery = computed(() => tab.value === 'search' ? String(currentRoute.value.child?.props.get('query') ?? '') : '');
const routeType = computed(() => currentRoute.value.child?.props.get('type') === 'nameOnly' ? 'nameOnly' : 'nameAndDescription');
const searchTypes = [
	{ value: 'nameAndDescription' as const, label: i18n.ts._channel.nameAndDescription },
	{ value: 'nameOnly' as const, label: i18n.ts._channel.nameOnly },
];
const searchTypeLabel = computed(() => searchTypes.find(option => option.value === routeType.value)!.label);
const query = ref(routeQuery.value);
const searchExpanded = ref(false);
const searchFormId = useId();
const searchInput = useTemplateRef('searchInput');
const mobileSearchButton = useTemplateRef<HTMLButtonElement>('mobileSearchButton');
const scopeMenuOpen = ref(false);

async function openMobileSearch() {
	searchExpanded.value = true;
	await nextTick();
	if (searchExpanded.value) searchInput.value?.focus({ preventScroll: true });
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

watch(routeQuery, value => {
	query.value = value;
});

function search() {
	const trimmed = query.value.trim();
	if (trimmed === '') return;
	router.pushByPath(`/channels/search?q=${encodeURIComponent(trimmed)}&type=${routeType.value}`);
}

function clearSearch() {
	query.value = '';
	if (tab.value === 'search') router.pushByPath('/channels');
}

async function showScopeMenu(event: MouseEvent) {
	if (scopeMenuOpen.value || routeQuery.value === '') return;
	let selected = routeType.value;
	scopeMenuOpen.value = true;
	try {
		await os.popupMenu(searchTypes.map(option => ({
			text: option.label,
			active: option.value === routeType.value,
			action: () => {
				selected = option.value;
			},
		})), event.currentTarget, { anchorAlign: 'end' });
	} finally {
		scopeMenuOpen.value = false;
	}
	if (selected !== routeType.value) router.replaceByPath(`/channels/search?q=${encodeURIComponent(routeQuery.value)}&type=${selected}`);
}

definePage(() => ({
	title: i18n.ts.channel,
	icon: navigationIcons.channels,
}));
</script>

<style lang="scss" module>
.root {
	min-width: 0;
	container: channel-directory / inline-size;
	background: transparent;
}

.list {
	min-width: 0;
}

.controls {
	display: flex;
	align-items: center;
	gap: 8px;
	min-width: 0;
	margin-inline-start: auto;
}

.search {
	--MI-searchHeight: 36px;
	display: flex;
	align-items: center;
	flex: 0 1 240px;
	width: 240px;
	max-width: 100%;
	min-width: 0;
	font-size: 1rem;
}

.scopeTrigger {
	flex-shrink: 0;
	display: inline-flex;
	align-items: center;
	gap: 4px;
	height: 36px;
	padding: 0 6px;
	border: 0;
	background: transparent;
	color: var(--MI_THEME-fgTransparent);
	font-size: 1rem;
	font-weight: 500;
	white-space: nowrap;

	&.scopeActive { color: var(--MI_THEME-accent); font-weight: 600; }
	&:hover, &[aria-expanded="true"] { color: var(--MI_THEME-fg); }
	&:focus-visible { outline: 2px solid var(--MI_THEME-focus); outline-offset: 2px; }
	> i { font-size: 1rem; }
}

.toolbar .create {
	display: flex;
	flex-shrink: 0;
	align-items: center;
	height: 36px;
	padding: 0 10px;
	font-size: 1rem;
	background: transparent;
	color: var(--MI_THEME-fgTransparent);
	&:not(:disabled, [aria-disabled='true']):is(:hover, :active) { color: var(--MI_THEME-fg); background: transparent; }
}

.mobileSearchToggle,
.mobileSearchClose {
	display: none;
	flex-shrink: 0;
	align-items: center;
	justify-content: center;
	width: 36px;
	height: 36px;
	border-radius: var(--MI-radius);
	color: var(--MI_THEME-fgTransparentWeak);
	&:hover { background: var(--MI_THEME-panelHighlight); }
	&:focus-visible { outline: 2px solid var(--MI_THEME-focus); outline-offset: 2px; }
}

@container channel-directory (max-width: 600px) {
	.controls { flex: 0 0 auto; flex-wrap: nowrap; width: auto; gap: 6px; margin-inline-start: 0; }
	.search { display: none; }
	.mobileSearchToggle { display: inline-flex; }
	.toolbar .create { display: grid; place-items: center; width: 36px; padding: 0; margin-inline-start: 0; border-radius: var(--MI-radius); }
	.createLabel { display: none; }
	.mobileSearchOpen {
		.mobileSearchToggle,
		.scopeTrigger,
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

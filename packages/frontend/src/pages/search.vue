<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<PageWithHeader v-model:tab="tab" :embedded="mobileLayout" :tabs="headerTabs" hideTitle tabsInline :swipable="true">
	<template #[searchSlot]>
		<MkSearchBar v-model="searchQuery" :class="[$style.searchForm, { [$style.mobileSearch]: mobileLayout }]" iconOnly @search="search"/>
	</template>
	<div class="_pageBody">
		<MkResult v-if="!query.trim()" type="empty" :text="i18n.ts._search.placeholder" page/>
		<KeepAlive :max="prefer.s.numberOfPageCache">
			<Suspense v-if="query.trim() && currentSearchAvailable" :timeout="0">
				<TabPage :key="searchKey" :component="searchComponent" :identity="searchKey" :isSelected="isTabSelected" :pageProps="searchProps"/>
				<template #fallback><div data-content-loading aria-busy="true"></div></template>
			</Suspense>
		</KeepAlive>
		<MkInfo v-if="!currentSearchAvailable" warn>{{ unavailableMessage }}</MkInfo>
	</div>
</PageWithHeader>
</template>

<script lang="ts" setup>
import MkSearchBar from '@/components/MkSearchBar.vue';
import { computed, defineAsyncComponent, inject, KeepAlive, ref, watch } from 'vue';
import type { Ref } from 'vue';
import { i18n } from '@/i18n.js';
import { definePage } from '@/page.js';
import { articlesSearchAvailable, notesSearchAvailable, usersSearchAvailable } from '@/utility/check-permissions.js';
import MkInfo from '@/components/MkInfo.vue';
import { prefer } from '@/preferences.js';
import { TabPage } from '@/composables/use-tab-page.js';
import { useRouter } from '@/router.js';
import { deviceKind } from '@/utility/device-kind.js';

const props = withDefaults(defineProps<{
	query?: string,
	type?: 'article' | 'note' | 'user',
	// For storybook only
	ignoreNotesSearchAvailable?: boolean,
}>(), {
	query: '',
	type: undefined,
	ignoreNotesSearchAvailable: false,
});

const XArticle = defineAsyncComponent(() => import('./search.article.vue'));
const XNote = defineAsyncComponent(() => import('./search.note.vue'));
const XUser = defineAsyncComponent(() => import('./search.user.vue'));

const router = useRouter();
const mobileLayout = inject<Readonly<Ref<boolean>>>('mobileLayout', computed(() => deviceKind === 'smartphone' || window.innerWidth <= 500));
const searchSlot = computed(() => mobileLayout.value ? 'header-after' : 'header-actions');
const searchQuery = ref(props.query);
const tab = computed({
	get: () => props.type === 'note' || props.type === 'user' ? props.type : 'article',
	set: (value: string) => { router.pushByPath(searchPath(value)); },
});
const noteAvailable = computed(() => notesSearchAvailable.value || props.ignoreNotesSearchAvailable);
const currentSearchAvailable = computed(() => tab.value === 'article' ? articlesSearchAvailable.value : tab.value === 'note' ? noteAvailable.value : usersSearchAvailable.value);
const unavailableMessage = computed(() => tab.value === 'article' ? i18n.ts.articlesSearchNotAvailable : tab.value === 'note' ? i18n.ts.notesSearchNotAvailable : i18n.ts.usersSearchNotAvailable);
const searchComponent = computed(() => tab.value === 'article' ? XArticle : tab.value === 'note' ? XNote : XUser);
const searchKey = computed(() => JSON.stringify([tab.value, props.query.trim()]));
const isTabSelected = (identity: string) => identity === searchKey.value;
const searchProps = computed(() => ({ query: props.query }));

watch(() => props.query, value => { searchQuery.value = value; });

function searchPath(type: string, query = props.query): string {
	const params = new URLSearchParams();
	if (query.trim()) params.set('q', query.trim());
	params.set('type', type);
	return `/search?${params.toString()}`;
}

function search() {
	if (searchQuery.value.trim()) router.pushByPath(searchPath(tab.value, searchQuery.value));
}

const headerTabs = computed(() => [{
	key: 'article',
	title: i18n.ts._article.article,
}, {
	key: 'note',
	title: i18n.ts.notes,
}, {
	key: 'user',
	title: i18n.ts.users,
}]);

definePage(() => ({
	title: i18n.ts.search,
	icon: 'ti ti-search',
}));
</script>

<style lang="scss" module>
.searchForm {
	--MI-searchHeight: 32px;
	width: clamp(160px, 24vw, 260px);
	max-width: 100%;
}

.mobileSearch {
	width: auto;
	margin-inline: var(--MI-margin);
	margin-bottom: var(--MI-pageHeaderGap);
}

</style>

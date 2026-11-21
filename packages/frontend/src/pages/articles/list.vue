<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<div ref="root" class="_pageBody _card" :class="[$style.root, { [$style.mobile]: mobileLayout, [$style.home]: showHighlights }]">
	<MkStickyContainer :class="$style.card">
		<template #header>
			<MkPageHeader hideTitle :embedded="mobileLayout" translucentOnScroll :tabs="tabs" :tab="activeTab" :actions="headerActions" @update:tab="setTab">
				<template v-if="tag" #actions><span :class="$style.topic" :title="`#${tag}`">#{{ tag }}</span></template>
			</MkPageHeader>
		</template>
		<div v-if="!recommendations && paginator.queuedAheadItemsCount.value > 0" :class="$style.new">
			<button type="button" class="_button" :class="$style.newButton" @click="showNewArticles"><i class="ti ti-arrow-up" aria-hidden="true"></i> <span aria-live="polite" aria-atomic="true">{{ i18n.tsx._article.showNNewArticles({ n: paginator.queuedAheadItemsCount.value }) }}</span></button>
		</div>
		<MkPagination :paginator="paginator" pageEmpty>
			<template #default>
				<div class="_cardStack">
					<MkResult v-if="articles.length === 0" type="empty" page/>
					<div v-else-if="showHighlights" :class="[$style.highlights, { [$style.fewerHighlights]: articles.length < 3 }]" role="region" :aria-label="i18n.ts.recommended" :tabindex="mobileLayout ? 0 : undefined">
						<MkArticlePreview v-for="(article, index) in articles.slice(0, 3)" :key="article.id" :article="article" :variant="index === 0 || mobileLayout || articles.length < 3 ? 'featured' : 'compact'" @updated="updateArticle" @unavailable="paginator.removeItem(article.id)"/>
					</div>
					<div v-if="articles.length > (showHighlights ? 3 : 0)" :class="$style.list">
						<MkArticlePreview v-for="article in showHighlights ? articles.slice(3) : articles" :key="article.id" :article="article" @updated="updateArticle" @unavailable="paginator.removeItem(article.id)"/>
					</div>
					<MkResult v-if="recommendations?.loadError.value" type="error" :text="recommendations.loadError.value === 'expired' ? i18n.ts.recommendationExpired : undefined">
						<MkButton rounded @click="recommendations.retry()">{{ recommendations.loadError.value === 'expired' ? i18n.ts.reload : i18n.ts.retry }}</MkButton>
					</MkResult>
				</div>
			</template>
		</MkPagination>
	</MkStickyContainer>
</div>
</template>

<script lang="ts" setup>
import { computed, inject, markRaw, onActivated, onDeactivated, ref, useTemplateRef, watch } from 'vue';
import type { Ref } from 'vue';
import type { entities } from 'misskey-js';
import type { PageHeaderItem } from '@/types/page-header.js';
import { useInterval } from '@@/js/use-interval.js';
import { useDocumentVisibility } from '@@/js/use-document-visibility.js';
import { getScrollContainer } from '@@/js/scroll.js';
import MkPagination from '@/components/MkPagination.vue';
import MkArticlePreview from '@/components/MkArticlePreview.vue';
import MkButton from '@/components/MkButton.vue';
import { Paginator } from '@/utility/paginator.js';
import { RecommendationPaginator } from '@/utility/recommendation-paginator.js';
import { instance } from '@/instance.js';
import { $i } from '@/i.js';
import { i18n } from '@/i18n.js';
import { definePage } from '@/page.js';
import { useScrollToTop } from '@/composables/use-scroll-to-top.js';
import { flushArticleEngagement } from '@/composables/use-article-engagement.js';
import { prefer } from '@/preferences.js';
import { deviceKind } from '@/utility/device-kind.js';
import { DI } from '@/di.js';
import { useStream } from '@/stream.js';
import { store } from '@/store.js';
import { useRouter } from '@/router.js';

const props = defineProps<{ categoryId?: string; tag?: string; tab?: string }>();
const router = useRouter();
const mobileLayout = inject<Readonly<Ref<boolean>>>('mobileLayout', computed(() => deviceKind === 'smartphone' || window.innerWidth <= 500));
const activeTab = computed(() => props.tab === 'latest' ? 'latest' : props.tab === 'following' && !props.categoryId && !props.tag && $i ? 'following' : 'recommended');
const showHighlights = computed(() => !props.categoryId && !props.tag && activeTab.value === 'recommended');
const categoryPath = computed(() => props.tag ? `/articles/tag/${encodeURIComponent(props.tag)}` : props.categoryId ? `/articles/category/${encodeURIComponent(props.categoryId)}` : '/');
const tabs = computed(() => [
	{ key: 'recommended', title: i18n.ts.recommended },
	{ key: 'latest', title: i18n.ts._article.latest },
	...(!props.categoryId && !props.tag && $i ? [{ key: 'following', title: i18n.ts._article.following }] : []),
]);
const headerActions = computed<PageHeaderItem[]>(() => !mobileLayout.value || !prefer.s.enablePullToRefresh ? [{
	icon: 'ti ti-refresh', text: i18n.ts.reload,
	loading: paginator.value.fetching.value,
	handler: () => { if (!paginator.value.fetching.value) void paginator.value.reload(); },
}] : []);

function setTab(tab: string) {
	if (tab !== activeTab.value && tabs.value.some(item => item.key === tab)) router.pushByPath(`${categoryPath.value}?tab=${tab}`);
}

const paginators = new Map<string, Paginator<'articles/list'>>();
const paginator = computed(() => {
	const key = JSON.stringify([props.categoryId, props.tag, activeTab.value]);
	let result = paginators.get(key);
	if (!result) {
		result = markRaw(activeTab.value === 'recommended' ? new RecommendationPaginator('articles/list', {
			params: { categoryId: props.categoryId, tag: props.tag, sort: 'recommended' },
			beforeFetch: flushArticleEngagement,
		}) : new Paginator('articles/list', {
			limit: 20,
			params: { categoryId: props.categoryId, tag: props.tag, sort: 'latest', following: activeTab.value === 'following' },
		}));
		paginators.set(key, result);
	}
	return result;
});
const recommendations = computed(() => paginator.value instanceof RecommendationPaginator ? paginator.value : null);
const articles = computed(() => paginator.value.items.value);
const root = useTemplateRef('root');
const scrollContainer = ref<HTMLElement | null>(null);
const resetScroll = useScrollToTop(scrollContainer);
watch(paginator, resetScroll, { flush: 'sync' });
watch(root, (element, _previous, onCleanup) => {
	const container = getScrollContainer(element);
	scrollContainer.value = container;
	if (!container) return;
	container.addEventListener('scroll', releaseNewArticlesAtTop, { passive: true });
	onCleanup(() => container.removeEventListener('scroll', releaseNewArticlesAtTop));
}, { flush: 'post' });

const pageActive = inject(DI.pageActive, ref(true));
const restorePending = inject(DI.routeScrollPending, ref(false));
const activated = ref(true);
const visibility = useDocumentVisibility();
const liveActive = computed(() => pageActive.value && activated.value && !restorePending.value && visibility.value === 'visible');
const pendingCatchUp = new WeakSet<Paginator<'articles/list'>>();
const catchingUp = new WeakSet<Paginator<'articles/list'>>();
const refreshVersions = new WeakMap<Paginator<'articles/list'>, number>();
onActivated(() => { activated.value = true; });
onDeactivated(() => { activated.value = false; });

function releaseNewArticlesAtTop() {
	if (liveActive.value && !recommendations.value && scrollContainer.value && scrollContainer.value.scrollTop <= 1) paginator.value.releaseQueue({ sortById: true });
}

function showNewArticles() {
	if (!liveActive.value || recommendations.value) return;
	paginator.value.releaseQueue({ sortById: true });
	resetScroll();
}

function updateArticle(article: entities.Page) {
	const tag = props.tag?.normalize('NFKC').toLowerCase().trim();
	if ((props.categoryId && article.articleCategoryId !== props.categoryId) || (tag && !article.articleTags?.includes(tag))) {
		paginator.value.removeItem(article.id);
	} else {
		paginator.value.updateItem(article.id, () => article);
	}
}

async function fetchNewArticles() {
	const current = paginator.value;
	if (!liveActive.value || current instanceof RecommendationPaginator || current.error.value) return;
	if (current.fetching.value || current.fetchingNewer.value || catchingUp.has(current)) return;
	catchingUp.add(current);
	const version = refreshVersions.get(current);
	try {
		// 每轮最多四页，剩余缺口及失败请求交给下一轮，避免持续占用连接。
		for (let page = 0; page < 4; page++) {
			pendingCatchUp.delete(current);
			await current.fetchNewer({ toQueue: true });
			if (current.newerError.value || current.fetching.value || refreshVersions.get(current) !== version) {
				pendingCatchUp.add(current);
				return;
			}
			if (!current.canFetchNewer.value && !pendingCatchUp.has(current)) return;
			pendingCatchUp.add(current);
			if (!liveActive.value || paginator.value !== current) return;
		}
	} finally {
		catchingUp.delete(current);
		if (paginator.value === current && !current.fetching.value) releaseNewArticlesAtTop();
	}
}

const pollingInterval = prefer.s.pollingInterval === 1 ? 22500 : prefer.s.pollingInterval === 2 ? 15000 : 10000;
useInterval(() => {
	if (!store.s.realtimeMode || pendingCatchUp.has(paginator.value)) void fetchNewArticles();
}, pollingInterval, { immediate: false, afterMounted: true });

watch([paginator, () => store.s.realtimeMode], ([current, realtime], _previous, onCleanup) => {
	if (!realtime || current instanceof RecommendationPaginator) return;
	const connection = useStream().useChannel('articleTimeline', {
		categoryId: props.categoryId,
		tag: props.tag,
		following: activeTab.value === 'following',
	});
	connection.on('article', article => {
		// 补取结束前不插入推送，避免推进游标而越过断线缺口。
		if (!liveActive.value || current.fetching.value || current.fetchingNewer.value || catchingUp.has(current) || pendingCatchUp.has(current)) {
			pendingCatchUp.add(current);
			return;
		}
		current.enqueue(article, { sortById: true });
		releaseNewArticlesAtTop();
	});
	connection.on('ready', () => {
		pendingCatchUp.add(current);
		void fetchNewArticles();
	});
	onCleanup(() => connection.dispose());
}, { immediate: true });

watch(() => paginator.value.fetching.value, fetching => {
	if (fetching) {
		refreshVersions.set(paginator.value, (refreshVersions.get(paginator.value) ?? 0) + 1);
		pendingCatchUp.add(paginator.value);
		return;
	}
	releaseNewArticlesAtTop();
	if (pendingCatchUp.has(paginator.value)) void fetchNewArticles();
}, { flush: 'sync' });
watch([liveActive, paginator], ([active]) => {
	if (!active) return;
	pendingCatchUp.add(paginator.value);
	releaseNewArticlesAtTop();
	void fetchNewArticles();
}, { flush: 'post' });

definePage(() => ({
	title: props.tag ? `#${props.tag}` : props.categoryId ? instance.articleCategories?.find(category => category.id === props.categoryId)?.name ?? i18n.ts._article.category : i18n.ts.home,
	icon: 'ti ti-home',
}));
</script>

<style lang="scss" module>
.root {
	--MI-stickyTop: calc(var(--MI-articleLayoutHeaderHeight, 0px) - var(--MI-pageScrollReach, 0px));
	box-sizing: border-box;
	border-radius: var(--MI-cardRadius);
	container: articleHome / inline-size;
}

.card {
	background: transparent;
	overflow: visible;
}

.new {
	--gapFill: 0.5px;
	position: sticky;
	top: calc(var(--MI-stickyTop, 0px) - var(--gapFill));
	z-index: 1000;
	height: 0;
	pointer-events: none;
}

.newButton {
	position: relative;
	top: calc(10px + var(--gapFill));
	pointer-events: auto;
	display: block;
	padding: 6px 12px;
	border-radius: 999px;
	width: max-content;
	margin: auto;
	background: var(--MI_THEME-accent);
	color: var(--MI_THEME-fgOnAccent);
	font-size: 90%;

	&:hover {
		background: hsl(from var(--MI_THEME-accent) h s calc(l + 5));
	}

	&:active {
		background: hsl(from var(--MI_THEME-accent) h s calc(l - 5));
	}
}

.root.mobile {
	--MI-pageHeaderRadius: 0px;
	--MI-pageHeaderHeight: var(--MI-mobileTabHeight);
	border-radius: 0;
}

.topic { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: var(--MI_THEME-accent); min-width: 0; max-width: min(30vw, 240px); }

.list {
	overflow: clip;
	border-radius: var(--MI-cardRadius);
	background: var(--MI_THEME-panel);
	> article { border-radius: 0; border-bottom: var(--MI-divider); }
	> article:last-child { border-bottom-color: transparent; }
}

.highlights {
	display: grid;
	grid-template-columns: minmax(0, 1.25fr) minmax(0, 1fr);
	gap: var(--MI-cardGap);

	> :first-child { grid-row: span 2; }

	&.fewerHighlights {
		grid-template-columns: repeat(2, minmax(0, 1fr));
		> :first-child { grid-row: auto; }
		&:has(> :only-child) { grid-template-columns: minmax(0, 1fr); }
	}

	&:focus-visible {
		outline: 2px solid var(--MI_THEME-focus);
		outline-offset: -2px;
	}
}

@container articleHome (max-width: 600px) {
	.highlights:not(.fewerHighlights) {
		grid-template-columns: repeat(2, minmax(0, 1fr));
		> :first-child { grid-column: 1 / -1; grid-row: auto; }
	}
}

@container articleHome (max-width: 480px) {
	.highlights:not(.fewerHighlights) {
		grid-template-columns: minmax(0, 1fr);
	}
}

.mobile.home {
	.list { border-radius: 0; }

	.highlights,
	.highlights.fewerHighlights {
		grid-template-columns: none;
		grid-auto-flow: column;
		grid-auto-columns: 86%;
		gap: var(--MI-cardGap);
		padding: 12px;
		overflow-x: auto;
		overscroll-behavior-x: contain;
		scroll-snap-type: x mandatory;
		scroll-padding-inline: 12px;
		scrollbar-width: none;

		&::-webkit-scrollbar { display: none; }

		> article {
			grid-column: auto;
			grid-row: auto;
			scroll-snap-align: start;
		}

		&:has(> :only-child) { grid-auto-columns: 100%; }
	}
}
</style>

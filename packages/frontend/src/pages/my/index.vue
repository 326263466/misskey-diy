<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<div ref="el" class="_pageLayout" :class="{ _pageLayoutWithSidebar: !narrow }">
	<div v-show="!narrow || currentPage?.route.name == null" class="_pageNavigationViewport">
		<nav class="_pageNavigation _pageNavigationFill" :aria-label="i18n.ts._myCenter.title">
			<div class="_gaps_s">
				<MkSuperMenu :def="menuDef" :grid="narrow" :searchIndex="searchIndex"/>
			</div>
		</nav>
	</div>
	<div v-show="contentVisible" :id="activeSearchGroupAnchorId" class="_pageContent" :class="$style.content">
		<div :id="activeSearchAnchorId" :class="$style.view">
			<NestedRouterView :initialRoute="initialRoute"/>
		</div>
	</div>
</div>
</template>

<script lang="ts" setup>
import { computed, inject, onActivated, onMounted, provide, ref, useTemplateRef, watch } from 'vue';
import type { PageMetadata } from '@/page.js';
import type { SuperMenuDef } from '@/components/MkSuperMenu.vue';
import type { SearchIndexItem } from '@/utility/inapp-search.js';
import MkSuperMenu from '@/components/MkSuperMenu.vue';
import { i18n } from '@/i18n.js';
import { navigationIcons } from '@/navigation-icons.js';
import { definePage, provideMetadataReceiver } from '@/page.js';
import { useRouter } from '@/router.js';
import { DI } from '@/di.js';
import { usePageNavigationNarrow } from '@/composables/use-page-navigation-narrow.js';

const router = useRouter();
const parentPageActive = inject(DI.pageActive, ref(true));
// 导航后异步初始化期间仍保持本布局的路由。
const initialRoute = router.current.route.path === '/my' ? router.current : router.resolve('/my')!;
const el = useTemplateRef('el');
const currentPage = ref(initialRoute.child);
const narrow = usePageNavigationNarrow(el, 800);
const ownsCurrentRoute = computed(() => router.currentRef.value.route.path === initialRoute.route.path);
const contentVisible = computed(() => !(narrow.value && currentPage.value?.route.name == null));
provide(DI.pageActive, computed(() => parentPageActive.value && ownsCurrentRoute.value && contentVisible.value));
const driveBrowsing = computed(() => ['/drive', '/drive/folder/:folder'].includes(currentPage.value?.route.path ?? ''));
provide('pageNavigationNarrow', narrow);
provide('shouldOmitHeaderBackButton', driveBrowsing);
provide('mobilePageBackPath', computed(() => {
	const path = currentPage.value?.route.path ?? '';
	if (path.startsWith('/drive/')) return '/my/drive';
	if (path.startsWith('/products/')) return '/my/products';
	if (path.startsWith('/wallet/')) return '/my/wallet';
	if (path.startsWith('/content/')) return '/my';
	if (path.startsWith('/lists/')) return '/my/lists';
	if (path.startsWith('/antennas/')) return '/my/antennas';
	return '/my/menu';
}));
const childInfo = ref<PageMetadata | null>(null);

const menuDef = computed<SuperMenuDef[]>(() => {
	const active = currentPage.value?.route.name;
	return [{
		items: [
			{ icon: 'ti ti-home', text: i18n.ts.home, to: '/my', active: active === 'home' },
		],
	}, {
		title: i18n.ts._myCenter.points,
		icon: 'ti ti-coins',
		collapsible: true,
		items: [
			{ icon: 'ti ti-wallet', text: i18n.ts._wallet.overview, to: '/my/wallet', active: active === 'wallet' },
			{ icon: 'ti ti-list-details', text: i18n.ts._wallet.transactions, to: '/my/wallet/transactions', active: active === 'transactions' },
			{ icon: navigationIcons.redPacket, text: i18n.ts._redPacket.history, to: '/my/wallet/red-packets', active: active === 'red-packets' },
			{ icon: 'ti ti-arrows-exchange', text: i18n.ts._transfer.history, to: '/my/wallet/transfers', active: active === 'transfers' },
		],
	}, {
		title: i18n.ts._myCenter.trade,
		icon: 'ti ti-building-store',
		collapsible: true,
		items: [
			{ icon: 'ti ti-package', text: i18n.ts._marketplace.myProducts, to: '/my/products', active: active === 'products' },
			{ icon: 'ti ti-plus', text: i18n.ts._marketplace.publishProduct, to: '/my/products/new', active: active === 'products-new' },
			{ icon: 'ti ti-receipt', text: i18n.ts._myCenter.purchases, to: '/my/orders', active: active === 'orders' },
			{ icon: 'ti ti-receipt', text: i18n.ts._marketplace.sales, to: '/my/sales', active: active === 'sales' },
		],
	}, {
		title: i18n.ts._menuGroup.contentManagement,
		icon: 'ti ti-folders',
		collapsible: true,
		items: [
			{ icon: 'ti ti-notes', text: i18n.ts._myCenter.myNotes, to: '/my/content/notes', active: active === 'my-notes' },
			{ icon: 'ti ti-file-description', text: i18n.ts._myCenter.myArticles, to: '/my/content/articles', active: active === 'my-articles' },
			{ icon: 'ti ti-library-photo', text: i18n.ts._myCenter.myGallery, to: '/my/content/gallery', active: active === 'my-gallery' },
			{ icon: 'ti ti-apps', text: i18n.ts._myCenter.myFlashs, to: '/my/content/flashs', active: active === 'my-flashs' },
			{ icon: navigationIcons.drive, text: i18n.ts._myCenter.myDrive, to: '/my/drive', active: active === 'drive' },
			{ icon: 'ti ti-star', text: i18n.ts._myCenter.myFavorites, to: '/my/favorites', active: active === 'favorites' },
			{ icon: 'ti ti-bookmarks', text: i18n.ts._myCenter.myClips, to: '/my/clips', active: active === 'clips' },
			{ icon: 'ti ti-users-group', text: i18n.ts._myCenter.myLists, to: '/my/lists', active: active === 'lists' },
			{ icon: 'ti ti-rss', text: i18n.ts._myCenter.myAntennas, to: '/my/antennas', active: active === 'antennas' },
		],
	}, {
		title: i18n.ts._myCenter.growth,
		icon: 'ti ti-plant-2',
		collapsible: true,
		items: [
			{ icon: 'ti ti-ticket', text: i18n.ts._benefits.title, to: '/my/benefits', active: active === 'benefits' },
			{ icon: 'ti ti-medal', text: i18n.ts._myCenter.myAchievements, to: '/my/achievements', active: active === 'achievements' },
		],
	}];
});

function searchAnchorId(path: string): string {
	return `my-center-${path.replace(/^\/+/, '').replace(/[^a-zA-Z0-9_-]+/g, '-') || 'home'}`;
}

function groupSearchAnchorId(group: SuperMenuDef): string | undefined {
	const firstLink = group.items.find(item => 'to' in item);
	return group.title && firstLink && 'to' in firstLink ? `${searchAnchorId(firstLink.to)}-group` : undefined;
}

// 索引页内已有功能，让功能名称也能找到所属页面。
const searchKeywords = computed<Record<string, string[]>>(() => ({
	'/my': [i18n.ts.account, i18n.ts.name, i18n.ts.username, i18n.ts.registeredDate, i18n.ts.profilePage, i18n.ts._myCenter.dataOverview, i18n.ts.notesCount, i18n.ts._myCenter.publicArticles, i18n.ts._myCenter.articleViews, i18n.ts.followersCount, i18n.ts.statistics, i18n.ts._myCenter.myActivity, i18n.ts.activity, i18n.ts.viewsCount, i18n.ts._dashboard.heatmap, i18n.ts._dashboard.followsAndFollowers],
	'/my/wallet': [i18n.ts._wallet.balance, i18n.ts._wallet.reservedBalance, i18n.ts._wallet.income, i18n.ts._wallet.expense, i18n.ts._wallet.flowTrend, i18n.ts._wallet.balanceTrend, i18n.ts._wallet.recentActivity],
	'/my/wallet/transactions': [i18n.ts._wallet.history, i18n.ts._wallet.income, i18n.ts._wallet.expense, i18n.ts._wallet.columnName, i18n.ts._wallet.columnNumber, i18n.ts._wallet.columnBalance],
	'/my/wallet/red-packets': [i18n.ts._redPacket.luckyPacket, i18n.ts._redPacket.ordinaryPacket, i18n.ts._redPacket.sentShort, i18n.ts._redPacket.receivedShort, i18n.ts._redPacket.viewClaimDetails],
	'/my/wallet/transfers': [i18n.ts._transfer.title, i18n.ts._transfer.received, i18n.ts._transfer.sent, i18n.ts._transfer.accept, i18n.ts._transfer.refund, i18n.ts._transfer.sender, i18n.ts._transfer.recipient],
	'/my/products': [i18n.ts._marketplace.editProduct, i18n.ts._marketplace.onSale, i18n.ts._marketplace.offSale, i18n.ts._marketplace.productName, i18n.ts._marketplace.productPrice],
	'/my/products/new': [i18n.ts._marketplace.productName, i18n.ts._marketplace.productDescription, i18n.ts._marketplace.productPrice, i18n.ts._marketplace.productType, i18n.ts._marketplace.chooseCover, i18n.ts._marketplace.stockLimit],
	'/my/orders': [i18n.ts._marketplace.orderDetails, i18n.ts._marketplace.orderNumber, i18n.ts._marketplace.quantity, i18n.ts._marketplace.redemptionCode],
	'/my/sales': [i18n.ts._marketplace.orderDetails, i18n.ts._marketplace.orderNumber, i18n.ts._marketplace.quantity, i18n.ts._marketplace.seller],
	'/my/content/notes': [i18n.ts.notes, i18n.ts.featured, i18n.ts.withFiles, i18n.ts.reply, i18n.ts.renote],
	'/my/content/articles': [i18n.ts.articlesAndPages, i18n.ts.pages, i18n.ts._myCenter.articleViews, i18n.ts.numberOfLikes, i18n.ts.edit],
	'/my/content/gallery': [i18n.ts.gallery, i18n.ts.withFiles, i18n.ts.numberOfLikes],
	'/my/content/flashs': [i18n.ts.play, i18n.ts.numberOfLikes, i18n.ts.updatedAt],
	'/my/drive': [i18n.ts.drive, i18n.ts.files, i18n.ts.upload, i18n.ts.uploadFromUrl, i18n.ts.folderName, i18n.ts.createFolder],
	'/my/favorites': [i18n.ts.favorites, i18n.ts.noteFavoritesCount, i18n.ts.notes],
	'/my/clips': [i18n.ts.clips, i18n.ts.favorites],
	'/my/lists': [i18n.ts.lists, i18n.ts.manageLists, i18n.ts.createList, i18n.ts.addUser],
	'/my/antennas': [i18n.ts.antennas, i18n.ts.manageAntennas, i18n.ts._antennas.tip],
	'/my/benefits': [i18n.ts._benefits.codeEntry, i18n.ts._benefits.redeem, i18n.ts._benefits.redemptionHistory, i18n.ts._benefits.cardsEarned, i18n.ts._benefits.cardsUsed, i18n.ts._checkin.dailyCheckin],
	'/my/achievements': [i18n.ts.achievements, i18n.ts.details],
}));

const searchIndex = computed<SearchIndexItem[]>(() => {
	const items: SearchIndexItem[] = [];
	for (const group of menuDef.value) {
		const groupId = groupSearchAnchorId(group);
		const firstLink = group.items.find(item => 'to' in item);
		if (groupId && group.title && firstLink && 'to' in firstLink) {
			items.push({
				id: groupId,
				path: firstLink.to,
				label: group.title,
				keywords: [],
				texts: [],
				icon: group.icon,
			});
		}
		for (const item of group.items) {
			if (!('to' in item)) continue;
			items.push({
				id: searchAnchorId(item.to),
				parentId: groupId,
				path: item.to,
				label: item.text,
				keywords: [group.title ?? '', item.to, ...(searchKeywords.value[item.to] ?? [])],
				texts: [],
				icon: item.icon,
			});
		}
	}
	return items;
});

const activeSearchGroupAnchorId = computed(() => {
	const group = menuDef.value.find(item => item.items.some(link => link.active));
	return group ? groupSearchAnchorId(group) : undefined;
});

const activeSearchAnchorId = computed(() => {
	for (const group of menuDef.value) {
		for (const item of group.items) {
			if ('to' in item && item.active) return searchAnchorId(item.to);
		}
	}
	return searchAnchorId('/my');
});

function openDefaultIfNeeded() {
	if (!parentPageActive.value || !ownsCurrentRoute.value) return;
	if (router.current.route.path === '/my' && !narrow.value && router.current.child?.route.path === '/menu') router.replace('/my');
}

onMounted(openDefaultIfNeeded);
onActivated(openDefaultIfNeeded);
watch(narrow, openDefaultIfNeeded);
watch(router.currentRef, resolved => {
	if (resolved.route.path !== '/my') return;
	currentPage.value = resolved.child;
	openDefaultIfNeeded();
});
provideMetadataReceiver(getter => { childInfo.value = getter(); });
definePage(computed(() => ({
	...(childInfo.value ?? { title: i18n.ts._myCenter.title, icon: navigationIcons.creatorCenter }),
	needWideArea: true,
})));
</script>

<style lang="scss" module>
.content {
	display: flex;
	flex-direction: column;
}

.view {
	flex: 0 1 auto;
	min-height: 0;
}
</style>

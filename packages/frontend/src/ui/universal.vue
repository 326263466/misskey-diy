<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<div class="_pageBackdrop" :class="[$style.root, { '_forceShrinkSpacer': deviceKind === 'smartphone', [$style.withRightToolbar]: showFloatingActions }]">
	<XTitlebar v-if="prefer.r.showTitlebar.value" style="flex-shrink: 0;" @contextmenu.stop="onContextmenu"/>

	<div :class="$style.nonTitlebarArea">
		<div :class="[$style.contents, { [$style.mobile]: isMobile, [$style.withGlobalHeader]: isMobile && hasMobileHeader, [$style.withMobileFooter]: isMobile && showMobileFooter }]" @contextmenu.stop="onContextmenu">
			<XHeader v-if="isMobile ? hasMobileHeader : !pageEditor && !isAdminPage" ref="desktopHeader" :class="$style.header" :dockHidden="isMobile || dockHidden" :chatOpen="chatWindowOpen" @openChat="openChatWindow"/>
			<header v-else-if="isMobile && mobileShellHeader" :class="$style.mobilePageHeader">
				<button type="button" class="_button" :class="$style.mobileBack" :aria-label="i18n.ts.goBack" @click="goBackMobile"><i class="ti ti-arrow-left" aria-hidden="true"></i></button>
				<Mfm :text="pageMetadata?.title ?? i18n.ts.details" :plain="true" :nowrap="true" :class="$style.mobilePageTitle"/>
			</header>
			<div :class="$style.notices">
				<XReloadSuggestion v-if="shouldSuggestReload"/>
				<XPreferenceRestore v-if="shouldSuggestRestoreBackup"/>
				<XThemePreviewing v-if="isThemePreviewMode"/>
				<XAnnouncements v-if="$i"/>
				<XStatusBars v-if="$i" :class="{ [$style.statusbars]: isMobile }"/>
			</div>
			<!-- 断点只改变布局，路由视图与其 DOM 祖先始终留在原位。 -->
			<div ref="siteScroll" :class="[$style.viewport, { [$style.siteLayout]: siteLayout }]">
				<div :class="$style.canvas">
					<main :data-mobile-local-header="isMobile && !hasMobileHeader && !mobileShellHeader && !pageEditor && !isChat && !isAdminPage || undefined" :class="[$style.body, { [$style.edgeToEdge]: pageEditor || isChat || isAdminPage }]">
						<div :class="[$style.columns, { [$style.wide]: wide, [$style.singleColumn]: singleColumn, [$style.announcementPage]: announcementPage, [$style.navigationLayout]: navigationLayout, [$style.gameLayout]: gameLayout, [$style.marketplace]: marketplace, [$style.admin]: isAdminPage, [$style.pageEditor]: pageEditor, [$style.detailPage]: detailPage, [$style.noteDetail]: noteDetail, [$style.chat]: isChat, [$style.featureNavigation]: featureNavigation, [$style.notificationNavigation]: isNotificationsPage }]">
							<XDock v-if="!isMobile && !wide && !singleColumn && !detailPage && !isChat && !featureNavigation" ref="desktopDock" :class="$style.dock" :articleCategories="isRoot" data-page-column/>

							<div ref="mainContent" :class="$style.stream">
								<div v-if="articleDetail && detailActionsLoading" :class="$style.detailActionsPlaceholder" aria-hidden="true">
									<span v-for="icon in detailActionIcons" :key="icon"><i :class="icon"></i></span>
								</div>
								<div v-if="articleDetail" :class="$style.detailAuthorPlaceholder" aria-hidden="true" inert>
									<MkUserCardMini v-if="cachedAuthor" :user="cachedAuthor.user" :cachePath="authorPath" :withChart="false" author preview/>
									<div v-else :class="$style.authorSkeleton">
										<div :class="$style.skeletonIdentity"><span></span><span></span></div>
										<div :class="$style.skeletonStats"><span v-for="index in 3" :key="index"></span></div>
									</div>
								</div>
								<StackingRouterView v-if="prefer.s['experimental.stackingRouterView']" :class="[$style.content, $style.stackedContent]" :scrollContainer="siteLayout ? siteScroll : null"/>
								<RouterView v-else :class="$style.content" :scrollContainer="siteLayout ? siteScroll : null"/>
							</div>

							<div v-if="!isMobile && !wide && !singleColumn && !isChat && !detailPage && !isNotificationsPage" :class="$style.sidebar" data-page-column>
								<div ref="pageSidebar" :class="$style.pageSidebar"></div>
								<XAnnouncementCard v-if="isRoot || isTimeline"/>
								<XCheckinCard v-if="isRoot || isTimeline"/>
								<XWidgets/>
							</div>
						</div>
					</main>
					<XSiteFooter v-if="siteLayout" ref="siteFooter"/>
				</div>
			</div>
			<XMobileFooterMenu v-if="isMobile && showMobileFooter" ref="navFooter" v-model:drawerMenuShowing="drawerMenuShowing" v-model:widgetsShowing="widgetsShowing" :openChat="openChatWindow" :chatOpen="chatWindowOpen" :showPost="!isChat && !pageEditor"/>
		</div>
	</div>
	<XFloatingActions v-if="showFloatingActions" :content="siteLayout ? siteScroll : mainContent" :style="{ '--MI-siteFooterHeight': siteFooterHeight + 'px' }"/>
	<XChatWindow v-if="$i && chatWindowCreated" v-model:open="chatWindowOpen" v-model:minimized="chatWindowMinimized" :visible="!pageEditor && !isAdminPage" :top="chatWindowTop" :restoreKey="chatWindowRestoreKey" :path="chatWindowPath" @openFullPage="openChatPage"/>

	<div ref="pageOverlayHost" :class="$style.pageOverlayHost"></div>
	<XCommon v-model:drawerMenuShowing="drawerMenuShowing" v-model:widgetsShowing="widgetsShowing"/>
</div>
</template>

<script lang="ts" setup>
import { defineAsyncComponent, provide, computed, ref, onMounted, onUnmounted, useTemplateRef, watch } from 'vue';
import { isLink } from '@@/js/is-link.js';
import XCommon from './_common_/common.vue';
import XWidgets from './_common_/widgets.vue';
import RouterView from '@/components/global/RouterView.vue';
import MkUserCardMini from '@/components/MkUserCardMini.vue';
import { readAuthorCard } from '@/utility/author-card-cache.js';
import { ABUSE_REPORT_ICON } from '@/utility/abuse-report.js';
import type { PageMetadata } from '@/page.js';
import XMobileFooterMenu from '@/ui/_common_/mobile-footer-menu.vue';
import XTitlebar from '@/ui/_common_/titlebar.vue';
import XHeader from '@/ui/_common_/header.vue';
import XDock from '@/ui/_common_/dock.vue';
import XCheckinCard from '@/ui/_common_/checkin-card.vue';
import XAnnouncementCard from '@/ui/_common_/announcement-card.vue';
import XSiteFooter from '@/ui/_common_/site-footer.vue';
import XFloatingActions from '@/ui/_common_/floating-actions.vue';
import { isPreviewMode as isThemePreviewMode } from '@/theme.js';
import * as os from '@/os.js';
import { i18n } from '@/i18n.js';
import { navigationIcons } from '@/navigation-icons.js';
import { $i } from '@/i.js';
import { provideDocumentMetadata } from '@/page.js';
import { deviceKind } from '@/utility/device-kind.js';
import { miLocalStorage } from '@/local-storage.js';
import { mainRouter } from '@/router.js';
import { prefer } from '@/preferences.js';
import { shouldSuggestRestoreBackup } from '@/preferences/utility.js';
import { DI } from '@/di.js';
import { shouldSuggestReload } from '@/utility/reload-suggest.js';
import { pageColumnSelector } from '@/composables/use-route-scroll-restoration.js';

const XPreferenceRestore = defineAsyncComponent(() => import('@/ui/_common_/PreferenceRestore.vue'));
const XReloadSuggestion = defineAsyncComponent(() => import('@/ui/_common_/ReloadSuggestion.vue'));
const XThemePreviewing = defineAsyncComponent(() => import('@/ui/_common_/ThemePreviewing.vue'));
const XStatusBars = defineAsyncComponent(() => import('@/ui/_common_/statusbars.vue'));
const XAnnouncements = defineAsyncComponent(() => import('@/ui/_common_/announcements.vue'));
const XChatWindow = defineAsyncComponent(() => import('@/ui/_common_/chat-window.vue'));
const MOBILE_THRESHOLD = 500;
const isMobile = ref(deviceKind === 'smartphone' || window.innerWidth <= MOBILE_THRESHOLD);
provide(DI.pageOverlayHost, useTemplateRef<HTMLElement>('pageOverlayHost'));
provide('chatMobileLayout', computed(() => isMobile.value));
provide('mobileLayout', computed(() => isMobile.value));
const desktopDock = useTemplateRef<InstanceType<typeof XDock>>('desktopDock');
const dockCollapsed = ref(true);
watch(desktopDock, (dock, _previous, onCleanup) => {
	const element = dock?.$el as HTMLElement | undefined;
	if (!element) { dockCollapsed.value = true; return; }
	// 直接跟随布局中菜单的实际可见性，字号缩放后不用重复维护折叠阈值。
	const updateVisibility = () => { dockCollapsed.value = element.getBoundingClientRect().width === 0; };
	const observer = new ResizeObserver(updateVisibility);
	observer.observe(element);
	updateVisibility();
	onCleanup(() => observer.disconnect());
}, { flush: 'post' });
const notFound = computed(() => mainRouter.isNotFoundRoute());
const pageEditor = computed(() => !notFound.value && ['/articles/new', '/articles/edit/:articleId'].includes(mainRouter.currentRoute.value.path));
const hasMobileHeader = computed(() => !$i && showMobileFooter.value && mainRouter.currentRoute.value.name !== 'index' && !isAdminPage.value);
provide(DI.hasGlobalSearch, computed(() => isMobile.value ? hasMobileHeader.value : !pageEditor.value && !isAdminPage.value));
const chatWindowCreated = ref(false);
const chatWindowOpen = ref(false);
const chatWindowMinimized = ref(false);
const chatWindowRestoreKey = ref(0);
const chatWindowTop = ref(0);
const chatWindowPath = ref('/chat');
const chatPageReturnPath = ref<string | null>(null);
const chatPageReturnEntryId = ref<string | null>(null);
const desktopHeader = useTemplateRef<InstanceType<typeof XHeader>>('desktopHeader');
watch(desktopHeader, (header, _previous, onCleanup) => {
	const element = header?.$el as HTMLElement | undefined;
	if (!element) { chatWindowTop.value = 0; return; }
	const updateTop = () => { chatWindowTop.value = element.getBoundingClientRect().bottom; };
	const observer = new ResizeObserver(updateTop);
	observer.observe(element);
	updateTop();
	onCleanup(() => observer.disconnect());
}, { flush: 'post' });

function openChatWindow() {
	if (isMobile.value) {
		openChatPage('/chat');
		return;
	}
	if (mainRouter.currentRoute.value.name === 'chat') {
		restoreChatWindow(false);
		return;
	}
	chatWindowPath.value = '/chat';
	chatWindowCreated.value = true;
	chatWindowOpen.value = !chatWindowOpen.value;
	if (chatWindowOpen.value) {
		chatWindowMinimized.value = false;
		chatWindowRestoreKey.value++;
	}
}

function showChatWindow(path: string, minimized = false) {
	chatWindowPath.value = path;
	chatWindowCreated.value = true;
	chatWindowOpen.value = true;
	chatWindowMinimized.value = minimized;
	chatWindowRestoreKey.value++;
}

const isChatPath = (fullPath: string) => fullPath === '/chat' || /^\/chat[/?#]/.test(fullPath);

function openChatPage(path: string) {
	const currentPath = mainRouter.currentRef.value._parsedRoute.fullPath;
	if (!isChatPath(currentPath)) {
		chatPageReturnPath.value = currentPath;
		chatPageReturnEntryId.value = mainRouter.navigationRef.value.entryId;
	}
	// 进入整页后卸载浮窗，避免浮窗和页面同时保留会话订阅与滚动状态。
	chatWindowCreated.value = false;
	chatWindowOpen.value = false;
	chatWindowMinimized.value = false;
	mainRouter.pushByPath(path, 'forcePage');
}

function restoreChatWindow(minimized: boolean) {
	if (isMobile.value) return;
	const currentPath = mainRouter.currentRef.value._parsedRoute.fullPath;
	const targetPath = isChatPath(currentPath) ? currentPath : chatWindowPath.value;
	showChatWindow(targetPath, minimized);
	if (!isChatPath(currentPath)) return;

	const returnEntryId = chatPageReturnEntryId.value;
	const storedReturnPath = chatPageReturnPath.value;
	chatPageReturnEntryId.value = null;
	chatPageReturnPath.value = null;
	const returnEntry = returnEntryId == null
		? null
		: mainRouter.historyRef.value.find(entry => entry.entryId === returnEntryId);
	if (returnEntry) {
		const returnIndex = mainRouter.historyRef.value.indexOf(returnEntry);
		const steps = mainRouter.historyIndexRef.value - returnIndex;
		if (steps > 0) {
			window.history.go(-steps);
			return;
		}
	}
	const returnPath = storedReturnPath && !isChatPath(storedReturnPath) ? storedReturnPath : '/timeline';
	mainRouter.pushByPath(returnPath);
}

provide('chatFullPageControls', {
	minimize: () => restoreChatWindow(true),
	restoreWindow: () => restoreChatWindow(false),
});

// 桌面聊天入口打开浮窗；手机与直接访问聊天地址保留整页路由。
const previousNavHook = mainRouter.navHook;
const chatNavHook: NonNullable<typeof mainRouter.navHook> = (fullPath, flag) => {
	if (isMobile.value || flag === 'forcePage' || mainRouter.currentRoute.value.name === 'chat') return previousNavHook?.(fullPath, flag) ?? false;

	// 编辑页和控制面板隐藏浮窗，交给正常跳转。
	if ($i != null && !pageEditor.value && !isAdminPage.value && isChatPath(fullPath)) {
		showChatWindow(fullPath);
		return true;
	}
	return previousNavHook?.(fullPath, flag) ?? false;
};
mainRouter.navHook = chatNavHook;
onUnmounted(() => { if (mainRouter.navHook === chatNavHook) mainRouter.navHook = previousNavHook; });

const isRoot = computed(() => mainRouter.currentRoute.value.name === 'index');
const isTimeline = computed(() => mainRouter.currentRoute.value.path === '/timeline');
const isChat = computed(() => !notFound.value && mainRouter.currentRoute.value.name === 'chat');
const hideFloatingActions = computed(() => {
	const route = mainRouter.currentRoute.value;
	const path = route.path;

	return route.name === 'user'
		|| path === '/admin' || path.startsWith('/admin/')
		|| path === '/my' || path.startsWith('/my/')
		|| path === '/settings' || path.startsWith('/settings/');
});
const isAdminPage = computed(() => !notFound.value && mainRouter.currentRoute.value.path === '/admin');
watch(isChat, value => {
	if (!value) return;
	chatWindowCreated.value = false;
	chatWindowOpen.value = false;
	chatWindowMinimized.value = false;
}, { flush: 'sync' });
const isNotificationsPage = computed(() => !notFound.value && /^\/my\/notifications(?:\/|$)/.test(mainRouter.currentRef.value._parsedRoute.fullPath.split(/[?#]/)[0]));
// 功能内菜单占用 dock 位置；通知页保持双列，时间线仍使用右侧小组件栏。
const featureNavigation = computed(() => isNotificationsPage.value || isTimeline.value);
const articleDetail = computed(() => mainRouter.currentRoute.value.name === 'article');
const noteDetail = computed(() => mainRouter.currentRoute.value.name === 'note');
// 按实际页面类型区分一级浏览与详情，不把分类和列表标签误当作二级页。
const mobilePageNavigation = computed(() => {
	const resolved = mainRouter.currentRef.value;
	const path = resolved.route.path;
	const childPath = resolved.child?.route.path;
	const param = (name: string) => encodeURIComponent(String(resolved.props.get(name) ?? ''));
	if (path === '/chat') {
		if (childPath?.startsWith('/messages/')) return { back: '/chat', shell: false };
		if (childPath && !['/', '/groups', '/search'].includes(childPath)) return { back: '/chat', shell: false };
		return null;
	}
	if (path === '/my') {
		if (childPath === '/drive' || childPath === '/drive/folder/:folder') return null;
		if (childPath === '/drive/file/:fileId') return { back: '/my/drive', shell: false };
		if (childPath && !['/', '/menu'].includes(childPath)) return { back: '/my/menu', shell: false };
	}
	if (path === '/settings' && childPath && childPath !== '/') return { back: '/settings', shell: false };
	if (resolved.route.name === 'article') return { back: '/', shell: false };
	if (resolved.route.name === 'note') return { back: '/timeline', shell: true };
	if (resolved.route.name === 'user') return { back: '/', shell: false };
	if (path === '/articles/new') return { back: '/', shell: false };
	if (path === '/articles/edit/:articleId') return { back: `/articles/${param('articleId')}`, shell: false };
	if (path === '/products/:productId') return { back: '/shop', shell: true };
	if (path === '/orders/:orderId/result') return { back: '/shop', shell: true };
	if (path === '/gallery/:postId') return { back: '/gallery', shell: true };
	if (['/gallery/:postId/edit', '/gallery/new'].includes(path)) return { back: '/gallery', shell: false };
	if (['/play/:id/edit', '/play/new'].includes(path)) return { back: '/play', shell: false };
	if (path === '/@:username/pages/:pageName(*)') return { back: '/pages', shell: true };
	if (['/pages/new', '/pages/edit/:initPageId'].includes(path)) return { back: '/pages', shell: false };
	if (path === '/channels/:channelId') return { back: '/channels', shell: true };
	if (['/channels/:channelId/edit', '/channels/:channelId/members'].includes(path)) return { back: `/channels/${param('channelId')}`, shell: false };
	if (path === '/channels/new') return { back: '/channels', shell: false };
	if (['/clips/:clipId', '/list/:listId'].includes(path)) return { back: '/', shell: false };
	if (path === '/announcements/:announcementId') return { back: '/announcements', shell: false };
	if (path === '/instance-info/:host') return { back: '/about', shell: false };
	if (path === '/reversi/g/:gameId') return { back: '/reversi', shell: true };
	return null;
});
const mobileShellHeader = computed(() => mobilePageNavigation.value?.shell === true);
const showMobileFooter = computed(() => mobilePageNavigation.value == null && !isAdminPage.value);
provide('mobilePageBackPath', computed(() => mobilePageNavigation.value?.back ?? null));
provide('mobileShellHeader', computed(() => mobileShellHeader.value));
watch([isMobile, showMobileFooter], ([mobile, footer]) => {
	// 底栏卸载后其内部 watch 已停止，由外壳统一清理预留高度。
	window.document.body.style.setProperty('--MI-minBottomSpacing', mobile && footer ? 'var(--MI-minBottomSpacingMobile)' : '0px');
}, { immediate: true, flush: 'sync' });

function goBackMobile() {
	if (mainRouter.canGoBack.value) mainRouter.back();
	else mainRouter.pushByPath(mobilePageNavigation.value?.back ?? '/');
}

// 文章和帖子详情共用“正文 + 右栏”外壳，作者卡和操作占位只属于文章。
const detailPage = computed(() => articleDetail.value || noteDetail.value);
const authorPath = computed(() => mainRouter.currentRef.value._parsedRoute.fullPath.split(/[?#]/)[0].split('/').slice(0, 3).join('/'));
const cachedAuthor = computed(() => readAuthorCard(authorPath.value));
const detailActionsLoading = ref(true);
provide(DI.detailActionsLoading, detailActionsLoading);
watch(authorPath, () => { detailActionsLoading.value = true; }, { flush: 'sync' });
// 与文章页左侧操作栏一一对应；举报项的显示条件和举报按钮相同，加载完成时不会多出或少一个。
const detailActionIcons = computed(() => [
	'ti ti-heart', 'ti ti-message-circle', 'ti ti-star', navigationIcons.share,
	...($i == null || cachedAuthor.value?.user.id !== $i.id ? [ABUSE_REPORT_ICON] : []),
]);
// 编辑页和控制面板提供自己的布局，进入后关闭聊天浮窗。
watch(() => pageEditor.value || isAdminPage.value, value => { if (value) chatWindowOpen.value = false; });
// 返回时堆叠的页面仍保持挂载，所以布局要跟随当前激活的路由
const marketplace = computed(() => ['/shop', '/play'].includes(mainRouter.currentRoute.value.path));
const gameLayout = computed(() => ['/games', '/bubble-game', '/reversi', '/reversi/g/:gameId'].includes(mainRouter.currentRoute.value.path));
const announcementPage = computed(() => ['/announcements', '/announcements/:announcementId'].includes(mainRouter.currentRoute.value.path));
const singleColumn = computed(() => notFound.value || pageEditor.value || announcementPage.value || mainRouter.currentRoute.value.path.startsWith('/products') || /^\/(?:play|gallery|pages|channels)(?:\/|$)/.test(mainRouter.currentRoute.value.path) || [
	'/ads',
	'/membership',
	'/cart',
	'/coupons',
	'/privacy-policy',
	'/terms-of-service',
	'/search',
	'/shop',
	'/orders/:orderId/result',
	'/@:acct',
	'/@:username/pages/:pageName(*)',
	'/community-ranking', '/checkin', '/games',
	'/tags/:tag',
	// 游戏本身占满正文，不需要左侧菜单和右侧小组件
	'/bubble-game', '/reversi', '/reversi/g/:gameId', '/clicker',
].includes(mainRouter.currentRoute.value.path) || /^\/(?:about|api-console|scratchpad|custom-emojis-manager|avatar-decorations|invite)(?:\/|$)/.test(mainRouter.currentRoute.value.path));

// 刷新时按路由确定最终宽度，不等待异步页面和用户资料。
const navigationLayout = computed(() => [
	'/settings', '/admin', '/my', '/@:acct', '/pages', '/gallery',
	'/orders/:orderId/result',
	'/channels', '/channels/:channelId',
	'/gallery/:postId', '/@:username/pages/:pageName(*)', '/tags/:tag',
].includes(mainRouter.currentRoute.value.path));

function onResize() {
	isMobile.value = deviceKind === 'smartphone' || window.innerWidth <= MOBILE_THRESHOLD;
}

onMounted(() => window.addEventListener('resize', onResize));
onUnmounted(() => window.removeEventListener('resize', onResize));

const pageMetadata = ref<null | PageMetadata>(null);
// 在异步页面元数据到达之前，先确定导航页的布局外壳
const wide = computed(() => !singleColumn.value && !detailPage.value && !isChat.value && !featureNavigation.value && (
	['/settings', '/admin', '/my', '/feedback'].includes(mainRouter.currentRoute.value.path) || pageMetadata.value?.needWideArea === true
));
const dockHidden = computed(() => singleColumn.value || detailPage.value || isChat.value || featureNavigation.value || wide.value || dockCollapsed.value);
const widgetsShowing = ref(false);
const mainContent = useTemplateRef('mainContent');
const siteScroll = useTemplateRef('siteScroll');
const siteFooter = useTemplateRef<InstanceType<typeof XSiteFooter>>('siteFooter');
const siteFooterHeight = ref(0);
watch([siteScroll, siteFooter], ([viewport, footer], _, onCleanup) => {
	const element = footer?.$el as HTMLElement | undefined;
	siteFooterHeight.value = element?.offsetHeight ?? 0;
	if (!viewport || !element) return;
	let previousTop = viewport.scrollTop;
	let previousOverlap = 0;
	const updateScroll = () => {
		const footerTop = element.getBoundingClientRect().top;
		const overlap = Math.max(0, viewport.getBoundingClientRect().bottom - footerTop);
		if (overlap !== previousOverlap) {
			viewport.style.setProperty('--MI-siteFooterOverlap', `${overlap}px`);
			previousOverlap = overlap;
		}
		// 当正文滚到页尾，侧栏末项应出现在页脚之前。
		if (viewport.scrollTop > previousTop) {
			for (const column of viewport.querySelectorAll<HTMLElement>(pageColumnSelector)) {
				if (column.closest('[inert], [data-route-active="false"]') || column.scrollHeight <= column.clientHeight) continue;
				const tail = column.scrollHeight - (footerTop - column.getBoundingClientRect().top);
				if (tail > column.scrollTop) column.scrollTop = tail;
			}
		}
		previousTop = viewport.scrollTop;
	};
	const measure = () => {
		siteFooterHeight.value = element.offsetHeight;
		updateScroll();
	};
	const observer = new ResizeObserver(measure);
	for (const el of [viewport, element, element.parentElement!]) observer.observe(el, { box: 'border-box' });
	measure();
	viewport.addEventListener('scroll', updateScroll, { passive: true });
	onCleanup(() => {
		observer.disconnect();
		viewport.removeEventListener('scroll', updateScroll);
		viewport.style.removeProperty('--MI-siteFooterOverlap');
	});
}, { flush: 'post' });
const siteLayout = computed(() => !isMobile.value && !pageEditor.value && !isAdminPage.value && !isChat.value
	&& !gameLayout.value && !['/my', '/settings', '/bubble-game', '/reversi', '/clicker'].includes(mainRouter.currentRoute.value.path));
const showFloatingActions = computed(() => !isMobile.value && !isChat.value && !pageEditor.value && !isAdminPage.value && !hideFloatingActions.value);
const pageSidebar = useTemplateRef('pageSidebar');
const sidebarVisible = ref(false);
provide(DI.pageSidebar, computed(() => sidebarVisible.value ? pageSidebar.value : null));
watch(pageSidebar, (element, _previous, onCleanup) => {
	sidebarVisible.value = false;
	const container = element?.parentElement;
	if (!container) return;
	const updateVisibility = () => { sidebarVisible.value = container.getBoundingClientRect().width > 0; };
	const observer = new ResizeObserver(updateVisibility);
	observer.observe(container);
	updateVisibility();
	onCleanup(() => observer.disconnect());
}, { flush: 'post' });

provide(DI.router, mainRouter);
provideDocumentMetadata(pageMetadata, mainRouter);

const drawerMenuShowing = ref(false);

mainRouter.on('change', () => {
	drawerMenuShowing.value = false;
});

if (window.innerWidth > 1024) {
	const tempUI = miLocalStorage.getItem('ui_temp');
	if (tempUI) {
		miLocalStorage.setItem('ui', tempUI);
		miLocalStorage.removeItem('ui_temp');
		window.location.reload();
	}
}

function onContextmenu(ev: PointerEvent) {
	if (isLink(ev.target as HTMLElement)) return;
	if (['INPUT', 'TEXTAREA', 'IMG', 'VIDEO', 'CANVAS'].includes((ev.target as HTMLElement).tagName) || (ev.target as HTMLElement).attributes.getNamedItem('contenteditable') != null) return;
	if (window.getSelection()?.toString() !== '') return;
	const path = mainRouter.getCurrentFullPath();
	if (isMobile.value) return;
	os.contextMenu([{
		type: 'label',
		text: path,
	}, {
		icon: 'ti ti-window-maximize',
		text: i18n.ts.openInWindow,
		action: () => {
			os.pageWindow(path);
		},
	}], ev);
}

</script>

<style lang="scss" module>
@use '@/styles/layout.scss';

// 容器断点与列宽共用rem基准，字号放大时同步提前收起两侧栏。
$column-gap: layout.$columnGap;
$dock-width: layout.$dockWidth;
$sidebar-width: layout.$sidebarWidth;
// 「中カラムをここまでは詰めてよい」という許容下限。閾値の計算にだけ使う値で、
// .stream に min-width として適用されるわけではない (.stream は min-width: 0)。
// この幅を割るくらいならもう 1 カラム畳む、という判断の境界
$stream-fit-min-3col: 600px;
$stream-fit-min-2col: 520px;

// 畳み方は 2 段階: まず右カラム (widgets)、次に左カラム (dock)。
// 「そのカラム構成と左右余白が同時に収まらなくなる幅」を閾値にする。
// 実数を直書きするとカラム幅を変えたとき追従しないので、必ず幅から計算する。
$sidebar-collapse-threshold: layout.to-rem($dock-width + $column-gap + $stream-fit-min-3col + $column-gap + $sidebar-width - 1px);
$dock-collapse-threshold: layout.to-rem($dock-width + $column-gap + $stream-fit-min-2col - 1px);

.root {
	position: relative;
	height: 100dvh;
	overflow: clip;
	contain: strict;
	display: flex;
	flex-direction: column;
}

.header {
	flex-shrink: 0;
}

.withRightToolbar {
	--MI-rightToolbarSpace: 56px;
}

.viewport,
.canvas {
	display: contents;
}

.viewport.siteLayout {
	--MI-pageColumnEndGap: var(--MI-pageEdgeGap);
	display: block;
	flex: 1;
	min-height: 0;
	overflow-y: auto;
	overscroll-behavior: contain;
	container-type: size;
	scrollbar-width: var(--MI-pageScrollbarWidth, none);

	> .canvas {
		display: flex;
		flex-direction: column;
		min-height: 100%;
	}

	.body {
		flex: 1 0 auto;
	}

	.columns {
		display: grid;
		grid-template-columns: auto minmax(0, 1fr) auto;
		gap: 0;
		height: auto;
		align-items: start;
	}

	.dock { grid-column: 1; margin-inline-end: var(--MI-columnGap); }
	.stream {
		grid-column: 2;
		height: auto;
		padding-bottom: var(--MI-pageEdgeGap);
	}
	.sidebar { grid-column: 3; margin-inline-start: var(--MI-columnGap); }

	.columns.featureNavigation > .stream {
		align-self: stretch;
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		> .content:global(._routeViewport) {
			display: grid;
			grid-template-columns: minmax(0, 1fr);
		}
	}

	.dock,
	.sidebar {
		position: sticky;
		top: 0;
		height: auto;
		padding-bottom: var(--MI-pageEdgeGap);
		// 百分比让网格按完整列高排版；超出当前视口的部分仍可独立滚动。
		max-height: min(100%, calc(100cqh - var(--MI-siteFooterOverlap, 0px)));
	}
}

.pageOverlayHost {
	position: absolute;
	inset: 0;
	z-index: 20;
	pointer-events: none;
}

.notices {
	flex-shrink: 0;
	background: var(--MI_THEME-bg);
}

.body {
	position: relative;
	container: page-layout / inline-size;
	flex: 1;
	min-height: 0;
	padding-inline: max(var(--MI-marginFull), var(--MI-rightToolbarSpace, 0px));
	box-sizing: border-box;
	background: var(--MI-pageViewportBg, var(--MI_THEME-bg));

	&.edgeToEdge {
		padding-inline: 0;
	}
}

.columns {
	--MI-articleCategorySelectorDisplay: none;
	// 顶部间距由外层统一承担，页面壳不再重复添加。
	--MI-pageTopInset: 0px;
	// 屏幕边距只由 body 提供，列和页面壳不再叠加。
	--MI-pageSideInset: 0px;
	display: flex;
	gap: var(--MI-columnGap);
	// 主体按三栏宽度居中
	width: 100%;
	max-width: var(--MI-threeColumnWidth);
	height: 100%;
	margin: 0 auto;
	box-sizing: border-box;
	// 页面距 header 的间距由各列滚动区作为顶部内边距承担：静止时位置不变，滚动内容可以一直到达 header。
	--MI-pageScrollInset: var(--MI-pageEdgeGap);

	&:not(.admin, .pageEditor) {
		--MI-pageStackBodyInset: var(--MI-pageEdgeGap);
	}

	@container page-layout (max-width: #{$dock-collapse-threshold}) {
		--MI-articleCategorySelectorDisplay: block;
	}

	// 右カラムを畳んだ後は残る 2 カラムの自然幅で中央寄せし直す。
	// ここを三栏宽度のままにすると中カラムだけが伸びて間延びする。
	// 左カラムを畳んだ後 (= $dock-collapse-threshold 以下) は viewport 自体が
	// 中カラムより狭いので、追加の上限は不要 (width: 100% が実効上限になる)
	@container page-layout (max-width: #{$sidebar-collapse-threshold}) {
		max-width: calc(var(--MI-dockWidth) + var(--MI-columnGap) + var(--MI-streamWidth));
	}

	&.chat {
		--MI-pageViewportBg: var(--MI_THEME-bg);
		// 聊天是持续工作的应用界面，铺满视口，避免外层卡片边界与圆角。
		max-width: none;
		padding-inline: 0;
		gap: 0;
	}

	&.admin {
		--MI-pageScrollInset: 0px;
	}

	// 控制台等宽版页面不保留首页的列间距。
	&.wide {
		max-width: none;
		gap: 0;
	}

	// 反馈等普通宽版页面没有双列外壳，在此限定宽度。
	&.wide:not(.navigationLayout) {
		max-width: var(--MI-pageWidth);
	}

	&.singleColumn {
		max-width: var(--MI-pageWidth);
	}

	&.announcementPage {
		--MI-pageWidth: #{layout.to-rem(800px)};
	}

	&.navigationLayout,
	&.gameLayout {
		--MI-pageWidth: var(--MI-navigationPageWidth);
		max-width: var(--MI-pageWidth);
	}

	&.wide.navigationLayout {
		max-width: none;
	}

	&.marketplace {
		--MI-pageWidth: var(--MI-navigationPageWidth);
		max-width: var(--MI-pageWidth);
	}

	&.pageEditor {
		--MI-pageViewportBg: var(--MI_THEME-bg);
		--MI-pageScrollInset: 0px;
		max-width: none;
	}

	// 详情页“正文 + 右栏”的列宽变量，文章和帖子详情各自引用，右栏内容由页面决定。
	&.detailPage {
		--MI-detailColumns: minmax(0, 1fr) var(--MI-sidebarWidth);
		--MI-detailColumnGap: var(--MI-columnGap);
		--MI-detailSidebarDisplay: flex;

		@container page-layout (max-width: #{$sidebar-collapse-threshold}) {
			--MI-detailColumns: minmax(0, 1fr);
			--MI-detailSidebarDisplay: none;
		}
	}

	// 帖子详情是双列页，总宽取全局双列宽度；文章详情保持三栏宽度。
	&.noteDetail {
		--MI-pageWidth: var(--MI-navigationPageWidth);
		max-width: var(--MI-pageWidth);
	}

	&.featureNavigation {
		--MI-pageNavigationWidth: var(--MI-dockWidth);

		// 菜单与正文的间距取三栏列间距，正文才能和首页中栏对齐，切换时不横向跳动
		:global(._pageLayoutWithSidebar) {
			column-gap: var(--MI-columnGap);
		}
	}

	&.notificationNavigation {
		max-width: var(--MI-navigationPageWidth);
	}
}

// 左右两栏自身就是滚动区，间距放在内边距里。
.columns > .dock,
.columns > .sidebar {
	padding-top: var(--MI-pageScrollInset);
	scroll-padding-top: var(--MI-pageScrollInset);
}

// 左栏固定宽度
.dock {
	width: var(--MI-dockWidth);
	flex-shrink: 0;
	height: 100%;
	box-sizing: border-box;

	// 左カラムは最後まで残す (2 段目でようやく畳む)
	@container page-layout (max-width: #{$dock-collapse-threshold}) {
		display: none;
	}
}

.wide .dock {
	display: none;
}

// 中栏名义宽度见 layout.$streamWidth，窄于三栏宽度时不出现横向滚动，改用 flex 伸缩
.stream {
	position: relative;
	container-type: inline-size;
	flex: 1;
	min-width: 0;
	height: 100%;
}

.detailActionsPlaceholder {
	display: none;
	position: absolute;
	z-index: 1;
	top: calc(var(--MI-pageScrollInset) + 48px);
	left: 8px;
	flex-direction: column;
	gap: 20px;
	pointer-events: none;
	> span { display: grid; place-items: center; width: 48px; height: 48px; border-radius: 50%; background: var(--MI_THEME-panel); color: var(--MI_THEME-fgTransparentWeak); font-size: 20px; line-height: 1; }
}
@container (min-width: 700px) { .detailActionsPlaceholder { display: flex; } }
.stream:has([data-detail-actions="true"]) > .detailActionsPlaceholder { display: none; }

.detailAuthorPlaceholder {
	position: absolute;
	z-index: 1;
	top: var(--MI-pageScrollInset);
	inset-inline-end: 0;
	width: var(--MI-sidebarWidth);
	pointer-events: none;

	@container page-layout (max-width: #{$sidebar-collapse-threshold}) { display: none; }
}
.stream:has([data-article-sidebar="true"]) > .detailAuthorPlaceholder { display: none; }

// 后台自行管理工具栏和内容内边距，普通页面共用卡片与滚动延伸规则。
.contents:not(.mobile) .columns:not(.admin) > .stream > .content {
	--MI-pageHeaderBg: var(--MI_THEME-panel);
	--MI-pageHeaderRadius: var(--MI-cardRadius);
	--MI-pageHeaderBorder: none;
	--MI-pageHeaderOverflow: clip;
}

.contents:not(.mobile) .columns:not(.admin) > .stream :global(._routeViewport) {
	@include layout.routeViewport;
}

.contents:not(.mobile) .viewport:not(.siteLayout) .columns:not(.admin, .pageEditor) > .stream :global(._routeViewport) {
	@include layout.pageRouteEdges;
}

.contents .siteLayout .columns > .stream {
	> .content:global(._routeViewport),
	> .stackedContent :global(._routeViewport[data-page-path]) {
		// 正文列已留出页脚间距，路由内的页面不再重复添加。
		--MI-pageBottomInset: 0px;
		--MI-pageScrollReach: 0px;
		padding-top: var(--MI-pageScrollInset);
		height: auto;
		contain: none !important;
		container-type: inline-size;
		overflow: visible;
	}
}

// 前台内容列隐藏滚动条，控制面板在自己的布局中启用。
.columns > .stream {
	:global(._pageContainer),
	:global(._pageScrollable),
	:global(._pageScrollableReversed) {
		scrollbar-width: var(--MI-pageScrollbarWidth, none);
	}
}

.pageSidebar:not(:empty) {
	margin-bottom: var(--MI-cardGap);
}

// 异步文章组件挂载前先显示公开作者缓存，页面内的同宽卡片接管后隐藏。
.authorSkeleton { height: 186px; overflow: clip; border-radius: var(--MI-cardRadius); background: var(--MI_THEME-panel); }
.skeletonIdentity {
	display: flex; align-items: flex-end; gap: 10px; height: 92px; padding: 0 16px 8px; background: var(--MI-userBannerBg);
	> span { width: 48px; height: 48px; border-radius: 50%; background: var(--MI_THEME-panel); opacity: .4; }
	> span + span { width: 108px; height: 26px; border-radius: var(--MI-cardRadius); }
}
.skeletonStats { display: flex; justify-content: space-around; align-items: center; height: 94px; }
.skeletonStats > span { width: 36px; height: 28px; border-radius: var(--MI-cardRadius); background: var(--MI_THEME-panelHighlight); }

.sidebar {
	width: var(--MI-sidebarWidth);
	flex-shrink: 0;
	height: 100%;
	box-sizing: border-box;
	overflow-y: auto;
	overscroll-behavior: contain;
	padding-bottom: calc(var(--MI-pageEdgeGap) + env(safe-area-inset-bottom, 0px));

	// 保留滚动能力，仅隐藏滚动条
	// (宣言はネストされたルールより前に置く。Dart Sass 1.77+ の mixed-decls 警告対象になる)
	scrollbar-width: none;

	&::-webkit-scrollbar {
		display: none;
	}

	// 幅が足りなくなったら右カラムから先に畳む (左カラムのナビは残す)
	@container page-layout (max-width: #{$sidebar-collapse-threshold}) {
		display: none;
	}
}

.sidebar > :global(._card) {
	margin-bottom: var(--MI-cardGap);
}

.nonTitlebarArea {
	display: flex;
	flex: 1;
	min-width: 0;
	min-height: 0;
}

.contents {
	position: relative;
	display: flex;
	flex-direction: column;
	flex: 1;
	height: 100%;
	min-width: 0;
	min-height: 0;
	box-sizing: border-box;

	&.mobile {
		--MI-pageHeaderHeight: var(--MI-mobileHeaderHeight);
		--MI-pageHeaderThinHeight: var(--MI-mobileHeaderHeight);
		--MI-pageTabHeight: var(--MI-mobileTabHeight);
		--MI-tabHeight: var(--MI-mobileTabHeight);
		--MI-headerActionSize: var(--MI-mobileTouchTarget);
		--MI-navigationBarHeight: var(--MI-mobileHeaderHeight);
		--MI-chatHeaderHeight: var(--MI-mobileHeaderHeight);
		--MI-chatHeaderActionSize: var(--MI-mobileTouchTarget);
		--MI-chatPlainActionSize: var(--MI-mobileTouchTarget);
		--MI-globalHeaderHeight: var(--MI-mobileHeaderHeight);
		--MI-globalHeaderControlHeight: var(--MI-mobileTouchTarget);
		--MI-pageHeaderBg: var(--MI_THEME-panel);
		--MI-pageHeaderBgOpacity: 1;
		--MI-pageHeaderRadius: 0px;
		--MI-pageHeaderGap: 0px;
		--MI-pageTopInset: 0px;
		--MI-pageSideInset: 0px;
		--MI-pageBottomInset: 0px;
		--MI-pageScrollbarGutter: auto;
		padding-top: env(safe-area-inset-top, 0px);

		> .viewport > .canvas > .body {
			padding-inline: 0;

			> .columns {
				--MI-pageScrollInset: 0px;
				max-width: none;
				gap: 0;
				border-top: none;

				&:not(.admin, .pageEditor, .chat) {
					--MI-pageScrollInset: var(--MI-pageEdgeGap);
					--MI-pageStackBodyInset: var(--MI-pageEdgeGap);

					> .stream :global(._routeViewport) {
						@include layout.routeViewport;
						@include layout.pageRouteEdges;
						--MI-pageScrollEndReach: calc(var(--MI-mobileFooterTopOffset, env(safe-area-inset-bottom, 0px)) + var(--MI-pageEdgeGap));

						// 发帖栏位于路由末尾；其下到导航栏的距离已经留在滚动区内。
						:global(._postFooter) { padding-bottom: 0; }
					}
				}
			}
		}

		.detailActionsPlaceholder,
		.detailAuthorPlaceholder {
			display: none;
		}
	}

	&.withGlobalHeader {
		background: var(--MI-pageViewportBg, var(--MI_THEME-bg));
	}

	> :not(.viewport) {
		flex-shrink: 0;
	}
}

.withMobileFooter {
	--MI-mobileFooterTopOffset: calc(var(--MI-minBottomSpacingMobile) - var(--MI-mobileFooterInset));
}

// 无站点顶栏或返回栏时，页面自己的第一个标题靠顶，间距随其下方的内容滚走。
[data-mobile-local-header] {
	--MI-mobileLocalHeaderGap: var(--MI-pageEdgeGap);

	[data-page-header-frame] { --MI-pageHeaderGap: 0px; }
}

.mobile .columns.chat {
	--MI-mobileChatEdgeGap: var(--MI-pageEdgeGap);
	--MI-mobileChatListEndGap: calc(var(--MI-mobileFooterTopOffset, env(safe-area-inset-bottom, 0px)) + var(--MI-pageEdgeGap));
}

.mobilePageHeader {
	display: flex;
	align-items: center;
	gap: 8px;
	min-width: 0;
	min-height: var(--MI-navigationBarHeight);
	box-sizing: border-box;
	padding: 0 max(8px, env(safe-area-inset-right, 0px)) 0 max(8px, env(safe-area-inset-left, 0px));
	border-bottom: var(--MI-divider);
	background: var(--MI_THEME-panel);
}

.mobileBack {
	display: grid;
	flex: 0 0 var(--MI-mobileTouchTarget);
	place-items: center;
	width: var(--MI-mobileTouchTarget);
	height: var(--MI-mobileTouchTarget);
	border-radius: 8px;
	font-size: 18px;
	&:focus-visible { outline: 2px solid var(--MI_THEME-focus); outline-offset: -2px; }
}

.mobilePageTitle {
	min-width: 0;
	overflow: hidden;
	text-overflow: ellipsis;
	white-space: nowrap;
	font-weight: 600;
}

.statusbars {
	position: sticky;
	top: 0;
	left: 0;
}
</style>

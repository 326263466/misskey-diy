<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<div ref="headerRoot" :class="$style.root">
	<div ref="headerInner" :class="$style.inner">
		<button class="_button" :class="$style.logo" :aria-label="instance.name ?? i18n.ts.instance" @click="goHome" @contextmenu.prevent.stop>
			<img :src="instance.iconUrl || '/favicon.ico'" width="40" height="40" alt="" :class="$style.logoIcon"/>
			<span :class="$style.logoText">{{ instance.name ?? i18n.ts.instance }}</span>
		</button>

		<nav :class="$style.nav" :aria-label="i18n.ts.navbar">
			<div :class="$style.navLinks">
				<MkA :class="$style.navItem" :activeClass="$style.navItemActive" to="/" exact>
					<i :class="[navigationIcons.home, $style.navIcon]" aria-hidden="true"></i>
					<span>{{ i18n.ts.home }}</span>
				</MkA>
				<MkA :class="$style.navItem" :activeClass="$style.navItemActive" to="/timeline">
					<i :class="[navigationIcons.timeline, $style.navIcon]" aria-hidden="true"></i>
					<span>{{ i18n.ts.timeline }}</span>
				</MkA>
				<template v-for="item in navItems" :key="item">
					<MkA
						v-if="navbarItemDef[item] != null && navbarItemDef[item].to != null && unref(navbarItemDef[item].show) !== false"
						:class="[$style.navItem, $style.primaryNavItem]"
						:activeClass="$style.navItemActive"
						:to="navbarItemDef[item].to"
					>
						<i :class="[navbarItemDef[item].icon, $style.navIcon]" aria-hidden="true"></i>
						<span>{{ navbarItemDef[item].title }}</span>
						<span v-if="navbarItemDef[item].indicated" :class="$style.navItemIndicator" class="_blink"><i class="_indicatorCircle"></i></span>
					</MkA>
				</template>
			</div>
			<button type="button" class="_button" :class="$style.navItem" :aria-label="i18n.ts.more" aria-haspopup="dialog" @click="more">
				<span>{{ i18n.ts.more }}</span>
				<i class="ti ti-chevron-down" :class="[$style.navMoreCaret, { [$style.postCaretOpen]: moreMenuShowing }]" aria-hidden="true"></i>
				<span v-if="otherNavItemIndicated" :class="$style.navItemIndicator" class="_blink"><i class="_indicatorCircle"></i></span>
			</button>
		</nav>

		<div :class="$style.right">
			<div ref="searchRoot" :class="[$style.searchRoot, { [$style.searchAnimated]: prefer.s.animation }]" @focusout="onSearchFocusOut" @keydown="onSearchKeydown">
				<button ref="compactSearchButton" v-tooltip="i18n.ts.search" type="button" class="_button _iconButton" :class="$style.compactSearch" :aria-label="i18n.ts.search" :aria-controls="searchId" :aria-expanded="searchExpanded" @click="toggleSearch">
					<i :class="navigationIcons.search" aria-hidden="true"></i>
				</button>
				<form :id="searchId" :class="[$style.search, { [$style.searchExpanded]: searchExpanded }]" role="search" @submit.prevent="search">
					<button ref="searchTypeButton" type="button" class="_button" :class="$style.searchType" :aria-label="`${i18n.ts.search}: ${searchTypeLabel}`" aria-haspopup="menu" :aria-expanded="searchTypeMenuShowing" @click="openSearchTypeMenu">
						<span>{{ searchTypeLabel }}</span>
						<i class="ti ti-chevron-down" aria-hidden="true"></i>
					</button>
					<input
						ref="searchInput"
						v-model="searchQuery"
						:class="$style.searchText"
						type="search"
						enterkeyhint="search"
						:placeholder="i18n.ts.search"
						:aria-label="i18n.ts.search"
						aria-keyshortcuts="Control+k Meta+k"
						@keydown.enter="onSearchEnter"
					>
					<button v-tooltip="i18n.ts.search" type="submit" class="_button _iconButton" :class="$style.searchIcon" :aria-label="i18n.ts.search" :disabled="searchQuery.trim() === ''" @mousedown.prevent>
						<i :class="navigationIcons.search" aria-hidden="true"></i>
					</button>
				</form>
			</div>

			<div v-if="$i" :class="$style.post">
				<MkA to="/my" class="_button" :class="$style.postMain">
					<span>{{ i18n.ts._postForm.creatorCenter }}</span>
				</MkA>
				<button
					v-tooltip="i18n.ts.publish"
					type="button"
					class="_button"
					:class="$style.postCaret"
					data-testid="open-publish-menu"
					:aria-label="i18n.ts.publish"
					aria-haspopup="menu"
					:aria-expanded="publishMenuShowing"
					@click="openPublishMenu"
				>
					<span :class="$style.compactPublish">{{ i18n.ts.publish }}</span>
					<i class="ti ti-chevron-down" :class="[$style.postCaretIcon, { [$style.postCaretOpen]: publishMenuShowing }]" aria-hidden="true"></i>
				</button>
			</div>

			<MkA v-if="$i != null" v-tooltip="i18n.ts.notifications" class="_button" :class="$style.iconButton" :activeClass="$style.iconButtonActive" :aria-label="i18n.ts.notifications" to="/my/notifications">
				<span :class="$style.notificationIcon">
					<i :class="navigationIcons.notifications" aria-hidden="true"></i>
				<span v-if="$i.hasUnreadNotification" :class="$style.notificationIndicator">
					<span class="_indicateCounter" :class="$style.iconButtonCounter">{{ $i.unreadNotificationsCount > 99 ? '99+' : $i.unreadNotificationsCount }}</span>
				</span>
				<span v-else-if="$i.hasUnreadAnnouncement" class="_indicatorCircle" :class="$style.notificationDot" role="img" :aria-label="i18n.ts.youHaveUnreadAnnouncements"></span>
			</span>
			</MkA>

			<button v-if="$i != null && $i.policies.chatAvailability !== 'unavailable'" v-tooltip="i18n.ts.chat" type="button" class="_button" :class="[$style.iconButton, { [$style.iconButtonActive]: chatOpen }]" :aria-label="i18n.ts.chat" :aria-expanded="chatOpen" @click="emit('openChat')">
				<span ref="chatIcon" :class="$style.notificationIcon">
					<i :class="navigationIcons.chat" aria-hidden="true"></i>
					<span v-if="$i.hasUnreadChatMessages" class="_indicatorCircle" :class="$style.notificationDot" aria-hidden="true"></span>
				</span>
			</button>

			<button v-if="$i != null" v-tooltip="accountTooltip" type="button" class="_button" :class="$style.account" :aria-label="`${i18n.ts.account}: @${$i.username}`" aria-haspopup="menu" :aria-expanded="accountMenuShowing" @click="openAccountMenu" @contextmenu.stop="openAccountLinkMenu">
				<MkAvatar :user="$i" :class="$style.avatar" title="" indicator :indicatorTooltip="false"/>
			</button>
			<div v-else :class="$style.guestActions">
				<button type="button" class="_button" :class="$style.guestButton" @click="signin">{{ i18n.ts.login }}</button>
				<button type="button" class="_button" :class="[$style.guestButton, $style.signup]" :title="instance.disableRegistration ? i18n.ts.invitationRequiredToRegister : i18n.ts.signup" @click="signup">{{ i18n.ts.signup }}</button>
			</div>
		</div>
	</div>
</div>
</template>

<script lang="ts" setup>
import { computed, nextTick, onBeforeUnmount, onMounted, ref, unref, useId, useTemplateRef, watch } from 'vue';
import type { Ref } from 'vue';
import { launchPadExcludedItems, navbarItemDef, primaryNavItems } from '@/navbar.js';
import { navigationIcons } from '@/navigation-icons.js';
import { instance } from '@/instance.js';
import { i18n } from '@/i18n.js';
import { $i } from '@/i.js';
import * as os from '@/os.js';
import { getAccountMenu } from '@/accounts.js';
import { getLinkMenu } from '@/components/global/MkA.vue';
import { userName, userPage } from '@@/js/user.js';
import { prefer } from '@/preferences.js';
import MkLaunchPad from '@/components/MkLaunchPad.vue';
import { getHTMLElementOrNull } from '@/utility/get-dom-node-or-null.js';
import { useRouter } from '@/router.js';
import { pleaseLogin } from '@/utility/please-login.js';
import { useGlobalEvent } from '@/events.js';
import { nudgeChatEntry } from '@/utility/chat-conversations.js';

type SearchType = 'article' | 'note' | 'user';

const props = defineProps<{
	dockHidden?: boolean;
	chatOpen?: boolean;
}>();

const emit = defineEmits<{
	(ev: 'openChat'): void;
}>();

const router = useRouter();
const headerRoot = useTemplateRef<HTMLElement>('headerRoot');
const headerInner = useTemplateRef<HTMLElement>('headerInner');
let headerResizeObserver: ResizeObserver | null = null;
const chatIcon = useTemplateRef('chatIcon');
useGlobalEvent('chatPoked', () => nudgeChatEntry(chatIcon.value));
const accountTooltip = computed(() => $i != null ? userName($i) : '');
const accountMenuShowing = ref(false);
let accountMenuBusy = false;
let accountMenuCloseRequested: Ref<boolean> | null = null;
let publishMenuCloseRequested: Ref<boolean> | null = null;
const searchRoot = useTemplateRef('searchRoot');
const compactSearchButton = useTemplateRef('compactSearchButton');
const searchTypeButton = useTemplateRef('searchTypeButton');
const searchInput = useTemplateRef<HTMLInputElement>('searchInput');
const searchQuery = ref('');
const searchType = ref<SearchType>('article');
const searchExpanded = ref(false);
const searchTypeMenuShowing = ref(false);
let searchTypeMenuCloseRequested: Ref<boolean> | null = null;
const searchId = useId();

const searchTypeOptions: { type: SearchType; text: string }[] = [
	{ type: 'article', text: i18n.ts._article.article },
	{ type: 'note', text: i18n.ts.notes },
	{ type: 'user', text: i18n.ts.users },
];
const searchTypeLabel = computed(() => searchTypeOptions.find(option => option.type === searchType.value)?.text ?? i18n.ts._article.article);

function openSearchTypeMenu() {
	if (searchTypeMenuShowing.value) return;
	const closeRequested = ref(false);
	searchTypeMenuCloseRequested = closeRequested;
	searchTypeMenuShowing.value = true;
	void os.popupMenu(searchTypeOptions.map(option => ({
		text: option.text,
		action: () => selectSearchType(option.type),
	})), searchTypeButton.value, {
		placement: 'bottom',
		anchorAlign: 'start',
		closeRequested,
		onClosed: () => {
			searchTypeButton.value?.focus({ preventScroll: true });
			searchTypeMenuShowing.value = false;
			searchTypeMenuCloseRequested = null;
		},
	});
}

function selectSearchType(type: SearchType) {
	searchType.value = type;
}

function signin() {
	void pleaseLogin({ message: '' });
}

async function signup() {
	const { dispose } = await os.popupAsyncWithDialog(import('@/components/MkSignupDialog.vue').then(x => x.default), {
		autoSet: true,
	}, {
		closed: () => dispose(),
	});
}

async function openSearch() {
	searchExpanded.value = true;
	await nextTick();
	searchInput.value?.focus();
	searchInput.value?.select();
}

function toggleSearch() {
	if (searchExpanded.value) searchExpanded.value = false;
	else void openSearch();
}

function searchHotkey(event: KeyboardEvent) {
	if (event.defaultPrevented || event.isComposing || event.key.toLowerCase() !== 'k' || (!event.ctrlKey && !event.metaKey) || event.altKey || event.shiftKey) return;
	event.preventDefault();
	if (!event.repeat) void openSearch();
}

function onSearchEnter(event: KeyboardEvent) {
	if (event.isComposing || event.keyCode === 229) {
		event.preventDefault();
		event.stopPropagation();
	}
}

function onSearchKeydown(event: KeyboardEvent) {
	if (event.key !== 'Escape' || event.isComposing || !searchExpanded.value) return;
	event.preventDefault();
	event.stopPropagation();
	searchExpanded.value = false;
	if (compactSearchButton.value?.offsetParent != null) compactSearchButton.value.focus();
}

function onSearchOutsidePointer(event: PointerEvent) {
	if (searchTypeMenuShowing.value) return;
	if (!searchRoot.value?.contains(event.target as Node)) searchExpanded.value = false;
}

function onSearchFocusOut(event: FocusEvent) {
	if (searchTypeMenuShowing.value) return;
	if (!searchRoot.value?.contains(event.relatedTarget as Node | null)) searchExpanded.value = false;
}

onMounted(() => {
	window.document.addEventListener('keydown', searchHotkey, { passive: false });
	window.document.addEventListener('pointerdown', onSearchOutsidePointer);
	syncHeaderLayout();
	if (headerRoot.value != null) {
		headerResizeObserver = new ResizeObserver(syncHeaderLayout);
		headerResizeObserver.observe(headerRoot.value);
	}
});
onBeforeUnmount(() => {
	if (accountMenuCloseRequested) accountMenuCloseRequested.value = true;
	if (publishMenuCloseRequested) publishMenuCloseRequested.value = true;
	if (searchTypeMenuCloseRequested) searchTypeMenuCloseRequested.value = true;
	accountMenuShowing.value = false;
	publishMenuShowing.value = false;
	window.document.removeEventListener('keydown', searchHotkey);
	window.document.removeEventListener('pointerdown', onSearchOutsidePointer);
	headerResizeObserver?.disconnect();
	headerResizeObserver = null;
});

function goHome() {
	router.pushByPath('/');
}

function search() {
	const query = searchQuery.value.trim();
	if (query === '') return;
	const params = new URLSearchParams({ q: query, type: searchType.value });
	const focused = window.document.activeElement;
	if (focused instanceof HTMLElement && searchRoot.value?.contains(focused)) focused.blur();
	router.pushByPath(`/search?${params.toString()}`);
	searchQuery.value = '';
	searchType.value = 'article';
	searchExpanded.value = false;
}

const compactNavigation = ref(false);
const compactControls = ref(false);

function syncHeaderLayout() {
	if (headerInner.value == null) return;
	const style = window.getComputedStyle(headerInner.value);
	const navigation = style.getPropertyValue('--headerCompactNavigation').trim() === '1';
	const controls = style.getPropertyValue('--headerCompactControls').trim() === '1';
	if (compactNavigation.value === navigation && compactControls.value === controls) return;
	compactNavigation.value = navigation;
	compactControls.value = controls;
	if (publishMenuCloseRequested) publishMenuCloseRequested.value = true;
}

const navItems = computed(() => compactNavigation.value ? [] : primaryNavItems);
const fixedDockItems = ['games', 'communityRanking'] as const;
// 登录后公告归入通知中心，由铃铛入口提供。
const headerItems = computed(() => ['notifications', 'chat', 'search', ...($i != null ? ['announcements'] : []), ...navItems.value]);
// 首页左侧显示文章分类而不是菜单，此时菜单项需要在“更多”中提供。
const dockShowsMenu = computed(() => !props.dockHidden && router.currentRoute.value.name !== 'index');
// 左侧菜单始终排除顶部主要板块；折叠后必须在“更多”中恢复这些入口。
// “关于”由右下角悬浮按钮提供；聊天页没有悬浮按钮，仍在“更多”中保留。
const excludedMoreItems = computed(() => new Set([
	...headerItems.value,
	'lookup', 'ui',
	...(router.currentRoute.value.name !== 'chat' ? ['about'] : []),
	...launchPadExcludedItems,
	...(dockShowsMenu.value ? [
		...prefer.r.menu.value.filter(item => item !== 'checkin' && !primaryNavItems.includes(item)),
		...fixedDockItems,
	] : []),
]));

const otherNavItemIndicated = computed<boolean>(() => {
	for (const def in navbarItemDef) {
		// 已经在顶部导航或左侧 dock 展示的项目，不应再次让“更多”闪烁提示。
		if (excludedMoreItems.value.has(def)) continue;
		if (unref(navbarItemDef[def].indicated)) return true;
	}
	return false;
});

function more(ev: MouseEvent) {
	const target = getHTMLElementOrNull(ev.currentTarget ?? ev.target);
	if (target == null) return;
	syncHeaderLayout();
	moreMenuShowing.value = true;

	const { dispose } = os.popup(MkLaunchPad, {
		anchorElement: target,
		anchor: { x: 'center', y: 'bottom' },
		excludedItems: [...excludedMoreItems.value],
		includeMenuItems: true,
		preferredOrder: compactNavigation.value ? primaryNavItems : [],
	}, {
		closed: () => {
			dispose();
			moreMenuShowing.value = false;
		},
	});
}

const moreMenuShowing = ref(false);

const publishMenuShowing = ref(false);

function openPublishMenu(ev: PointerEvent) {
	syncHeaderLayout();
	if (publishMenuShowing.value) return;
	const closeRequested = ref(false);
	publishMenuCloseRequested = closeRequested;
	publishMenuShowing.value = true;
	os.popupMenu([{
		text: i18n.ts._postForm.writePost,
		icon: 'ti ti-pencil',
		action: () => { os.post(); },
	}, {
		type: 'link',
		text: i18n.ts._postForm.writeArticle,
		icon: 'ti ti-article',
		to: '/articles/new',
	}, compactControls.value ? {
		type: 'divider',
	} : null, compactControls.value ? {
		type: 'link',
		text: i18n.ts._postForm.creatorCenter,
		icon: navigationIcons.creatorCenter,
		to: '/my',
	} : null], ev.currentTarget ?? ev.target, {
		align: 'left',
		anchorAlign: 'end',
		style: {
			fontSize: '1rem',
			'--menuItemInset': '1.25rem',
			'--menuItemRadius': '0.571rem',
			'--menuHoverFg': 'color-mix(in srgb, var(--MI_THEME-fgTransparentWeak) 55%, var(--MI_THEME-fg))',
		},
		closeRequested,
		onClosing: () => {
			publishMenuShowing.value = false;
		},
		onClosed: () => {
			if (Object.is(publishMenuCloseRequested, closeRequested)) publishMenuCloseRequested = null;
		},
	});
}

async function openAccountMenu(ev: PointerEvent) {
	if (accountMenuBusy || $i == null) return;
	const anchor = getHTMLElementOrNull(ev.currentTarget ?? ev.target);
	if (anchor == null) return;
	accountMenuBusy = true;
	const closeRequested = ref(false);
	accountMenuCloseRequested = closeRequested;
	try {
		const menuItems = await getAccountMenu({
			withExtraOperation: true,
		});
		if (closeRequested.value || !anchor.isConnected || $i == null) return;

		accountMenuShowing.value = true;
		await os.popupMenu(menuItems, anchor, {
			closeRequested,
			onClosing: () => {
				accountMenuShowing.value = false;
			},
		});
	} finally {
		accountMenuShowing.value = false;
		accountMenuBusy = false;
		accountMenuCloseRequested = null;
	}
}

function openAccountLinkMenu(ev: PointerEvent) {
	if ($i == null) return;
	os.contextMenu(getLinkMenu(userPage($i), router), ev);
}
</script>

<style lang="scss" module>
@use '../../styles/layout.scss';
@use '../../styles/navigation-item.scss' as navigation-item;
@use '../../styles/search.scss' as search;

// 容器断点随根字号缩放，菜单状态从同一 CSS 规则读取。
$search-shrink-threshold: layout.to-rem(1400px);
$compact-navigation-threshold: layout.to-rem(1240px);
$search-collapse-threshold: layout.to-rem(1000px);
$logo-text-hide-threshold: layout.to-rem(860px);
$compact-controls-threshold: layout.to-rem(920px);

.root {
	--MI-globalHeaderControlHeight: #{layout.to-rem(36px)};
	--headerHeight: var(--MI-globalHeaderHeight);
	--headerControlHeight: var(--MI-globalHeaderControlHeight);
	// 搜索、发布和图标按钮在所有屏幕上共用控件尺寸。
	--headerRoundControlSize: var(--headerControlHeight);
	--headerIconHoverColor: color-mix(in srgb, var(--MI_THEME-fgTransparentWeak) 55%, var(--MI_THEME-fg));

	container: site-header / inline-size;
	flex-shrink: 0;
	min-height: var(--headerHeight);
	box-sizing: border-box;
	font-size: 1rem;
	background: var(--MI_THEME-navBg);
	// 与下方内容之间不做分隔 (无分割线、无阴影)。
	// 境界を線で描かない代わりに、下のカラム内で position: sticky する要素
	// (ページ側の MkStickyContainer ヘッダー等) が header の上に重なって
	// はみ出さないよう、header 自身を重ね順で前に出しておく
	position: relative;
	z-index: 1;
}

.inner {
	--headerCompactNavigation: 0;
	--headerCompactControls: 0;
	// header 内侧比下方三栏主体更宽
	max-width: var(--MI-headerWidth);
	min-height: var(--headerHeight);
	margin: 0 auto;
	padding: 0 1.714rem;
	box-sizing: border-box;
	display: flex;
	align-items: center;
	gap: 0.571rem;

	@container site-header (max-width: #{$compact-navigation-threshold}) {
		--headerCompactNavigation: 1;
	}

	@container site-header (max-width: #{$compact-controls-threshold}) {
		--headerCompactControls: 1;
		padding: 0 0.857rem;
		gap: 0.286rem;
	}
}

.logo {
	flex-shrink: 1;
	min-width: 2.857rem;
	display: flex;
	align-items: center;
	gap: 0.571rem;
	height: 3.429rem;
	line-height: 1;
	margin-right: 0.857rem;
	padding: 0 0.571rem;

	@container site-header (max-width: #{$compact-controls-threshold}) {
		min-width: 2.286rem;
		margin-right: 0.286rem;
		padding: 0 0.286rem;
	}
}

.logoIcon {
	height: 2.857rem;
	width: 2.857rem;
	object-fit: contain;
	flex-shrink: 0;
}

.logoText {
	font-weight: 700;
	font-size: 1rem;
	max-width: 12.857rem;
	min-width: 0;
	overflow: hidden;
	text-overflow: ellipsis;
	white-space: nowrap;

	@container site-header (max-width: #{$logo-text-hide-threshold}) {
		display: none;
	}
}

.nav {
	position: relative;
	display: flex;
	align-items: center;
	gap: 0.286rem;
	min-width: 0;
}

.navLinks {
	display: flex;
	align-items: center;
	gap: 0.286rem;
	min-width: 0;
	// 链接可横向滚动，“更多”保留在滚动区外，窄屏也能直接访问。
	overflow-x: auto;
	overflow-y: hidden;
	scrollbar-width: none;

	&::-webkit-scrollbar {
		display: none;
	}
}

.navItem {
	@include navigation-item.item;
	height: var(--headerControlHeight);
	gap: 0.429rem;
	padding: 0 0.857rem;
	font-size: 1.08rem;

	> .navIcon,
	> .navMoreCaret {
		color: var(--MI_THEME-fgTransparentWeak);
	}

	&:hover {
		color: var(--headerIconHoverColor);

		> .navIcon,
		> .navMoreCaret {
			color: inherit;
		}
	}

	@container site-header (max-width: #{$compact-controls-threshold}) {
		min-height: 0;
		padding: 0 0.714rem;
	}

	&.navItemActive {
		@include navigation-item.active;

		> .navIcon { color: inherit; }
	}
}

.navIcon {
	@include navigation-item.icon;
}

.primaryNavItem {
	@container site-header (max-width: #{$compact-navigation-threshold}) {
		display: none;
	}
}

.navMoreCaret {
	@include navigation-item.icon;
	color: var(--MI_THEME-fgTransparentWeak);
	pointer-events: none;
	transition: rotate 0.15s ease-out;

	&.postCaretOpen {
		rotate: 180deg;
	}
}

.navItemIndicator {
	position: absolute;
	top: 0.286rem;
	right: 0.429rem;
	color: var(--MI_THEME-navIndicator);
	font-size: 0.571rem;
}

.right {
	--headerIconSize: 1.429rem;
	--headerIconInset: calc((var(--headerIconSize) - var(--headerRoundControlSize)) / 2);
	display: flex;
	align-items: center;
	gap: 0.857rem;
	margin-left: auto;
	flex-shrink: 0;

	@container site-header (max-width: #{$search-collapse-threshold}) {
		position: relative;
		align-self: stretch;
		padding-inline-start: calc(-1 * var(--headerIconInset));
	}

	@container site-header (max-width: #{$compact-controls-threshold}) {
		--headerIconInset: 0px;
		gap: 0.286rem;
	}
}

.searchRoot {
	flex-shrink: 0;
	width: layout.to-rem(240px);
	height: var(--headerControlHeight);

	&.searchAnimated {
		@media (prefers-reduced-motion: no-preference) {
			transition: width 0.2s ease;
		}
	}

	@container site-header (max-width: #{$search-shrink-threshold}) {
		width: layout.to-rem(220px);
	}

	@container site-header (max-width: #{$search-collapse-threshold}) {
		width: var(--headerRoundControlSize);
		margin-inline: var(--headerIconInset);

		&:focus-within {
			width: var(--headerRoundControlSize);
		}
	}
}

.searchRoot .compactSearch {
	display: none;
	width: var(--headerRoundControlSize);
	height: var(--headerRoundControlSize);
	align-items: center;
	justify-content: center;
	border-radius: 0.429rem;
	color: var(--MI_THEME-fgTransparentWeak);
	font-size: var(--headerIconSize);

	&:hover { color: var(--headerIconHoverColor); }

	> i {
		width: var(--headerIconSize);
		height: var(--headerIconSize);
	}

	@container site-header (max-width: #{$search-collapse-threshold}) {
		display: flex;
	}
}

.search {
	@include search.container;
	--MI-searchHeight: var(--headerControlHeight);
	gap: 0.286rem;
	padding: 0 0.286rem 0 0;
	width: 100%;
	font-size: 1rem;
	@container site-header (max-width: #{$search-collapse-threshold}) {
		--MI-inputFill: var(--MI_THEME-popup);
		display: none;
		position: absolute;
		top: calc(100% + 0.571rem);
		left: calc(var(--headerRoundControlSize) / 2 - var(--headerIconSize) / 2 - 0.929rem);
		right: 0;
		width: auto;
		max-width: 22.857rem;
		box-shadow: 0 0.286rem 2.286rem var(--MI_THEME-shadow);

		&.searchExpanded {
			display: flex;
		}
	}
}

.searchType {
	display: inline-flex;
	align-items: center;
	flex-shrink: 0;
	gap: 0.143rem;
	height: 100%;
	min-width: 0;
	max-width: 5.5rem;
	padding: 0 0.286rem 0 0.571rem;
	color: var(--MI_THEME-fgTransparentWeak);
	font: inherit;

	> span {
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	> i { font-size: .85em; }
	&:hover { color: var(--headerIconHoverColor); }
	&:focus-visible { outline: 2px solid var(--MI_THEME-focus); outline-offset: -2px; }
}

.search > .searchIcon {
	@include search.icon;
	display: flex;
	align-items: center;
	font-size: var(--headerIconSize);

	&:enabled:hover { color: var(--headerIconHoverColor); }

	> i {
		width: var(--headerIconSize);
		height: var(--headerIconSize);
	}
}

.searchText {
	@include search.input;
}

.right > .iconButton {
	--headerIconSize: #{layout.to-rem(24px)};
	position: relative;
	display: flex;
	flex-shrink: 0;
	align-items: center;
	justify-content: center;
	width: var(--headerRoundControlSize);
	height: var(--headerRoundControlSize);
	// 沿用导航的紧凑间距，点击区域保留完整的控件尺寸。
	margin-inline: var(--headerIconInset);
	border-radius: 0.714rem;
	color: var(--MI_THEME-fgTransparentWeak);
	font-size: var(--headerIconSize);
	line-height: 1;
	transition: color .15s ease;

	> i,
	.notificationIcon > i {
		font-size: 1em;
		width: var(--headerIconSize);
		height: var(--headerIconSize);
	}

	&:hover {
		text-decoration: none;
		color: var(--headerIconHoverColor);
	}

	&.iconButtonActive {
		color: var(--MI_THEME-navActive);
	}

	&:focus-visible { outline: 2px solid var(--MI_THEME-focus); outline-offset: -2px; }

	@media (prefers-reduced-motion: reduce) { transition: none; }
}

.notificationIcon {
	position: relative;
	display: flex;
	align-items: center;
	justify-content: center;
	width: var(--headerIconSize);
	height: var(--headerIconSize);
}

.notificationIndicator {
	position: absolute;
	top: -0.286rem;
	left: 50%;
	transform-origin: top left;
	pointer-events: none;
}

.notificationDot {
	position: absolute;
	top: -0.071rem;
	right: -0.143rem;
	font-size: .5rem;
	color: var(--MI_THEME-indicator);
	pointer-events: none;
}

// 全局 ._indicateCounter 的内边距按 em 给，在这个字号下会把单个数字撑成横向椭圆。
// 这里单独控制尺寸：一位数收成正圆，多位数由内容撑宽成胶囊。
.iconButtonCounter {
	box-sizing: border-box;
	display: inline-flex;
	height: 1.143rem;
	min-width: 1.143rem;
	padding: 0 0.214rem;
	align-items: center;
	justify-content: center;
	font-size: 0.714rem;
	line-height: 1;
	white-space: nowrap;
}

.post {
	display: flex;
	flex: 0 0 auto;
	align-items: stretch;
	height: var(--headerControlHeight);
	overflow: clip;
	border-radius: var(--MI-radius);
	color: var(--MI_THEME-fgOnAccent);
	background: linear-gradient(90deg, var(--MI_THEME-buttonGradateA), var(--MI_THEME-buttonGradateB));
	font-size: 1rem;
	font-weight: 600;
	line-height: 1;
}

.postMain,
.postCaret {
	display: flex;
	align-items: center;
	justify-content: center;
	color: inherit;
	transition: background-color .15s ease;

	&:hover,
	&[aria-expanded="true"] {
		text-decoration: none;
		background-color: color-mix(in srgb, var(--MI_THEME-fgOnAccent) 14%, transparent);
	}

	&:active {
		background-color: color-mix(in srgb, var(--MI_THEME-fgOnAccent) 22%, transparent);
	}

	&:focus-visible {
		outline: 2px solid var(--MI_THEME-focus);
		outline-offset: -4px;
		border-radius: inherit;
	}

	@media (prefers-reduced-motion: reduce) { transition: none; }
}

.postMain {
	padding: 0 0.857rem;
	white-space: nowrap;

	@container site-header (max-width: #{$compact-controls-threshold}) {
		display: none;
	}
}

.postCaret {
	position: relative;
	width: 2.286rem;

	&::before {
		content: '';
		position: absolute;
		inset-block: 0.714rem;
		inset-inline-start: 0;
		width: 1px;
		background: color-mix(in srgb, var(--MI_THEME-fgOnAccent) 40%, transparent);
	}

	@container site-header (max-width: #{$compact-controls-threshold}) {
		width: auto;
		padding-inline: 1rem;
		border-radius: inherit;

		&::before { display: none; }
	}
}

.compactPublish {
	display: none;

	@container site-header (max-width: #{$compact-controls-threshold}) {
		display: inline-flex;
		align-items: center;
		font-size: .93rem;
		font-weight: 600;
		white-space: nowrap;
	}
}

.postCaretIcon {
	@include navigation-item.icon;
	transition: rotate .2s ease;

	&.postCaretOpen { rotate: 180deg; }

	@container site-header (max-width: #{$compact-controls-threshold}) { display: none; }
	@media (prefers-reduced-motion: reduce) { transition: none; }
}

.guestActions {
	display: flex;
	align-items: center;
	gap: 0.571rem;
	flex-shrink: 0;
	font-size: 1rem;
}

.guestActions > .guestButton {
	height: var(--headerControlHeight);
	padding: 0 0.714rem;
	border-radius: 0.429rem;
	white-space: nowrap;
	color: var(--MI_THEME-accent);
	background: var(--MI_THEME-accentedBg);

	&:hover { background: var(--MI_THEME-buttonHoverBg); }

	&.signup {
		color: var(--MI_THEME-fgOnAccent);
		background: var(--MI_THEME-accent);
	}
}

.account {
	display: flex;
	flex-shrink: 0;
	align-items: center;
	justify-content: center;
	height: layout.to-rem(36px);
	width: layout.to-rem(36px);
	padding: 0;
	border-radius: 999px;
	font-size: 1em;

	&:focus-visible { outline: 2px solid var(--MI_THEME-focus); outline-offset: -2px; }
}

.avatar {
	flex: 0 0 auto;
	width: layout.to-rem(32px);
	height: layout.to-rem(32px);
}

</style>

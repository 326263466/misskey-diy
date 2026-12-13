<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<div ref="el" class="_pageLayout _adminScope _adminTheme" data-admin-presentation :class="[$style.layout, { _pageLayoutWithSidebar: !narrow && !inWindow, [$style.medium]: layoutWidth <= 1050, [$style.sidebarCollapsed]: sidebarCompact, [$style.drawerOpen]: mobileSidebarOpen, [$style.narrow]: narrow, [$style.inWindow]: inWindow, [$style.noAnimation]: !prefer.s.animation }]">
	<nav v-show="!inWindow" :id="navigationId" ref="navigation" class="_pageNavigation _pageNavigationFill" :class="$style.navigation" :aria-label="i18n.ts.controlPanel" :aria-hidden="narrow && !mobileSidebarOpen ? true : undefined" :inert="narrow && !mobileSidebarOpen" @keydown="onNavigationKeydown">
		<div :class="$style.brand">
			<MkA to="/admin/overview" :class="$style.brandLink" :aria-label="instance.name ? `${instance.name} · ${i18n.ts.controlPanel}` : i18n.ts.controlPanel">
				<img :src="instanceIconUrl" alt="" loading="eager" fetchpriority="high" data-image-fade="off" :class="$style.brandIcon"/>
				<span :class="$style.brandText">
					<strong>{{ instance.name || i18n.ts.controlPanel }}</strong>
					<small v-if="instance.name">{{ i18n.ts.controlPanel }}</small>
				</span>
			</MkA>
			<MkCloseButton v-if="narrow" :class="$style.drawerClose" @click="closeSidebar"/>
		</div>

		<div :class="$style.navigationBody">
			<MkSuperMenu :def="menuDef" :compact="sidebarCompact" :class="$style.menu"/>
		</div>
	</nav>
	<button v-show="!inWindow && narrow && mobileSidebarOpen" type="button" class="_button" :class="$style.drawerBackdrop" :aria-label="i18n.ts.close" tabindex="-1" @click="closeSidebar"></button>
	<header v-if="!inWindow" :class="$style.toolbar" :inert="narrow && mobileSidebarOpen">
		<button ref="sidebarToggle" type="button" class="_button" :class="$style.hamburger" :aria-label="i18n.ts.menu" :aria-expanded="sidebarOpen" :aria-controls="navigationId" @click="toggleSidebar">
			<i :class="sidebarOpen ? 'ti ti-indent-decrease' : 'ti ti-indent-increase'" aria-hidden="true"></i>
		</button>
		<p :class="$style.breadcrumbs">
			<span v-if="!narrow || !activeMenuItem" :class="$style.breadcrumbRoot">{{ i18n.ts.controlPanel }}</span>
			<template v-if="activeMenuGroup?.title && !narrow">
				<i class="ti ti-chevron-right" :class="[$style.separator, $style.groupSeparator]" aria-hidden="true"></i>
				<span :class="$style.breadcrumbGroup">{{ activeMenuGroup.title }}</span>
			</template>
			<template v-if="activeMenuItem">
				<i v-if="!narrow" class="ti ti-chevron-right" :class="$style.separator" aria-hidden="true"></i>
				<span :class="$style.breadcrumbCurrent" aria-current="page">{{ activeMenuItem.breadcrumb }}</span>
			</template>
		</p>
		<div :class="$style.toolbarActions">
			<MkA to="/" :class="$style.toolbarHome" :aria-label="i18n.ts.home"><i class="ti ti-smart-home" aria-hidden="true"></i><span>{{ i18n.ts.home }}</span></MkA>
			<span v-if="$i" :class="$style.toolbarDivider" aria-hidden="true"></span>
			<button v-if="$i" type="button" class="_button" :class="$style.account" :aria-label="`${i18n.ts.account}: @${$i.username}`" aria-haspopup="menu" :aria-expanded="accountMenuShowing" @click="openAccountMenu">
				<MkAvatar :user="$i" :class="$style.avatar" imageOnly title=""/>
				<span :class="$style.accountText"><MkUserName :user="$i" :nowrap="true" noEmojiTooltip/></span>
				<i :class="[accountMenuShowing ? 'ti ti-chevron-up' : 'ti ti-chevron-down', $style.accountCaret]" aria-hidden="true"></i>
			</button>
		</div>
	</header>
	<div class="_pageContent _pageContainer" :class="$style.content" :inert="narrow && mobileSidebarOpen">
		<NestedRouterView :initialRoute="initialRoute"/>
	</div>
</div>
</template>

<script lang="ts" setup>
import { onActivated, onDeactivated, onMounted, onUnmounted, inject, provide, watch, ref, shallowRef, computed, nextTick, useId, useTemplateRef } from 'vue';
import type { Ref } from 'vue';
import { locale } from '@@/js/locale.js';
import { getAdminMenu } from '@/admin/navigation.js';
import { i18n } from '@/i18n.js';
import { navigationIcons } from '@/navigation-icons.js';
import { provideAdminPresentation } from '@/admin/context.js';
import { $i } from '@/i.js';
import { getAccountMenu } from '@/accounts.js';
import MkSuperMenu from '@/components/MkSuperMenu.vue';
import MkCloseButton from '@/components/MkCloseButton.vue';
import { instance } from '@/instance.js';
import { instanceIconUrl } from '@/utility/instance-branding.js';
import * as os from '@/os.js';
import { definePage } from '@/page.js';
import { useRouter } from '@/router.js';
import { DI } from '@/di.js';
import { prefer } from '@/preferences.js';
import { miLocalStorage } from '@/local-storage.js';
import '@/styles/table.scss';
import '@/admin/styles/index.scss';

const router = useRouter();
const inWindow = inject('inWindow', false);
const parentPageActive = inject(DI.pageActive, ref(true));
// Keep this layout's route while asynchronous setup finishes after navigation.
const initialRoute = router.current.route.path === '/admin' ? router.current : router.resolve('/admin')!;

const indexInfo = {
	title: i18n.ts.controlPanel,
	icon: navigationIcons.controlPanel,
	hideHeader: true,
	// 管理中心保留左侧菜单，不使用时间线的左右附加栏。
	needWideArea: true,
};

provide('shouldOmitHeaderTitle', true);
provide(DI.adminPageHeading, false);
provideAdminPresentation(true);
provide('pagePlainCanvas', true);

const layoutWidth = ref(window.innerWidth);
const narrow = computed(() => layoutWidth.value <= 760);
const sidebarCollapsed = ref(readSidebarCollapsed());
const mobileSidebarOpen = ref(false);
const sidebarCompact = computed(() => !narrow.value && !inWindow && sidebarCollapsed.value);
const sidebarOpen = computed(() => narrow.value ? mobileSidebarOpen.value : !sidebarCollapsed.value);
const navigationId = useId();
const navigation = useTemplateRef('navigation');
const sidebarToggle = useTemplateRef('sidebarToggle');
const el = ref<HTMLDivElement | null>(null);
const accountMenuShowing = ref(false);
let accountMenuBusy = false;
let accountMenuCloseRequested: Ref<boolean> | null = null;
const currentRoute = shallowRef(router.current.route.path === initialRoute.route.path ? router.current : initialRoute);
const currentPage = computed(() => currentRoute.value.child);
const ownsCurrentRoute = computed(() => router.currentRef.value.route.path === initialRoute.route.path);
provide(DI.pageActive, computed(() => parentPageActive.value && ownsCurrentRoute.value));

const ro = new ResizeObserver(entries => {
	const width = entries[0]?.borderBoxSize[0]?.inlineSize;
	if (width) layoutWidth.value = width;
});

const activePage = computed(() => currentPage.value?.route.name);

const menuDef = computed(() => getAdminMenu(locale, $i, currentPage.value?.route.path));

const activeMenuGroup = computed(() => menuDef.value.find(group => group.items.some(item => item.active)));
const activeMenuItem = computed(() => currentPage.value && router.isNotFoundRoute(currentPage.value) ? { breadcrumb: i18n.ts.notFound } : activeMenuGroup.value?.items.find(item => item.active));

function openDefaultIfNeeded() {
	if (parentPageActive.value && ownsCurrentRoute.value && currentPage.value?.route.name == null) {
		router.replace('/admin/overview');
	}
}

function measureLayout() {
	const width = el.value?.offsetWidth;
	if (width) layoutWidth.value = width;
}

onMounted(() => {
	if (el.value) ro.observe(el.value);
	measureLayout();
	openDefaultIfNeeded();
});

onActivated(() => {
	measureLayout();
	openDefaultIfNeeded();
});

onDeactivated(() => {
	mobileSidebarOpen.value = false;
	closeAccountMenu();
});

onUnmounted(() => {
	ro.disconnect();
	closeAccountMenu();
});

watch([parentPageActive, ownsCurrentRoute], ([active, ownsRoute]) => {
	if (!active || !ownsRoute) closeAccountMenu();
}, { flush: 'sync' });

// 缓存页面恢复时，父页面的激活状态晚于本页 onActivated 更新。
watch([parentPageActive, ownsCurrentRoute, activePage], openDefaultIfNeeded, { flush: 'post' });

watch(router.currentRef, resolved => {
	if (mobileSidebarOpen.value) closeSidebar();
	if (resolved.route.path !== initialRoute.route.path) return;
	currentRoute.value = resolved;
	openDefaultIfNeeded();
});

watch(narrow, () => {
	if (mobileSidebarOpen.value) closeSidebar();
});

function readSidebarCollapsed() {
	try {
		return miLocalStorage.getItem('adminSidebarCollapsed') === 'true';
	} catch {
		return false;
	}
}

async function toggleSidebar() {
	if (!narrow.value) {
		sidebarCollapsed.value = !sidebarCollapsed.value;
		try {
			miLocalStorage.setItem('adminSidebarCollapsed', String(sidebarCollapsed.value));
		} catch {
			// 浏览器禁用存储时，仍允许本页展开和收起。
		}
		return;
	}
	if (mobileSidebarOpen.value) {
		closeSidebar();
		return;
	}
	closeAccountMenu();
	mobileSidebarOpen.value = true;
	await nextTick();
	if (mobileSidebarOpen.value) getNavigationControls()[0]?.focus({ preventScroll: true });
}

function closeSidebar() {
	mobileSidebarOpen.value = false;
	nextTick(() => {
		if (parentPageActive.value && ownsCurrentRoute.value) sidebarToggle.value?.focus({ preventScroll: true });
	});
}

function getNavigationControls() {
	return Array.from(navigation.value?.querySelectorAll<HTMLElement>('a[href], button:not(:disabled), input:not(:disabled), [tabindex="0"]') ?? [])
		.filter(element => element.getClientRects().length > 0 && !element.closest('[inert]'));
}

function onNavigationKeydown(event: KeyboardEvent) {
	if (!narrow.value || !mobileSidebarOpen.value || event.defaultPrevented || event.isComposing || event.keyCode === 229) return;
	if (event.key === 'Escape') {
		event.preventDefault();
		event.stopPropagation();
		closeSidebar();
	} else if (event.key === 'Tab') {
		const controls = getNavigationControls();
		const first = controls[0];
		const last = controls.at(-1);
		if (event.shiftKey && window.document.activeElement === first) {
			event.preventDefault();
			last?.focus();
		} else if (!event.shiftKey && window.document.activeElement === last) {
			event.preventDefault();
			first?.focus();
		}
	}
}

async function openAccountMenu(ev: PointerEvent) {
	const anchor = ev.currentTarget;
	if (!(anchor instanceof HTMLElement) || accountMenuBusy) return;
	accountMenuBusy = true;
	const closeRequested = ref(false);
	accountMenuCloseRequested = closeRequested;
	try {
		const items = await getAccountMenu({ withExtraOperation: true });
		if (closeRequested.value || !anchor.isConnected || !parentPageActive.value || !ownsCurrentRoute.value || !$i) return;
		accountMenuShowing.value = true;
		await os.popupMenu(items, anchor, {
			closeRequested,
			onClosing: () => { accountMenuShowing.value = false; },
		});
	} catch {
		// 菜单加载失败时不保留展开状态。
	} finally {
		accountMenuShowing.value = false;
		accountMenuBusy = false;
		accountMenuCloseRequested = null;
	}
}

function closeAccountMenu() {
	if (accountMenuCloseRequested) accountMenuCloseRequested.value = true;
	accountMenuShowing.value = false;
}

definePage(indexInfo);
</script>

<style lang="scss" module>
.layout:global(._pageLayout) {
	--MI-pageTopInset: 0px;
	--MI-pageScrollReach: 0px;
	--MI-pageHeaderRadius: var(--MI-cardRadius);
	--MI-pageHeaderBg: var(--admin-surface);
	--MI-pageViewportBg: transparent;
	--MI-pageHeaderBgOpacity: 1;
	--MI-pageHeaderBorder: var(--MI-divider);
	--MI-pageContentPadding: var(--MI-cardPadding);
	--MI-formLabelFontSize: 1em;
	--MI-formCaptionFontSize: 0.9em;
	--MI-pageNavigationWidth: var(--admin-sidebarWidth);
	--MI-pageScrollbarWidth: thin;
	--MI-scrollbarSize: 6px;
	--MI_THEME-scrollbarHandle: color-mix(in srgb, var(--MI_THEME-fgTransparentWeak) 30%, transparent);
	--MI_THEME-scrollbarHandleHover: color-mix(in srgb, var(--MI_THEME-fgTransparentWeak) 50%, transparent);
	--admin-toolbarHeight: 50px;
	--admin-contentInset: 10px;
	--admin-sidebarWidth: 222px;
	--admin-navInset: 16px;
	--admin-navRadius: 9px;
	--admin-indicatorOffset: 3px;
	--admin-compactWidth: 56px;

	max-width: none;
	// 后台工具栏和抽屉属于固定工作区，只有正文列负责滚动。
	height: 100%;
	position: relative;
	isolation: isolate;
	grid-template-rows: var(--admin-toolbarHeight) minmax(0, 1fr);
	padding: 0;
	gap: 0;
	overflow: clip;

	@supports selector(::-webkit-scrollbar) {
		--MI-pageScrollbarWidth: auto;
	}
}

.layout.medium {
	--admin-sidebarWidth: 182px;
}

.layout.sidebarCollapsed {
	--MI-pageNavigationWidth: var(--admin-compactWidth);

	.brand { padding-inline: 0; }
	.brandLink { padding-inline: 9px; }

	.brandText {
		opacity: 0;
		visibility: hidden;
		transform: translateX(-12px);
	}
}

.layout:global(._pageLayoutWithSidebar) {
	transition: grid-template-columns 0.22s ease;

	> nav {
		position: relative;
		top: auto;
		max-height: 100%;
		grid-column: 1;
		grid-row: 1 / -1;
	}

	> :global(._pageContent) {
		grid-column: 2;
		border-radius: 0;
	}

	> .toolbar {
		grid-column: 2;
	}
}

.navigation:global(._pageNavigation) {
	--MI_THEME-fg: var(--admin-onChrome);
	--MI_THEME-fgTransparent: var(--admin-chromeMuted);
	--MI_THEME-fgTransparentWeak: var(--admin-chromeMuted);
	--MI_THEME-navFg: var(--admin-chromeMuted);
	--MI_THEME-panelHighlight: var(--admin-chromeSelected);
	--MI_THEME-accent: var(--admin-onChrome);
	--MI_THEME-accentedBg: var(--admin-chromeSelected);
	--MI_THEME-focus: var(--admin-chromeAccent);
	--MI_THEME-scrollbarHandle: color-mix(in srgb, var(--admin-onChrome) 20%, transparent);
	--MI_THEME-scrollbarHandleHover: color-mix(in srgb, var(--admin-onChrome) 42%, transparent);
	--MI-closeButtonColor: var(--admin-onChrome);

	grid-column: 1;
	grid-row: 2;
	align-self: stretch;
	display: flex;
	flex-direction: column;
	width: 100%;
	z-index: 2;
	overflow: clip;
	padding: 0;
	border-radius: 0;
	background: var(--admin-chrome);
	color: var(--admin-onChrome);
}

.brand {
	position: relative;
	z-index: 1;
	display: flex;
	flex: none;
	align-items: center;
	padding: 12px var(--admin-navInset) 0;
	overflow: clip;
	background: transparent;
}

.brandLink {
	display: flex;
	flex: 1;
	align-items: center;
	gap: 11px;
	min-width: 0;
	min-height: 39px;
	padding: 0 7px;
	box-sizing: border-box;
	overflow: hidden;
	color: var(--admin-onChrome);

	&:hover {
		text-decoration: none;
	}

	&:focus-visible {
		outline: 2px solid var(--MI_THEME-focus);
		outline-offset: -2px;
	}
}

.brandIcon {
	display: block;
	flex: 0 0 auto;
	width: 38px;
	height: 38px;
	padding: 5px;
	box-sizing: border-box;
	border-radius: 11px;
	background: var(--admin-brandMark);
	object-fit: contain;
}

.brandText {
	display: grid;
	gap: 2px;
	min-width: 0;
	line-height: 1.25;
	transition: opacity 0.18s ease, transform 0.22s ease, visibility 0.22s;

	> strong, > small {
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	> strong { font-size: 1.1em; }
	> small { color: var(--admin-chromeSubtle); font-size: .82em; }
}

.navigationBody {
	position: relative;
	flex: 1 1 auto;
	min-height: 0;
	margin-block-start: 12px;
}

// 只调整后台菜单，设置页等共享菜单保留原样。
.layout .navigation .menu {
	:global(.expandedTrack) {
		width: 100%;
		padding: 0 var(--admin-navInset) 8px;
	}

	:global(.group > .title) {
		margin: 0;
		padding: 10px 12px 6px;
		font-size: 1rem;
	}

	:global(.group > .items) {
		gap: 4px;
		color: var(--admin-chromeMuted);
	}

	:global(.group + .group) {
		margin-top: 4px;
	}

	:global(.group > .items > .item),
	:global(.group.collapsible > .toggle) {
		min-height: 44px;
		padding: 10px 12px;
		border-radius: var(--admin-navRadius);
		color: var(--admin-chromeHeading);
		font-size: 1rem;
		font-weight: 500;
		line-height: 1.35;

		&:focus-visible {
			outline: 2px solid var(--MI_THEME-focus);
			outline-offset: -2px;
		}
	}

	:global(.group > .items > .item.active),
	:global(.group.collapsible:has(> .items > .item.active) > .toggle[aria-expanded='false']),
	:global(.compactTrack > .group > .compactToggle.active) {
		color: var(--admin-onChrome);
		background: var(--admin-chromeSelected);
		box-shadow: inset var(--admin-indicatorOffset) 0 var(--admin-chromeAccent);
		font-weight: 570;
	}

	:global(.group.collapsible > .toggle) {
		&:hover { color: var(--admin-onChrome); }

		> :global(.icon) { color: var(--admin-chromeMuted); }
		> :global(.text) { font-weight: 500; }
		> :global(.arrow) {
			color: var(--admin-chromeSubtle);
			font-size: .85em;
		}
	}

	:global(.group.collapsible:has(> .items > .item.active) > .toggle[aria-expanded='true']) {
		color: var(--admin-onChrome);

		> :global(.icon) { color: var(--admin-chromeAccent); }
	}

	:global(.expandedTrack > .group.collapsible > .items) {
		margin-top: 2px;
		margin-bottom: 4px;
		margin-inline-start: 22px;
		gap: 2px;
		padding: 2px 0 2px 10px;
		border-inline-start: 1px solid color-mix(in srgb, var(--admin-chromeBorder) 65%, transparent);
		background: transparent;

		> :global(.item) {
			min-height: 36px;
			padding: 7px 12px;
			border-radius: var(--admin-navRadius);
			color: var(--admin-chromeMuted);
			font-size: 0.94rem;
			font-weight: 400;

			&:hover { color: var(--admin-onChrome); }

			&.active {
				color: var(--admin-onChrome);
				background: var(--admin-chromeSelected);
				box-shadow: none;
				font-weight: 500;
			}

			> :global(.icon) { display: none; }
		}
	}

	:global(.group.collapsible + .group.collapsible) {
		margin-top: 4px;
	}

	:global(.group > .items > .item > .icon),
	:global(.group.collapsible > .toggle > .icon) {
		width: 22px;
		margin-inline-end: 8px;
	}

	:global(.group > .items > .item > .text) {
		min-width: 0;
		padding-right: 0;
		white-space: normal;
		overflow-wrap: anywhere;
	}
}

.layout .navigation .menu :global(.compactTrack) {
	width: var(--admin-compactWidth);
	padding: 0 6px 8px;

	:global(.group + .group) {
		margin-top: 3px;
	}

	:global(.group > .items > .item),
	:global(.group > .toggle) {
		justify-content: center;
		min-height: 38px;
		padding: 0;
		border-radius: var(--admin-navRadius);
	}

	:global(.group > .items > .item > .icon),
	:global(.group > .toggle > .icon) {
		margin: 0;
	}
}

.toolbar {
	position: relative;
	container: admin-toolbar / inline-size;
	z-index: 3;
	grid-column: 1;
	grid-row: 1;
	display: flex;
	align-items: center;
	justify-content: space-between;
	gap: 6px;
	min-width: 0;
	min-height: var(--admin-toolbarHeight);
	padding: 0 14px;
	box-sizing: border-box;
	border-bottom: var(--MI-divider);
	background: var(--admin-surface);
}

.hamburger {
	display: flex;
	flex: 0 0 auto;
	align-items: center;
	justify-content: center;
	width: 28px;
	height: 32px;
	padding: 0;
	border: 0;
	border-radius: 0;
	background: transparent;
	color: var(--admin-muted);
	font-size: 1.3em;
	transition: color 0.15s ease;

	&:hover {
		background: transparent;
		color: var(--admin-primary);
	}

	&:focus-visible {
		outline: 2px solid var(--MI_THEME-focus);
		outline-offset: -2px;
	}
}

.drawerClose {
	width: 36px;
	height: 36px;
	margin-inline-end: 8px;
	font-size: 1.25em;
}

.breadcrumbs {
	flex: 1 1 auto;
	display: flex;
	align-items: center;
	min-width: 0;
	margin: 0;
	color: var(--admin-muted);
	font-size: 1rem;
	line-height: 1.5;
	overflow: hidden;
	white-space: nowrap;
}

.breadcrumbRoot,
.breadcrumbGroup,
.breadcrumbCurrent {
	overflow: hidden;
	text-overflow: ellipsis;
}

.separator {
	flex: none;
	margin-inline: 5px;
	color: var(--admin-separator);
	font-size: .85em;
}

.breadcrumbCurrent {
	color: var(--admin-text);
	font-weight: 600;
}

.content {
	grid-column: 1;
	grid-row: 2;
	height: 100%;
	container-type: size;
	--MI-pageScrollReach: var(--admin-contentInset);
	min-width: 0;
	min-height: 0;
	padding: var(--admin-contentInset);
	box-sizing: border-box;
}

.toolbarActions {
	display: flex;
	flex: 0 1 auto;
	align-items: center;
	gap: 8px;
	min-width: 0;
	margin-inline-start: auto;
}

.toolbarDivider {
	flex: none;
	width: 1px;
	height: 16px;
	background: var(--admin-border);
}

.account {
	display: inline-flex;
	align-items: center;
	gap: 7px;
	min-width: 0;
	height: 34px;
	padding: 0 6px;
	border-radius: var(--MI-radius);
	color: var(--MI_THEME-fg);
	font-size: 1rem;
	transition: color 0.15s ease;

	&:hover {
		color: var(--MI_THEME-accent);
		text-decoration: none;
	}

	&:focus-visible {
		outline: 2px solid var(--MI_THEME-accent);
		outline-offset: 2px;
	}
}

.accountCaret {
	color: var(--admin-separator);
	font-size: .9em;
}

.toolbarHome {
	flex: 0 0 auto;
	display: inline-flex;
	align-items: center;
	justify-content: center;
	gap: 6px;
	padding-inline: 6px;
	height: 34px;
	border-radius: var(--MI-radius);
	background: transparent;
	color: var(--admin-muted);
	font-size: 1rem;
	white-space: nowrap;
	transition: color 0.15s ease;

	> i { font-size: 1.2em; }

	&:hover {
		color: var(--admin-primary);
		background: transparent;
		text-decoration: none;
	}
	&:focus-visible { outline: 2px solid var(--MI_THEME-focus); outline-offset: 2px; }
}

.avatar {
	flex: 0 0 auto;
	width: 28px;
	height: 28px;
}

.accountText {
	min-width: 0;
	max-width: 10em;
	overflow: hidden;
	text-overflow: ellipsis;
	white-space: nowrap;
}

.account > i {
	flex: 0 0 auto;
}

@container admin-toolbar (max-width: 650px) {
	.groupSeparator,
	.breadcrumbGroup {
		display: none;
	}

	.toolbarActions {
		gap: 8px;
	}

	.accountText,
	.toolbarHome > span { display: none; }
}

.drawerBackdrop {
	position: absolute;
	inset: 0;
	z-index: 4;
	background: var(--MI-modalBg);
	-webkit-backdrop-filter: var(--MI-modalBgFilter);
	backdrop-filter: var(--MI-modalBgFilter);
}

.layout.narrow {
	--admin-toolbarHeight: 44px;
	--admin-sidebarWidth: 244px;
	--admin-navInset: 12px;

	.navigation {
		position: absolute;
		grid-row: 1 / -1;
		inset-block: 0;
		inset-inline-start: 0;
		z-index: 5;
		width: var(--admin-sidebarWidth);
		max-width: calc(100% - 54px);
		transform: translateX(var(--admin-drawerOffscreen, -100%));
		visibility: hidden;
		transition: transform 0.28s ease, visibility 0s linear 0.28s;
	}

	.brand { padding-top: 8px; }
	.navigationBody { margin-block-start: 6px; }
	.toolbar { gap: 6px; }

	&.drawerOpen .navigation {
		transform: translateX(0);
		visibility: visible;
		transition-delay: 0s;
	}

	.toolbarActions {
		gap: 8px;
	}
}

.layout:dir(rtl) {
	--admin-indicatorOffset: -3px;
	--admin-drawerOffscreen: 100%;
}

.layout.inWindow {
	grid-template-rows: minmax(0, 1fr);

	.content {
		grid-row: 1;
	}
}

.layout.noAnimation,
.layout.noAnimation:global(._pageLayoutWithSidebar),
.layout.noAnimation .navigation,
.layout.noAnimation.narrow .navigation,
.layout.noAnimation .brandText {
	transition: none;
}

@media (prefers-reduced-motion: reduce) {
	.layout,
	.layout:global(._pageLayoutWithSidebar),
	.layout .navigation,
	.layout.narrow .navigation,
	.layout .brandText {
		transition: none;
	}
}
</style>

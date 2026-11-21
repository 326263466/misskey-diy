<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<div v-if="show || $slots.actions || $slots.content" :class="[$style.container, { [$style.containerEmbedded]: embedded }]">
	<div ref="el" data-page-header :class="[$style.root, { [$style.mobile]: mobileLayout, [$style.embedded]: embedded, [$style.tabsBelow]: tabsBelow, [$style.stuck]: stuck, [$style.scrolled]: scrolled && (!embedded || translucentOnScroll) }]">
		<div v-if="$slots.content" :class="$style.content"><slot name="content"></slot></div>
		<div v-else :class="[$style.upper, { [$style.slim]: narrow && !tabsInline, [$style.thin]: thin_, [$style.hasCustomActions]: $slots.actions || hasActions, [$style.inlineTabs]: tabsInline }]">
			<button v-if="displayBackButton_" type="button" class="_button" :class="$style.backButton" :aria-label="i18n.ts.goBack" @click.stop="goBack"><i class="ti ti-arrow-left" aria-hidden="true"></i></button>
			<button v-else-if="!thin_ && (narrow || deviceKind === 'smartphone') && props.displayMyAvatar && $i" type="button" class="_button" :aria-label="i18n.ts.account" @click="openAccountMenu">
				<MkAvatar :class="$style.avatar" :user="$i"/>
			</button>
			<div v-else-if="!thin_ && narrow && !hideTitle && !$slots.actions && !tabsBelow && !tabsInline" :class="$style.buttons"></div>

			<template v-if="pageMetadata">
				<button v-if="!hideTitle" type="button" class="_button" :class="[$style.titleContainer, { [$style.titleContainerWithBackButton]: displayBackButton_ }]" @click="top">
					<span v-if="pageMetadata.avatar" :class="$style.titleAvatarContainer">
						<MkAvatar :class="$style.titleAvatar" :user="pageMetadata.avatar" indicator/>
					</span>
					<i v-else-if="pageMetadata.icon" :class="[$style.titleIcon, pageMetadata.icon]"></i>

					<span class="_nowrap" :class="$style.title">
						<MkUserName v-if="pageMetadata.userName" :user="pageMetadata.userName" :nowrap="true"/>
						<span v-else-if="pageMetadata.title" class="_nowrap"><Mfm :text="pageMetadata.title" :plain="true" :nowrap="true" :author="pageMetadata.avatar ?? undefined" :emojiUrls="pageMetadata.avatar?.emojis"/></span>
						<span v-if="pageMetadata.subtitle" :class="$style.subtitle">
							{{ pageMetadata.subtitle }}
						</span>
					</span>
				</button>
			</template>
			<XTabs v-if="hasTabs && !tabsBelow && (tabsInline || !narrow || hideTitle)" :class="$style.tabs" :tab="tab" :tabs="tabs" :rootEl="el" @update:tab="key => emit('update:tab', key)" @tabClick="onTabClick"/>
			<div v-if="$slots.actions || (!thin_ && narrow && !hideTitle && !tabsInline) || (actions && actions.length > 0)" :class="[$style.buttons, { [$style.customActions]: $slots.actions }]">
				<slot name="actions"></slot>
				<template v-for="action in actions">
					<MkButton :class="$style.button" small :active="action.highlighted" :danger="action.danger" :wait="action.loading" :minWait="400" :aria-label="action.text" @click.stop="action.handler" @touchstart="preventDrag"><i :class="action.icon" aria-hidden="true"></i><template v-if="action.text"> {{ action.text }}</template></MkButton>
				</template>
			</div>
		</div>
		<div v-if="(tabsBelow || (!tabsInline && narrow && !hideTitle)) && hasTabs" :class="[$style.lower, { [$style.slim]: narrow, [$style.thin]: thin_ }]">
			<XTabs :class="$style.tabs" :tab="tab" :tabs="tabs" :rootEl="el" @update:tab="key => emit('update:tab', key)" @tabClick="onTabClick"/>
		</div>
	</div>
</div>
</template>

<script lang="ts">
import type { PageHeaderItem } from '@/types/page-header.js';
import type { PageMetadata } from '@/page.js';
import type { Tab } from './MkPageHeader.tabs.vue';

export type PageHeaderProps = {
	overridePageMetadata?: PageMetadata;
	tabs?: Tab[];
	tabsBelow?: boolean;
	tabsInline?: boolean;
	tab?: string;
	actions?: PageHeaderItem[] | null;
	thin?: boolean;
	hideTitle?: boolean;
	canOmitTitle?: boolean;
	displayMyAvatar?: boolean;
	displayBackButton?: boolean;
	embedded?: boolean;
	/** 嵌入列表的页头也可在滚动时使用首页的半透明背景。 */
	translucentOnScroll?: boolean;
	onScrollToTop?: () => void;
};
</script>

<script lang="ts" setup>
import { onMounted, onUnmounted, ref, inject, useTemplateRef, computed, unref } from 'vue';
import type { Ref } from 'vue';
import { scrollToTop, getScrollContainer } from '@@/js/scroll.js';
import XTabs from './MkPageHeader.tabs.vue';
import MkButton from '@/components/MkButton.vue';
import { getAccountMenu } from '@/accounts.js';
import { deviceKind } from '@/utility/device-kind.js';
import { $i } from '@/i.js';
import { DI } from '@/di.js';
import { i18n } from '@/i18n.js';
import * as os from '@/os.js';
import { useRouter } from '@/router.js';
import { prefer } from '@/preferences.js';

const props = withDefaults(defineProps<PageHeaderProps>(), {
	tabs: () => ([] as Tab[]),
});

const emit = defineEmits<{
	(ev: 'update:tab', key: string): void;
}>();

//const viewId = inject(DI.viewId);
const injectedPageMetadata = inject(DI.pageMetadata, ref(null));
const pageMetadata = computed(() => props.overridePageMetadata ?? injectedPageMetadata.value);

const hideTitle = computed(() => inject('shouldOmitHeaderTitle', false) || props.hideTitle || (props.canOmitTitle && props.tabs.length > 0));
const thin_ = props.thin || inject('shouldHeaderThin', false);
const omitBackButton = inject<boolean | Readonly<Ref<boolean>>>('shouldOmitHeaderBackButton', false);
const mobileLayout = inject<Readonly<Ref<boolean>>>('mobileLayout', computed(() => deviceKind === 'smartphone' || window.innerWidth <= 500));
const mobileBackPath = inject<Readonly<Ref<string | null>>>('mobilePageBackPath', ref(null));
const mobileShellHeader = inject<Readonly<Ref<boolean>>>('mobileShellHeader', ref(false));
const navigationNarrow = inject<Readonly<Ref<boolean>>>('pageNavigationNarrow', ref(false));
const displayBackButton_ = computed(() => !unref(omitBackButton) && (props.displayBackButton || ((mobileLayout.value || navigationNarrow.value) && mobileBackPath.value != null && !mobileShellHeader.value && !props.hideTitle)));

const el = useTemplateRef('el');
const narrow = ref(false);
const hasTabs = computed(() => props.tabs.length > 0);
const hasActions = computed(() => props.actions && props.actions.length > 0);
const show = computed(() => {
	return !hideTitle.value || hasTabs.value || hasActions.value || displayBackButton_.value;
});

const preventDrag = (ev: TouchEvent) => {
	ev.stopPropagation();
};

const router = useRouter();

function goBack() {
	if (router.canGoBack.value) router.back();
	else router.pushByPath(mobileBackPath.value ?? '/');
}

const top = () => {
	if (props.onScrollToTop) {
		props.onScrollToTop();
	} else if (el.value) {
		const animated = prefer.s.animation && !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
		scrollToTop(el.value, { behavior: animated ? 'smooth' : 'instant' });
	}
};

async function openAccountMenu(ev: PointerEvent) {
	const menuItems = await getAccountMenu({
		withExtraOperation: true,
	});

	os.popupMenu(menuItems, ev.currentTarget ?? ev.target);
}

function onTabClick(): void {
	top();
}

const scrolled = ref(false);
const stuck = ref(false);
let scrollContainer: HTMLElement | null = null;
let scrollListenerTarget: EventTarget | null = null;
let stickyContainer: HTMLElement | null = null;

function onHeaderScroll() {
	const scrollTop = scrollContainer?.scrollTop ?? window.scrollY;
	scrolled.value = scrollTop > 4;
	if (!stickyContainer || !el.value?.getClientRects().length) { stuck.value = false; return; }
	const viewportTop = scrollContainer
		? scrollContainer.getBoundingClientRect().top + scrollContainer.clientTop + (parseFloat(getComputedStyle(scrollContainer).paddingTop) || 0)
		: 0;
	const stickyTop = parseFloat(getComputedStyle(stickyContainer).top) || 0;
	stuck.value = scrollTop > 0 && Math.abs(stickyContainer.getBoundingClientRect().top - viewportTop - stickyTop) < 1;
}

let ro: ResizeObserver | null;

onMounted(() => {
	if (el.value && el.value.parentElement) {
		narrow.value = el.value.parentElement.offsetWidth < 500;
		ro = new ResizeObserver(() => {
			// 延后切换窄屏布局，避免在观察回调内改变父容器高度。
			window.requestAnimationFrame(() => {
				if (el.value && el.value.parentElement && window.document.body.contains(el.value as HTMLElement)) {
					narrow.value = el.value.parentElement.offsetWidth < 500;
					onHeaderScroll();
				}
			});
		});
		ro.observe(el.value.parentElement as HTMLElement);
	}

	if (el.value) {
		scrollContainer = getScrollContainer(el.value as HTMLElement);
		for (let parent = el.value.parentElement; parent && parent !== scrollContainer; parent = parent.parentElement) {
			if (getComputedStyle(parent).position !== 'sticky') continue;
			stickyContainer = parent;
			break;
		}
		const target: EventTarget = scrollContainer ?? window;
		scrollListenerTarget = target;
		target.addEventListener('scroll', onHeaderScroll, { passive: true });
		onHeaderScroll();
	}
});

onUnmounted(() => {
	if (ro) ro.disconnect();
	scrollListenerTarget?.removeEventListener('scroll', onHeaderScroll);
});
</script>

<style lang="scss" module>
@use "../../styles/page-header.scss";

.container {
	padding-bottom: var(--MI-pageHeaderGap, var(--MI-pageGap));
}

.containerEmbedded {
	padding-bottom: 0;
}

.content {
	display: flex;
	flex-wrap: wrap;
	align-items: center;
	gap: 8px;
	min-height: var(--height);
	padding: 8px var(--MI-pageContentPadding, var(--MI-cardPadding));
	box-sizing: border-box;
	color: var(--MI_THEME-fgTransparentWeak);
}

.root {
	@include page-header.surface;

	:global(._tabUnderline)::after { display: var(--MI-pageHeaderTabUnderlineDisplay, none); }

	// 既定はカード（パネル）と同じ不透明色。下にコンテンツが潜り込んだ時だけ半透明+ぼかし
	background: var(--MI_THEME-panel);
	-webkit-backdrop-filter: none;
	backdrop-filter: none;
	transition: background 0.2s;
}

.scrolled, .embedded.scrolled {
	background: color(from var(--MI_THEME-panel) srgb r g b / 0.75);
	-webkit-backdrop-filter: var(--MI-blur, blur(15px));
	backdrop-filter: var(--MI-blur, blur(15px));
}

.root.stuck {
	border-start-start-radius: 0;
	border-start-end-radius: 0;
}

.embedded {
	position: relative;
	background: var(--MI_THEME-panel);
	color: var(--MI_THEME-pageHeaderFg);
	backdrop-filter: none;
	border-bottom: none;
	border-bottom-left-radius: 0;
	border-bottom-right-radius: 0;

	.upper {
		padding-inline: var(--MI-pageContentPadding, var(--MI-cardPadding));
		box-sizing: border-box;
	}

	.upper > .titleContainer { margin-left: 0; }
	.upper > .tabs:first-child { padding-inline: 0; }
	.upper > .buttons,
	.upper > .customActions:only-child { padding-inline: 0; }

	&::after {
		content: '';
		position: absolute;
		inset-inline: 0;
		bottom: 0;
		height: 0;
		border-bottom: var(--MI-divider);
		pointer-events: none;
	}
}

.upper,
.lower {
	width: 100%;
	background: transparent;

	&.thin {
		--height: var(--MI-pageHeaderThinHeight);
	}
}

.upper {
	--margin: 16px;
	display: flex;
	gap: var(--margin);
	align-items: center;
	height: var(--height);

	.tabs:first-child {
		padding: 0 var(--MI-cardPadding);
	}

	.tabs {
		flex: 1 1 auto;
		min-width: 0;
		max-width: 100%;
		margin-right: auto;
	}

	&.thin {
		--margin: 12px;
		--MI-headerActionSize: 32px;
	}

	&.slim {
		text-align: center;

		.titleContainer {
			margin: 0 auto;
			max-width: 100%;
		}
	}

	&.hasCustomActions {
		flex-wrap: nowrap;
		height: auto;
		min-height: var(--height);

		.titleContainer {
			min-height: var(--height);
		}
	}
}

.upper.inlineTabs {
	flex-wrap: nowrap;
	gap: 8px;

	.tabs { flex: 1 1 0; }
	.customActions { flex: 0 1 auto; }
}

.lower {
	--height: var(--MI-pageHeaderHeight);
	height: var(--height);

	&.thin { --height: var(--MI-pageHeaderThinHeight); }
}

.tabsBelow {
	.upper .titleContainer {
		flex: 1;
		max-width: none;
		margin-left: 16px;
		margin-right: 0;
	}

	.lower {
		--height: var(--MI-pageTabHeight);
		box-sizing: border-box;
		padding: 0 8px;
		box-shadow: inset 0 var(--MI-dividerWidth) var(--MI-dividerColor);
	}

	.title > span {
		overflow: hidden;
		text-overflow: ellipsis;
	}
}

.buttons {
	flex-shrink: 0;
	display: flex;
	flex-wrap: nowrap;
	align-items: center;
	justify-content: flex-end;
	gap: 4px;
	margin-left: auto;
	min-width: var(--height);
	min-height: var(--height);
	height: auto;
	padding-right: 8px;
	&:empty {
		width: var(--height);
	}
}

.customActions {
	box-sizing: border-box;
	flex-shrink: 1;
	height: auto;
	min-height: var(--height);
	max-width: calc(100% - 16px);
	flex-wrap: nowrap;
	justify-content: flex-end;
	margin-left: auto;
	padding: 0 8px 0 0;
	// 插入的透明按钮继承颜色，与后面的操作图标同色
	color: inherit;
	min-width: 0;

	&:only-child {
		flex: 1;
		max-width: 100%;
		margin-left: 0;
		padding-inline: 12px;

		> * { min-width: 0; }
	}
}

.avatar {
	$size: 32px;
	display: inline-block;
	width: $size;
	height: $size;
	vertical-align: bottom;
	margin: 0 8px;
}

.button {
	@include page-header.control;
	position: relative;
}

.buttons > .button {
	padding-inline: .5rem;
}

.customActions > :global(._button),
.customActions :global(._adminHeaderToolbar) > :global(._button),
.customActions :global(._adminToolbarActions) > :global(._button) {
	@include page-header.control;
}

.backButton {
	flex-shrink: 0;
	display: flex;
	align-items: center;
	justify-content: center;
	width: 34px;
	height: 34px;
	margin-left: 8px;
	box-sizing: border-box;
	border-radius: 100%;
	font-size: 1.1em;

	&:hover {
		color: var(--MI_THEME-accent);
	}
	&:focus-visible { outline: 2px solid var(--MI_THEME-focus); outline-offset: -2px; }
}

.mobile {
	.upper { --margin: 12px; }
	.upper .tabs:first-child { padding-inline: var(--MI-margin); }
	.upper.thin { --MI-headerActionSize: var(--MI-mobileTouchTarget); }
	.lower, .lower.thin { --height: var(--MI-pageTabHeight); }
	.backButton { width: var(--MI-mobileTouchTarget); height: var(--MI-mobileTouchTarget); margin-left: 4px; }
	.title { font-weight: 600; }
	.upper .titleContainer { flex: 1; max-width: none; margin-right: 0; }
	.titleContainerWithBackButton .titleIcon { display: none; }
	.customActions > * { min-height: var(--MI-mobileTouchTarget); }
	.buttons > .button { min-height: var(--MI-mobileTouchTarget); }
	.upper.hasCustomActions .customActions { max-width: 100%; }
}

.titleContainer {
	display: flex;
	align-items: center;
	min-width: 0;
	max-width: min(30vw, 400px);
	overflow: clip;
	white-space: nowrap;
	text-align: left;
	flex-shrink: 1;
	margin-left: 12px;

	// 返回按钮已经占据了左侧空间，标题不再需要额外缩进
	&.titleContainerWithBackButton {
		margin-left: 0;
	}
}

.titleAvatarContainer {
	$size: 32px;
	contain: strict;
	overflow: clip;
	width: $size;
	height: $size;
	padding: 8px;
	flex-shrink: 0;
}

.titleAvatar {
	width: 100%;
	height: 100%;
	pointer-events: none;
}

.titleIcon {
	margin-right: 8px;
	text-align: center;
}

.title {
	display: block;
	min-width: 0;
	font-weight: bold;
	line-height: 1.1;
	> span { display: block; }
}

.subtitle {
	color: var(--MI_THEME-fgTransparentWeak);
	font-size: 0.8em;
	font-weight: normal;
	white-space: nowrap;
	overflow: hidden;
	text-overflow: ellipsis;
}
</style>

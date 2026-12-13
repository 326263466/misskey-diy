<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<div ref="rootEl" data-popup-boundary :class="[$style.root, { [$style.contentCard]: contentCard, [$style.fillHeight]: contentCard && fillHeight, [$style.reachTop]: reachTop && reach > 0, [$style.pageScroll]: pageScroll }, reversed ? '_pageScrollableReversed' : '_pageScrollable']" :style="reachTop ? { scrollPaddingTop: 'var(--MI-pageScrollReach, 0px)' } : undefined" :data-sticky-container-header-height="reachTop && reach > 0 ? reach : undefined">
	<MkStickyContainer :data-page-header-frame="pageScroll || undefined" :class="contentCard && !fillHeight ? $style.cardShell : undefined" :stickyFooter="!paginationFooter">
		<template v-if="!hideHeader || $slots.header || $slots['header-after']" #header>
			<slot v-if="!hideHeader || $slots.header" name="header">
				<h1 v-if="adminHeading" :class="$style.adminHeading">{{ adminHeading }}</h1>
				<MkPageHeader v-if="prefer.s.showPageTabBarBottom && !tabsInline && (props.tabs?.length ?? 0) > 0" v-bind="pageHeaderPropsWithoutTabs" :class="{ [$style.stackedHeader]: $slots['header-after'] }">
					<template v-if="$slots['header-actions']" #actions><slot name="header-actions"></slot></template>
				</MkPageHeader>
				<MkPageHeader v-else v-model:tab="tab" v-bind="pageHeaderProps" :class="{ [$style.stackedHeader]: $slots['header-after'] }">
					<template v-if="$slots['header-actions']" #actions><slot name="header-actions"></slot></template>
				</MkPageHeader>
			</slot>
			<slot name="header-after"></slot>
		</template>
		<div ref="bodyEl" :class="[$style.body, { [$style.cardBody]: contentCard }]" :style="pendingHeight != null ? { minHeight: `${pendingHeight}px` } : undefined" data-page-body>
			<MkSwiper v-if="prefer.s.enableHorizontalSwipe && swipable && (props.tabs?.length ?? 1) > 1" v-model:tab="tab" :class="$style.swiper" :tabs="props.tabs ?? []">
				<div :class="$style.swiperBody" data-page-body><slot></slot></div>
			</MkSwiper>
			<slot v-else></slot>
		</div>
		<template #footer>
			<div v-if="contentCard && ($slots.footer || paginationFooter)" :class="[$style.cardFooter, { [$style.paginationFooter]: paginationFooter }]">
				<div v-if="paginationFooter" ref="paginationFooterEl" :class="$style.paginationTarget"></div>
				<slot name="footer"></slot>
			</div>
			<slot v-else name="footer"></slot>
			<div v-if="prefer.s.showPageTabBarBottom && !tabsInline && (props.tabs?.length ?? 0) > 0" :class="$style.footerTabs">
				<MkTabs v-model:tab="tab" :class="$style.footerTabItems" :tabs="props.tabs" :centered="true"/>
			</div>
		</template>
	</MkStickyContainer>
</div>
</template>

<script lang="ts" setup>
import { computed, inject, nextTick, onMounted, onUnmounted, provide, ref, useTemplateRef, watch } from 'vue';
import { getScrollContainer, scrollInContainer } from '@@/js/scroll.js';
import type { PageHeaderProps } from './MkPageHeader.vue';
import { useScrollToTop } from '@/composables/use-scroll-to-top.js';
import MkSwiper from '@/components/MkSwiper.vue';
import { useRouter } from '@/router.js';
import { prefer } from '@/preferences.js';
import MkTabs from '@/components/MkTabs.vue';
import { DI } from '@/di.js';

const props = withDefaults(defineProps<PageHeaderProps & {
	reversed?: boolean;
	swipable?: boolean;
	hideHeader?: boolean;
	contentCard?: boolean;
	/** 将主列表分页放入卡片页脚。 */
	paginationFooter?: boolean;
	fillHeight?: boolean;
	loading?: boolean;
	/** 普通页面随外层路由视口滚动，固定工作区可显式保留内部滚动。 */
	pageScroll?: boolean;
}>(), {
	reversed: false,
	swipable: true,
	hideHeader: false,
	contentCard: false,
	paginationFooter: false,
	fillHeight: false,
	loading: false,
	pageScroll: undefined,
	translucentOnScroll: undefined,
});

const inModal = inject(DI.inModal, false);
const showAdminHeading = inject(DI.adminPageHeading, false);
const pageMetadata = inject(DI.pageMetadata, null);
const adminHeading = computed(() => showAdminHeading && !props.hideTitle ? (props.overridePageMetadata ?? pageMetadata?.value)?.title : undefined);
provide(DI.adminPageHeading, false);
const parentStickyTop = inject(DI.currentStickyTop, ref(0));
const pageScroll = computed(() => props.pageScroll ?? !(inModal || props.fillHeight || props.reversed));

const pageHeaderProps = computed(() => {
	const { reversed, tab, hideHeader, contentCard, paginationFooter, fillHeight, loading, pageScroll: _pageScroll, ...rest } = props;
	return { ...rest, embedded: contentCard || rest.embedded, translucentOnScroll: rest.translucentOnScroll ?? pageScroll.value };
});

const pageHeaderPropsWithoutTabs = computed(() => {
	const { reversed, tabs, hideHeader, contentCard, paginationFooter, fillHeight, loading, pageScroll: _pageScroll, ...rest } = props;
	return { ...rest, embedded: contentCard || rest.embedded, translucentOnScroll: rest.translucentOnScroll ?? pageScroll.value };
});

const tab = defineModel<string>('tab');
const rootEl = useTemplateRef('rootEl');
const bodyEl = useTemplateRef('bodyEl');
const paginationFooterEl = useTemplateRef<HTMLElement>('paginationFooterEl');
// 每张页卡提供自己的目标，保留缓存页面和弹窗各自的分页状态。
provide(DI.pagePaginationFooter, computed(() => props.paginationFooter ? paginationFooterEl.value : null));
const resetScroll = useScrollToTop(rootEl);
const pageActive = inject(DI.pageActive, ref(true));
const cancelScrollRestore = inject(DI.routeScrollCancel, null);
const pendingHeight = ref<number | null>(null);
let tabChangeId = 0;

// 固定页头保留顶部留白并裁住正文；无固定页头时，内容可滚到外壳 header 下沿。
const reachTop = computed(() => !pageScroll.value && props.hideHeader && !props.reversed && !(props.contentCard && props.fillHeight));
const reach = ref(0);

function measureReach() {
	if (!reachTop.value) { reach.value = 0; return; }
	if (!rootEl.value || rootEl.value.getClientRects().length === 0) return;
	// 先读取不影响布局的滚动内边距，浏览器已将 rem 换算为 px。
	// 间距为零时不启用顶部延伸，保留嵌套页和移动端原有内边距、圆角。
	reach.value = parseFloat(window.getComputedStyle(rootEl.value).scrollPaddingTop) || 0;
}

const reachObserver = new ResizeObserver(measureReach);
onMounted(() => {
	if (!rootEl.value) return;
	reachObserver.observe(rootEl.value, { box: 'border-box' });
	measureReach();
});
watch(reachTop, measureReach, { flush: 'post' });
onUnmounted(() => reachObserver.disconnect());

watch(tab, async () => {
	const changeId = ++tabChangeId;
	if (pageScroll.value) scrollToTop();
	else resetScroll();
	// 异构标签可能重建整个列表，由页面明确提供加载状态来保留正文高度。
	pendingHeight.value = bodyEl.value?.getBoundingClientRect().height ?? null;
	await nextTick();
	if (changeId === tabChangeId && !props.loading) pendingHeight.value = null;
}, { flush: 'sync' });

watch(() => props.loading, loading => {
	if (!loading) pendingHeight.value = null;
}, { flush: 'post' });

const router = useRouter();

router.useListener('same', () => {
	if (!pageActive.value) return;
	cancelScrollRestore?.();
	scrollToTop();
});

function scrollToTop() {
	if (props.onScrollToTop) {
		props.onScrollToTop();
	} else if (rootEl.value) {
		const container = pageScroll.value ? getScrollContainer(rootEl.value) : rootEl.value;
		if (container) scrollInContainer(container, { top: 0, behavior: 'instant' });
	}
}

defineExpose({
	scrollToTop,
});
</script>

<style lang="scss" module>
@use "../../styles/page-header.scss";

.root {
	--MI-formGroupInset: 0px;
	--MI-formGroupRadius: initial;
	// Clip the scrolling content to the same outline as the stationary header.
	border-radius: var(--MI-pageHeaderRadius, var(--MI-cardRadius));
	isolation: isolate;
}

// 静止时内容位置不变；顶部改为直角，内容滚到 header 下时不留圆角缺口。
.root.reachTop {
	--MI-pageReachTop: var(--MI-pageScrollReach, 0px);
	margin-top: calc(-1 * var(--MI-pageReachTop));
	height: calc(100% + var(--MI-pageReachTop));
	box-sizing: border-box;
	padding-top: var(--MI-pageReachTop);
	scroll-padding-top: var(--MI-pageReachTop);
}

.root.reachTop:global(._pageScrollable) {
	border-start-start-radius: 0;
	border-start-end-radius: 0;
}

.body,
.swiper {
	min-height: calc(100cqh - (var(--MI-stickyTop, 0px) + var(--MI-stickyBottom, 0px)));
}

.body {
	--MI-pageScrollReach: 0px;
}

.root.pageScroll {
	--MI-pageReachTop: 0px;
	--MI-stickyTop: v-bind("parentStickyTop + 'px'");
	height: auto;
	margin-top: 0;
	padding-top: 0;
	overflow: visible;

	.body, .swiper { min-height: 0; }
}

// 同一自然滚动页面的嵌套页头共用视口顶部留白，避免每层重复扣除。
.root.pageScroll:not(.pageScroll .pageScroll) {
	--MI-pageStickyOffset: var(--MI-pageScrollReach, 0px);
}

.root:not(.pageScroll) {
	--MI-pageStickyOffset: 0px;
}

.contentCard {
	// 卡片背景只随内容延伸，滚动容器保留页面本来的底色。
	background: none;
}

.stackedHeader {
	--MI-pageHeaderGap: 0px;
}

.adminHeading {
	margin: 0;
	padding: 16px var(--MI-pageContentPadding, var(--MI-cardPadding)) 14px;
	border-bottom: var(--MI-divider);
	background: var(--MI-pageCardBg, var(--MI_THEME-panel));
	color: var(--MI_THEME-fgHighlighted);
	font-size: 1.08rem;
	font-weight: 600;
	line-height: 1.4;
	overflow-wrap: anywhere;
}

// contentCard 的视觉卡片壳：包住粘性页头、正文和页脚，高度跟随内容。
// overflow 用 clip 而不是 hidden，不会产生滚动容器，页头页脚的 sticky 仍相对外层滚动容器定位。
.cardShell {
	background: var(--MI-pageCardBg, var(--MI_THEME-panel));
	border-radius: var(--MI-pageHeaderRadius, var(--MI-cardRadius));
	overflow: clip;
}

.cardFooter {
	background: var(--MI-pageFooterBg, var(--MI_THEME-panel));
}

.paginationFooter {
	&:has(> .paginationTarget > :global(._pagination)) {
		border-top: var(--MI-divider);
		padding: 14px var(--MI-cardPadding);
	}

	// 空列表没有分页时，不留下空页脚或分割线。
	&:not(:has(> .paginationTarget > :global(._pagination))):has(> :only-child) {
		display: none;
	}
}

.paginationTarget {
	min-width: 0;
}

.cardBody {
	// 页面已有卡片时，主空状态的四周留白也由外层统一提供。
	--MI-pageStatePadding: 0px;
	// 折叠分组和表单链接抵消这一层内边距，自己的内容仍保留一次卡片留白。
	--MI-formGroupInset: var(--MI-pageContentPadding, var(--MI-cardPadding));
	display: flex;
	flex-direction: column;
	// 卡片贴内容高，不吃满滚动容器；需要占满整列的页面用 .fillHeight 恢复
	min-height: 0;
	padding: var(--MI-pageContentPadding, var(--MI-cardPadding));
	box-sizing: border-box;
	background: var(--MI_THEME-panel);

	// The outer card already owns all four content insets.
	> :global(._pageBody),
	.swiperBody > :global(._pageBody) {
		padding: 0;
	}

	// 普通 spacer 已建立自己的内容边界，不再沿用外层页卡的抵消距离。
	:global(._spacer) {
		--MI-formGroupInset: 0px;
	}

	> .swiper {
		flex: 1;
		min-height: 0;

		// Carry the available card height through the swipe transition wrapper.
		> div,
		.swiperBody {
			display: flex;
			flex: 1;
			flex-direction: column;
			min-width: 0;
		}
	}
}

// 聊天会话等需要占满整列的卡片：背景回到滚动容器，正文恢复满高拉伸
// （优先级需高于 .cardBody 的 min-height: 0）
.fillHeight {
	background: var(--MI-pageCardBg, var(--MI_THEME-panel));
	border-radius: var(--MI-cardRadius);

	.body {
		min-height: calc(100cqh - (var(--MI-stickyTop, 0px) + var(--MI-stickyBottom, 0px)));
	}
}

.footerTabs {
	@include page-header.surface;

	> .footerTabItems {
		--height: var(--MI-pageTabHeight);
		font-size: inherit;
	}
}
</style>

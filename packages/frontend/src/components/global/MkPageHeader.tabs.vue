<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<div :class="$style.tabs" @wheel="onTabWheel">
	<div ref="tabsScroller" :class="$style.tabsScroller" @scroll="updateScrollButtons">
		<div ref="tabsInner" class="_tabList" :class="$style.tabsInner">
			<button
				v-for="t in tabs"
				:key="t.key"
				type="button"
				class="_button _tabUnderline"
				:class="[$style.tab, {
					[$style.active]: t.key != null && t.key === props.tab,
					[$style.animate]: prefer.s.animation,
					_tabUnderlineAnimated: prefer.s.animation,
				}]"
				:aria-label="t.title"
				:aria-pressed="t.key != null && t.key === props.tab"
				@mousedown="(ev) => onTabMousedown(t, ev)"
				@click="(ev) => onTabClick(t, ev)"
			>
				<div :class="$style.tabInner">
					<i v-if="t.icon" :class="[$style.tabIcon, t.icon]"></i>
					<div
						v-if="!t.iconOnly || (!prefer.s.animation && t.key === tab)"
						:class="$style.tabTitle"
					>
						{{ t.title }}
					</div>
					<Transition
						v-else mode="in-out" @enter="enter" @afterEnter="afterEnter" @leave="leave"
						@afterLeave="afterLeave"
					>
						<div v-show="t.key === tab" :class="[$style.tabTitle, $style.animate]">{{ t.title }}</div>
					</Transition>
				</div>
			</button>
		</div>
	</div>
	<button v-if="canScrollLeft" v-tooltip="i18n.ts.scrollLeft" type="button" class="_button" :class="[$style.scrollButton, $style.scrollLeft]" :aria-label="i18n.ts.scrollLeft" @click="scrollTabs(-1)"><i class="ti ti-chevron-left" aria-hidden="true"></i></button>
	<button v-if="canScrollRight" v-tooltip="i18n.ts.scrollRight" type="button" class="_button" :class="[$style.scrollButton, $style.scrollRight]" :aria-label="i18n.ts.scrollRight" @click="scrollTabs(1)"><i class="ti ti-chevron-right" aria-hidden="true"></i></button>
</div>
</template>

<script lang="ts">
export type Tab = {
	key: string;
	onClick?: (ev: PointerEvent) => void;
	iconOnly?: boolean;
	title: string;
	icon?: string;
};
</script>

<script lang="ts" setup>
import { onMounted, onUnmounted, ref, useTemplateRef, watch } from 'vue';
import { i18n } from '@/i18n.js';
import { prefer } from '@/preferences.js';

const props = withDefaults(defineProps<{
	tabs?: Tab[];
	tab?: string;
	rootEl?: HTMLElement | null;
}>(), {
	tabs: () => ([] as Tab[]),
});

const emit = defineEmits<{
	(ev: 'update:tab', key: string): void;
	(ev: 'tabClick', key: string): void;
}>();

let pointerDownOnActiveTab: boolean | null = null;

const tabsScroller = useTemplateRef<HTMLElement>('tabsScroller');
const tabsInner = useTemplateRef<HTMLElement>('tabsInner');
const canScrollLeft = ref(false);
const canScrollRight = ref(false);
let resizeObserver: ResizeObserver | undefined;

function updateScrollButtons() {
	const scroller = tabsScroller.value;
	if (!scroller) return;
	canScrollLeft.value = scroller.scrollLeft > 1;
	canScrollRight.value = scroller.scrollWidth - scroller.clientWidth - scroller.scrollLeft > 1;
}

function scrollTabs(direction: number) {
	const scroller = tabsScroller.value;
	if (!scroller) return;
	const animated = prefer.s.animation && !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
	scroller.scrollBy({ left: direction * scroller.clientWidth * 0.8, behavior: animated ? 'smooth' : 'instant' });
}

function scrollToActiveTab() {
	const scroller = tabsScroller.value;
	const activeTab = tabsInner.value?.children[props.tabs.findIndex(t => t.key === props.tab)];
	if (!scroller || !activeTab) return;
	const bounds = activeTab.getBoundingClientRect();
	// 只移动标签栏，避免把固定页头所在的正文一起滚动。
	scroller.scrollLeft += bounds.left - scroller.getBoundingClientRect().left + (bounds.width - scroller.clientWidth) / 2;
}

watch([() => props.tab, () => props.tabs], scrollToActiveTab, { flush: 'post' });

onMounted(() => {
	resizeObserver = new ResizeObserver(() => {
		scrollToActiveTab();
		updateScrollButtons();
	});
	if (tabsScroller.value) resizeObserver.observe(tabsScroller.value);
	if (tabsInner.value) resizeObserver.observe(tabsInner.value);
	updateScrollButtons();
});

onUnmounted(() => resizeObserver?.disconnect());

function onTabMousedown(tab: Tab, ev: MouseEvent): void {
	// ユーザビリティの観点からmousedown時にはonClickは呼ばない
	if (ev.button === 0) pointerDownOnActiveTab = tab.key === props.tab;
	if (ev.button === 0 && tab.key && tab.key !== props.tab) {
		emit('update:tab', tab.key);
	}
}

function onTabClick(t: Tab, ev: PointerEvent): void {
	// mousedown 已切换选中项；只有原本选中的标签才触发返回顶部。
	if (pointerDownOnActiveTab ?? t.key === props.tab) emit('tabClick', t.key);
	pointerDownOnActiveTab = null;

	if (t.onClick) {
		ev.preventDefault();
		ev.stopPropagation();
		t.onClick(ev);
	}

	if (t.key && t.key !== props.tab) {
		emit('update:tab', t.key);
	}
}

function onTabWheel(ev: WheelEvent) {
	const scroller = tabsScroller.value;
	if (!scroller || ev.deltaY === 0 || ev.deltaX !== 0) return;
	const previousLeft = scroller.scrollLeft;
	scroller.scrollBy({ left: ev.deltaY, behavior: 'instant' });
	// 仅消费实际横向滚动，标签不溢出或已到边界时交给正文。
	if (scroller.scrollLeft === previousLeft) return;
	ev.preventDefault();
	ev.stopPropagation();
}

function enter(el: Element) {
	if (!(el instanceof HTMLElement)) return;
	const elementWidth = el.getBoundingClientRect().width;
	el.style.width = '0';
	el.style.paddingLeft = '0';
	el.offsetWidth; // reflow
	el.style.width = `${elementWidth}px`;
	el.style.paddingLeft = '';
}

function afterEnter(el: Element) {
	if (!(el instanceof HTMLElement)) return;
	el.style.width = '';
}

function leave(el: Element) {
	if (!(el instanceof HTMLElement)) return;
	const elementWidth = el.getBoundingClientRect().width;
	el.style.width = `${elementWidth}px`;
	el.style.paddingLeft = '';
	el.offsetWidth; // reflow
	el.style.width = '0';
	el.style.paddingLeft = '0';
}

function afterLeave(el: Element) {
	if (!(el instanceof HTMLElement)) return;
	el.style.width = '';
}

</script>

<style lang="scss" module>
.tabs {
	display: block;
	position: relative;
	margin: 0;
	height: var(--height);
	font-size: 1em;
	text-align: left;
	overflow: hidden;
}

.tabsScroller {
	height: 100%;
	overflow-x: auto;
	overflow-y: hidden;
	scrollbar-width: none;
}

.scrollButton {
	position: absolute;
	top: 0;
	z-index: 1;
	display: grid;
	place-items: center;
	width: 32px;
	height: 100%;
	background: var(--MI_THEME-panel);
	color: var(--MI_THEME-fgTransparent);
	outline-offset: -3px;

	&:hover {
		color: var(--MI_THEME-fgHighlighted);
	}
}

.scrollLeft {
	left: 0;
	box-shadow: 8px 0 12px var(--MI_THEME-panel);
}

.scrollRight {
	right: 0;
	box-shadow: -8px 0 12px var(--MI_THEME-panel);
}

.tabsInner {
	display: inline-flex;
	height: var(--height);
	white-space: nowrap;
}

.tab {
	display: inline-block;
	position: relative;
	padding: 0;
	border: 0;
	height: 100%;
	font-weight: normal;

	&:hover > .tabInner {
		color: var(--MI_THEME-fg);
	}

	&.active {
		--MI-tabUnderlineOpacity: 1;

		> .tabInner {
			color: var(--MI-pageHeaderTabActiveColor, var(--MI_THEME-accent));
		}
	}

	&.animate > .tabInner {
		@media (prefers-reduced-motion: no-preference) {
			transition: color 0.15s ease;
		}
	}
}

.tabInner {
	display: flex;
	align-items: center;
	color: var(--MI-pageHeaderTabColor, var(--MI_THEME-fgTransparentWeak));
}

.tabIcon + .tabTitle {
	padding-left: 4px;
}

.tabTitle {
	overflow: hidden;

	&.animate {
		@media (prefers-reduced-motion: no-preference) {
			transition: width .15s ease, padding-left .15s ease;
		}
	}
}

</style>

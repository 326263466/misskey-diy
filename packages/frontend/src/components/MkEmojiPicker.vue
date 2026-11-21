<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<div ref="rootEl" tabindex="-1" :class="[$style.root, $style['s' + size], $style['w' + width], $style['h' + height], { [$style.asDrawer]: asDrawer, [$style.asWindow]: asWindow, [$style.animated]: animationEnabled }]" :style="{ maxHeight: maxHeight ? maxHeight + 'px' : undefined }">
	<nav class="_tabList" :class="$style.types" :aria-label="i18n.ts._emojiPicker.unicodeTab">
		<button type="button" class="_button _tabUnderline" :class="[$style.typeButton, { [$style.active]: activeTab === 'unicode', _tabUnderlineAnimated: animationEnabled }]" :aria-pressed="activeTab === 'unicode'" @click="selectTab('unicode')">{{ i18n.ts._emojiPicker.unicodeTab }}</button>
		<button v-if="hasCustomEmojis" type="button" class="_button _tabUnderline" :class="[$style.typeButton, { [$style.active]: activeTab === 'custom', _tabUnderlineAnimated: animationEnabled }]" :aria-pressed="activeTab === 'custom'" @click="selectTab('custom')">{{ i18n.ts._emojiPicker.customTab }}</button>
	</nav>
	<div :class="$style.search">
		<i class="ti ti-search" aria-hidden="true"></i>
		<input
			ref="searchEl"
			:value="q"
			data-prevent-emoji-insert
			:placeholder="i18n.ts.search"
			:aria-label="i18n.ts.search"
			type="search"
			autocapitalize="off"
			@input="input()"
			@compositionstart="composing = true"
			@compositionend="composing = false; input()"
			@paste.stop="paste"
			@keydown="onKeydown"
		>
	</div>
	<div :class="$style.main">
		<div ref="emojisEl" class="emojis" :class="$style.emojis" tabindex="-1" :data-emoji-group="searchedQuery ? 'search' : activeGroup" @scroll.passive="onEmojiScroll" @pointermove.passive="rememberTooltipPointer" @pointerleave="clearTooltipPointer" @pointerdown="clearTooltipPointer">
			<section v-if="searchedQuery">
				<div v-if="searchResultCustom.length > 0" class="body">
					<button
						v-for="emoji in searchResultCustom"
						:key="emoji.name"
						v-tooltip.emoji.compact="getKey(emoji)"
						class="_button item"
						:disabled="!canReact(emoji)"
						tabindex="0"
						@click="chosen(emoji, $event)"
					>
						<MkCustomEmoji class="emoji" :name="emoji.name" :fallbackToImage="true"/>
					</button>
				</div>
				<div v-if="searchResultUnicode.length > 0" class="body">
					<button
						v-for="emoji in searchResultUnicode"
						:key="emoji.name"
						v-tooltip.emoji.compact="getKey(emoji)"
						class="_button item"
						tabindex="0"
						@click="chosen(emoji, $event)"
					>
						<MkEmoji class="emoji" :emoji="emoji.char"/>
					</button>
				</div>
				<div v-if="searchResultCustom.length === 0 && searchResultUnicode.length === 0" :class="$style.empty">{{ i18n.ts.notFound }}</div>
			</section>

			<div v-else>
				<section v-if="hasRecentEmojis" data-emoji-category-group="recent">
					<section v-if="showPinned && pinnedEmojisDef?.length">
						<div class="body">
							<button
								v-for="emoji in pinnedEmojisDef"
								:key="getKey(emoji)"
								v-tooltip.emoji.compact="getKey(emoji)"
								:data-emoji="getKey(emoji)"
								class="_button item"
								:disabled="!canReact(emoji)"
								tabindex="0"
								@click="chosen(emoji, $event)"
							>
								<MkCustomEmoji v-if="!emoji.hasOwnProperty('char')" class="emoji" :name="getKey(emoji)" :normal="true"/>
								<MkEmoji v-else class="emoji" :emoji="getKey(emoji)" :normal="true"/>
							</button>
						</div>
					</section>

					<section v-if="recentlyUsedEmojisDef.length > 0">
						<header class="title"><i class="ti ti-clock ti-fw" aria-hidden="true"></i> {{ i18n.ts.recentUsed }}</header>
						<div v-if="recentlyUsedEmojisDef.length > 0" class="body">
							<button
								v-for="emoji in recentlyUsedEmojisDef"
								:key="getKey(emoji)"
								v-tooltip.emoji.compact="getKey(emoji)"
								class="_button item"
								:disabled="!canReact(emoji)"
								:data-emoji="getKey(emoji)"
								@click="chosen(emoji, $event)"
							>
								<MkCustomEmoji v-if="!emoji.hasOwnProperty('char')" class="emoji" :name="getKey(emoji)" :normal="true"/>
								<MkEmoji v-else class="emoji" :emoji="getKey(emoji)" :normal="true"/>
							</button>
						</div>
					</section>
				</section>

				<template v-if="activeTab === 'custom'">
					<section v-for="group in customGroupSections" :key="`custom:${group.folder.value}`" :data-emoji-category-group="`custom:${group.folder.value}`">
						<XSection
							continuous
							:initialShown="true"
							:emojis="group.emojis"
							:disabledEmojis="group.disabledEmojis"
							:hasChildSection="group.folder.children.length !== 0"
							:customEmojiTree="group.folder.children"
							:canReact="canReact"
							@chosen="chosen"
						>
							<i class="ti ti-folder ti-fw" aria-hidden="true"></i> {{ group.folder.value || i18n.ts.other }}
						</XSection>
					</section>
				</template>
				<template v-else>
					<XSection
						v-for="category in categories"
						:key="`unicode:${category}`"
						:data-emoji-category-group="`unicode:${category}`"
						continuous
						:initialShown="true"
						:emojis="emojiCharByCategory.get(category) ?? []"
						@chosen="chosen"
					>
						<i :class="unicodeCategoryIcons[category]" aria-hidden="true"></i> {{ i18n.ts._emojiCategories[category] }}
					</XSection>
				</template>
			</div>
		</div>
	</div>
	<nav :class="$style.toolbar" :aria-label="i18n.ts.category">
		<div ref="categoriesEl" :class="[$style.categories, { [$style.overflowing]: categoriesOverflowing }]" @pointerdown.passive="onCategoryPointerDown" @keydown.passive="onCategoryKeydown" @scrollend.passive="onCategoryScrollEnd" @wheel="onCategoryWheel">
			<button v-if="hasRecentEmojis" v-tooltip="i18n.ts.recentUsed" type="button" class="_button" :class="[$style.toolbarButton, { [$style.active]: !searchedQuery && activeGroup === 'recent' }]" :aria-label="i18n.ts.recentUsed" :aria-pressed="!searchedQuery && activeGroup === 'recent'" @click="selectGroup('recent')"><i class="ti ti-clock" aria-hidden="true"></i></button>
			<template v-if="activeTab === 'unicode'">
				<button v-for="category in categories" :key="category" v-tooltip="i18n.ts._emojiCategories[category]" type="button" class="_button" :class="[$style.toolbarButton, { [$style.active]: !searchedQuery && activeGroup === `unicode:${category}` }]" :aria-label="i18n.ts._emojiCategories[category]" :aria-pressed="!searchedQuery && activeGroup === `unicode:${category}`" @click="selectGroup(`unicode:${category}`)"><i :class="unicodeCategoryIcons[category]" aria-hidden="true"></i></button>
			</template>
			<template v-else>
				<button v-for="folder in customGroups" :key="folder.value" v-tooltip="folder.value || i18n.ts.other" type="button" class="_button" :class="[$style.toolbarButton, { [$style.active]: !searchedQuery && activeGroup === `custom:${folder.value}` }]" :aria-label="folder.value || i18n.ts.other" :aria-pressed="!searchedQuery && activeGroup === `custom:${folder.value}`" @click="selectGroup(`custom:${folder.value}`)"><i class="ti ti-folder" aria-hidden="true"></i></button>
			</template>
		</div>
		<button v-tooltip="i18n.ts.settings" type="button" class="_button" :class="[$style.toolbarButton, $style.settingsButton]" :aria-label="i18n.ts.settings" @click="settings"><i class="ti ti-adjustments-horizontal" aria-hidden="true"></i></button>
	</nav>
</div>
</template>

<script lang="ts" setup>
import { ref, useTemplateRef, computed, watch, nextTick, onMounted, onBeforeUnmount } from 'vue';
import * as Misskey from 'misskey-js';
import {
	emojilist,
	emojiCharByCategory,
	unicodeEmojiCategories as categories,
	getUnicodeEmoji,
} from '@@/js/emojilist.js';
import type {
	UnicodeEmojiDef,
	CustomEmojiFolderTree,
} from '@@/js/emojilist.js';
import XSection from '@/components/MkEmojiPicker.section.vue';
import MkRippleEffect from '@/components/MkRippleEffect.vue';
import * as os from '@/os.js';
import { i18n } from '@/i18n.js';
import { store } from '@/store.js';
import { customEmojiCategories, customEmojis, customEmojisMap } from '@/custom-emojis.js';
import { $i } from '@/i.js';
import { checkReactionPermissions } from '@/utility/check-reaction-permissions.js';
import { prefer } from '@/preferences.js';
import { useRouter } from '@/router.js';
import { haptic } from '@/utility/haptic.js';
import { refreshTooltipAtPointer } from '@/directives/tooltip.js';
import { LOCAL_SEARCH_DELAY } from '@/composables/use-search-query.js';

const router = useRouter();

const props = withDefaults(defineProps<{
	showPinned?: boolean;
	autoFocus?: boolean;
	compact?: boolean;
	pinnedEmojis?: string[];
	maxHeight?: number;
	asDrawer?: boolean;
	asWindow?: boolean;
	asReactionPicker?: boolean; // 今は使われてないが将来的に使いそう
	targetNote?: Misskey.entities.Note | null;
}>(), {
	showPinned: true,
	autoFocus: true,
	compact: false,
});

const emit = defineEmits<{
	(ev: 'chosen', v: string): void;
	(ev: 'esc'): void;
}>();

const rootEl = useTemplateRef('rootEl');
const searchEl = useTemplateRef('searchEl');
const emojisEl = useTemplateRef('emojisEl');
const categoriesEl = useTemplateRef('categoriesEl');
const categoriesOverflowing = ref(false);

const {
	animation: animationPreference,
	emojiPickerScale,
	emojiPickerWidth,
	emojiPickerHeight,
} = prefer.r;

const reducedMotionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
const reducedMotion = ref(reducedMotionQuery.matches);
const animationEnabled = computed(() => animationPreference.value && !reducedMotion.value);

function updateReducedMotion() {
	reducedMotion.value = reducedMotionQuery.matches;
}

const recentlyUsedEmojis = store.r.recentlyUsedEmojis;
const pinned = computed(() => props.pinnedEmojis);
type EmojiTab = 'unicode' | 'custom';
const activeTab = ref<EmojiTab>('unicode');

function matchesActiveTab(emoji: string): boolean {
	return emoji.includes(':') === (activeTab.value === 'custom');
}

const recentlyUsedEmojisDef = computed(() => {
	return recentlyUsedEmojis.value.filter(matchesActiveTab).slice(0, (4 + emojiPickerWidth.value) * 2).map(getDef);
});
const pinnedEmojisDef = computed(() => {
	return pinned.value?.filter(matchesActiveTab).map(getDef);
});
const hasRecentEmojis = computed(() => (props.showPinned && (pinnedEmojisDef.value?.length ?? 0) > 0) || recentlyUsedEmojisDef.value.length > 0);

const size = computed(() => emojiPickerScale.value);
const width = computed(() => emojiPickerWidth.value);
const height = computed(() => emojiPickerHeight.value);
const q = ref<string>('');
const searchedQuery = ref('');
let searchTimer: number | undefined;
const composing = ref(false);
const searchResultCustom = ref<Misskey.entities.EmojiSimple[]>([]);
const searchResultUnicode = ref<UnicodeEmojiDef[]>([]);
type EmojiGroup = 'recent' | `custom:${string}` | `unicode:${typeof categories[number]}`;
const activeGroup = ref<EmojiGroup>('recent');

const unicodeCategoryIcons: Record<typeof categories[number], string> = {
	face: 'ti ti-mood-smile ti-fw',
	people: 'ti ti-user ti-fw',
	animals_and_nature: 'ti ti-paw ti-fw',
	food_and_drink: 'ti ti-tools-kitchen-2 ti-fw',
	activity: 'ti ti-ball-football ti-fw',
	travel_and_places: 'ti ti-plane ti-fw',
	objects: 'ti ti-bulb ti-fw',
	symbols: 'ti ti-heart ti-fw',
	flags: 'ti ti-flag ti-fw',
};

function parseAndMergeCategories(input: string, root: CustomEmojiFolderTree): CustomEmojiFolderTree {
	const parts = input.split('/').map(p => p.trim());
	let currentNode: CustomEmojiFolderTree = root;

	for (const [index, part] of parts.entries()) {
		let existingNode = currentNode.children.find((node) => node.value === part);

		if (!existingNode) {
			const newNode: CustomEmojiFolderTree = { value: part, category: index === parts.length - 1 ? input : parts.slice(0, index + 1).join('/'), children: [] };
			currentNode.children.push(newNode);
			existingNode = newNode;
		}

		currentNode = existingNode;
	}

	return currentNode;
}

const customEmojiFolderRoot = computed(() => {
	const root: CustomEmojiFolderTree = { value: '', category: '', children: [] };
	for (const category of customEmojiCategories.value) {
		if (category !== null) parseAndMergeCategories(category, root);
	}
	parseAndMergeCategories('', root);
	return root;
});

// 只列出有表情的顶层文件夹，避免分类入口跳到空分组。
const customGroups = computed(() => customEmojiFolderRoot.value.children.filter(node => node.children.length > 0 || customEmojis.value.some(e => filterCategory(e, node.value))));
const customGroupSections = computed(() => customGroups.value.map(folder => {
	const emojis = customEmojis.value.filter(emoji => filterCategory(emoji, folder.value));
	return { folder, emojis: emojis.map(emoji => `:${emoji.name}:`), disabledEmojis: emojis.filter(emoji => !canReact(emoji)).map(emoji => `:${emoji.name}:`) };
}));
const hasCustomEmojis = computed(() => customGroups.value.length > 0 || recentlyUsedEmojis.value.some(emoji => emoji.includes(':')) || (props.showPinned && (pinned.value?.some(emoji => emoji.includes(':')) ?? false)));

let groupSelectionRequest = 0;
let contentAnimation: Animation | null = null;
let emojiSelectionTop: number | null = null;
let categoryCenterRequest = 0;
let categoryScrollTarget: number | null = null;
let categoryPointerDown = false;
let categoryCentering = false;
let categoriesResizeObserver: ResizeObserver | null = null;

function cancelContentAnimation() {
	contentAnimation?.cancel();
	contentAnimation = null;
}

function stopEmojiScroll() {
	emojiSelectionTop = null;
	const scroller = emojisEl.value;
	scroller?.scrollTo({ top: scroller.scrollTop, behavior: 'instant' });
}

function stopCategoryScroll() {
	categoryCenterRequest++;
	categoryScrollTarget = null;
	const scroller = categoriesEl.value;
	scroller?.scrollTo({ left: scroller.scrollLeft, behavior: 'instant' });
}

function onCategoryScrollEnd() {
	categoryScrollTarget = null;
}

function onCategoryPointerDown(event: PointerEvent) {
	categoryPointerDown = true;
	if (event.pointerType !== 'mouse') stopCategoryScroll();
}

function onCategoryPointerUp() {
	categoryPointerDown = false;
}

function onCategoryKeydown(event: KeyboardEvent) {
	if (['ArrowLeft', 'ArrowRight', 'Home', 'End', 'PageUp', 'PageDown', 'Tab'].includes(event.key)) stopCategoryScroll();
}

function scrollCategories(left: number, animate = true) {
	const scroller = categoriesEl.value;
	if (!scroller) return;
	if (!animate || !animationEnabled.value) {
		categoryScrollTarget = null;
		scroller.scrollTo({ left, behavior: 'instant' });
		return;
	}
	if (categoryScrollTarget != null && Math.abs(categoryScrollTarget - left) < 1) return;
	if (categoryScrollTarget == null && Math.abs(scroller.scrollLeft - left) < 1) return;
	categoryScrollTarget = left;
	// 同一目标不重启动画，让浏览器连续滑动到中心。
	scroller.scrollTo({ left, behavior: 'smooth' });
}

function onCategoryWheel(event: WheelEvent) {
	if (event.defaultPrevented || event.ctrlKey || event.metaKey) return;
	const scroller = categoriesEl.value;
	if (!scroller) return;
	if (event.deltaX !== 0) {
		categoryCenterRequest++;
		categoryScrollTarget = null;
		return;
	}
	if (event.deltaY === 0) return;
	const animate = event.deltaMode !== WheelEvent.DOM_DELTA_PIXEL || Math.abs(event.deltaY) >= 40;
	if (!animate) stopCategoryScroll();
	const unit = event.deltaMode === WheelEvent.DOM_DELTA_LINE ? 24 : event.deltaMode === WheelEvent.DOM_DELTA_PAGE ? scroller.clientWidth : 1;
	const previous = categoryScrollTarget != null && (categoryScrollTarget - scroller.scrollLeft) * event.deltaY > 0 ? categoryScrollTarget : scroller.scrollLeft;
	const left = Math.max(0, Math.min(scroller.scrollWidth - scroller.clientWidth, previous + event.deltaY * unit));
	if (left === previous && Math.abs(scroller.scrollLeft - left) < 1) return;
	categoryCenterRequest++;
	// 小幅连续输入跟手，离散滚轮累积到同一动画。
	scrollCategories(left, animate);
	event.preventDefault();
	event.stopPropagation();
}

function getElementScale(element: HTMLElement, axis: 'width' | 'height', renderedSize: number) {
	const style = getComputedStyle(element);
	// offsetWidth/Height 会取整，长距离定位应使用精确的 CSS 盒尺寸。
	let layoutSize = parseFloat(style[axis]);
	if (style.boxSizing !== 'border-box') {
		layoutSize += axis === 'width'
			? parseFloat(style.paddingLeft) + parseFloat(style.paddingRight) + parseFloat(style.borderLeftWidth) + parseFloat(style.borderRightWidth)
			: parseFloat(style.paddingTop) + parseFloat(style.paddingBottom) + parseFloat(style.borderTopWidth) + parseFloat(style.borderBottomWidth);
	}
	return layoutSize > 0 && renderedSize > 0 ? renderedSize / layoutSize : 1;
}

async function centerActiveCategory(animate = true) {
	const request = ++categoryCenterRequest;
	await nextTick();
	if (disposed || request !== categoryCenterRequest) return;
	const scroller = categoriesEl.value;
	if (!scroller || scroller.clientWidth === 0) return;
	const buttons = Array.from(scroller.querySelectorAll<HTMLButtonElement>('button'));
	let viewport = scroller.getBoundingClientRect();
	let scale = getElementScale(scroller, 'width', viewport.width);
	const gap = parseFloat(getComputedStyle(scroller).columnGap) || 0;
	// 判定只计算按钮，末尾留白不参与，避免本来能放下的分类被挤出去。
	const naturalWidth = buttons.reduce((total, button) => {
		const style = getComputedStyle(button);
		return total + button.getBoundingClientRect().width / scale + parseFloat(style.marginLeft) + parseFloat(style.marginRight);
	}, Math.max(0, buttons.length - 1) * gap);
	const overflowing = naturalWidth > scroller.clientWidth + 0.5;
	if (categoriesOverflowing.value !== overflowing) {
		categoriesOverflowing.value = overflowing;
		await nextTick();
		if (disposed || request !== categoryCenterRequest) return;
		viewport = scroller.getBoundingClientRect();
		scale = getElementScale(scroller, 'width', viewport.width);
	}
	if (!overflowing) {
		scrollCategories(0, false);
		return;
	}
	if (categoryPointerDown) return;
	if (!categoryCentering) {
		// 首次打开和切换标签时从左按原顺序展示，点击分类后再居中。
		scrollCategories(0, false);
		return;
	}
	const active = buttons.find(button => button.getAttribute('aria-pressed') === 'true');
	if (!active) return;
	const button = active.getBoundingClientRect();
	// 只移动分类栏，弹出缩放期间换回布局坐标，不影响页面和表情列表。
	const centerTarget = scroller.scrollLeft + (button.left + button.width / 2 - viewport.left - viewport.width / 2) / scale;
	const naturalMax = Math.max(0, scroller.scrollWidth - scroller.clientWidth);
	const left = Math.max(0, Math.min(naturalMax, centerTarget));
	scrollCategories(left, animate);
}

function animateContent(tab?: EmojiTab) {
	const content = emojisEl.value?.firstElementChild;
	if (!(content instanceof HTMLElement) || !animationEnabled.value || typeof content.animate !== 'function') return;
	// 正文直接定位，避免经过的虚拟行拖慢分类栏滑动。
	const animation = content.animate(tab ? [
		{ opacity: 0.65, transform: `translateX(${tab === 'custom' ? 8 : -8}px)` },
		{ opacity: 1, transform: 'translateX(0)' },
	] : [
		{ opacity: 0.75 },
		{ opacity: 1 },
	], { duration: tab ? 160 : 120, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' });
	contentAnimation = animation;
	void animation.finished.then(() => {
		if (contentAnimation !== animation) return;
		contentAnimation = null;
		animation.cancel();
		refreshScrolledTooltip();
	}, () => {
		if (contentAnimation === animation) contentAnimation = null;
	});
}

async function selectTab(tab: EmojiTab) {
	const changed = activeTab.value !== tab;
	activeTab.value = tab;
	const positioning = selectGroup(hasRecentEmojis.value ? 'recent' : tab === 'custom' ? `custom:${customGroups.value[0]?.value ?? ''}` : 'unicode:face', false);
	const request = groupSelectionRequest;
	await positioning;
	if (disposed || request !== groupSelectionRequest || !changed) return;
	animateContent(tab);
}

watch(hasCustomEmojis, available => {
	if (!available && activeTab.value === 'custom') void selectTab('unicode');
});

async function selectGroup(group: EmojiGroup, animate = true) {
	const request = ++groupSelectionRequest;
	categoryCentering = animate;
	cancelContentAnimation();
	stopEmojiScroll();
	activeGroup.value = group;
	if (q.value !== '') {
		q.value = '';
		if (searchEl.value) searchEl.value.value = '';
	}
	await nextTick();
	if (disposed || request !== groupSelectionRequest || q.value !== '') return;
	const scroller = emojisEl.value;
	const target = Array.from(scroller?.querySelectorAll<HTMLElement>('[data-emoji-category-group]') ?? []).find(section => section.dataset.emojiCategoryGroup === group);
	if (!scroller || !target) return;
	const viewport = scroller.getBoundingClientRect();
	const scale = getElementScale(scroller, 'height', viewport.height);
	const top = scroller.scrollTop + (target.getBoundingClientRect().top - viewport.top) / scale;
	scroller.scrollTo({ top, behavior: 'instant' });
	emojiSelectionTop = scroller.scrollTop;
	onEmojiScroll();
	if (animate) animateContent();
	void centerActiveCategory();
}

watch([activeGroup, activeTab, searchedQuery, hasRecentEmojis, customGroups], () => {
	void centerActiveCategory();
}, { flush: 'post' });

watch(animationEnabled, enabled => {
	if (enabled) return;
	cancelContentAnimation();
	stopCategoryScroll();
	void centerActiveCategory(false);
}, { flush: 'sync' });

let scrollFrame: number | null = null;
let tooltipFrame: number | null = null;
let tooltipPointer: { x: number; y: number } | null = null;
let disposed = false;

function rememberTooltipPointer(event: PointerEvent) {
	if (event.pointerType === 'touch') return;
	tooltipPointer = { x: event.clientX, y: event.clientY };
}

function clearTooltipPointer() {
	tooltipPointer = null;
	if (tooltipFrame != null) cancelAnimationFrame(tooltipFrame);
	tooltipFrame = null;
}

function refreshScrolledTooltip() {
	if (disposed || tooltipPointer == null || tooltipFrame != null) return;
	// 分段虚拟列表在第一帧更新可见行，下一帧再识别鼠标下的新按钮。
	tooltipFrame = requestAnimationFrame(() => {
		tooltipFrame = requestAnimationFrame(() => {
			tooltipFrame = null;
			void nextTick(() => {
				if (disposed || tooltipPointer == null || emojisEl.value == null) return;
				refreshTooltipAtPointer(emojisEl.value, tooltipPointer.x, tooltipPointer.y);
			});
		});
	});
}

function onEmojiScroll() {
	refreshScrolledTooltip();
	if (disposed || scrollFrame != null || q.value) return;
	scrollFrame = requestAnimationFrame(() => {
		scrollFrame = null;
		const scroller = emojisEl.value;
		if (!scroller || q.value) return;
		const scrollTop = scroller.getBoundingClientRect().top;
		for (const title of scroller.querySelectorAll<HTMLElement>('header.title')) {
			const rect = title.getBoundingClientRect();
			title.classList.toggle('stuck', Math.abs(rect.top - scrollTop) < 1);
		}
		const top = scrollTop + 33;
		const sections = Array.from(scroller.querySelectorAll<HTMLElement>('[data-emoji-category-group]'));
		const current = sections.findLast(section => section.getBoundingClientRect().top <= top) ?? sections[0];
		// 短分类可能只能滚到列表底部，保留用户选中的分类。
		if (emojiSelectionTop != null && Math.abs(scroller.scrollTop - emojiSelectionTop) < 1) return;
		emojiSelectionTop = null;
		if (current?.dataset.emojiCategoryGroup) activeGroup.value = current.dataset.emojiCategoryGroup as EmojiGroup;
	});
}

watch(q, async query => {
	if (query) return;
	await nextTick();
	onEmojiScroll();
});

onBeforeUnmount(() => {
	disposed = true;
	groupSelectionRequest++;
	categoryCenterRequest++;
	cancelContentAnimation();
	stopEmojiScroll();
	stopCategoryScroll();
	categoriesResizeObserver?.disconnect();
	reducedMotionQuery.removeEventListener('change', updateReducedMotion);
	window.removeEventListener('pointerup', onCategoryPointerUp);
	window.removeEventListener('pointercancel', onCategoryPointerUp);
	window.clearTimeout(searchTimer);
	if (scrollFrame != null) cancelAnimationFrame(scrollFrame);
	clearTooltipPointer();
});

watch([q, composing], ([query, isComposing]) => {
	window.clearTimeout(searchTimer);
	searchTimer = undefined;
	if (isComposing) return;
	if (query === '') {
		search(query);
		return;
	}
	groupSelectionRequest++;
	cancelContentAnimation();
	stopEmojiScroll();
	searchTimer = window.setTimeout(() => {
		searchTimer = undefined;
		search(query);
	}, LOCAL_SEARCH_DELAY);
});

function search(query: string) {
	searchedQuery.value = query;
	if (emojisEl.value) emojisEl.value.scrollTop = 0;

	if (query === '') {
		searchResultCustom.value = [];
		searchResultUnicode.value = [];
		return;
	}

	const newQ = query.replace(/:/g, '').toLowerCase();

	const searchCustom = () => {
		if (activeTab.value !== 'custom') return new Set<Misskey.entities.EmojiSimple>();
		const max = 48;
		const emojis = customEmojis.value;
		const matches = new Set<Misskey.entities.EmojiSimple>();

		const exactMatch = emojis.find(emoji => emoji.name === newQ);
		if (exactMatch) matches.add(exactMatch);

		if (newQ.includes(' ')) { // AND検索
			const keywords = newQ.split(' ');

			// 名前にキーワードが含まれている
			for (const emoji of emojis) {
				if (keywords.every(keyword => emoji.name.includes(keyword))) {
					matches.add(emoji);
					if (matches.size >= max) break;
				}
			}
			if (matches.size >= max) return matches;

			// 名前またはエイリアスにキーワードが含まれている
			for (const emoji of emojis) {
				if (keywords.every(keyword => emoji.name.includes(keyword) || emoji.aliases.some(alias => alias.includes(keyword)))) {
					matches.add(emoji);
					if (matches.size >= max) break;
				}
			}
		} else {
			if (customEmojisMap.has(newQ)) {
				matches.add(customEmojisMap.get(newQ)!);
			}
			if (matches.size >= max) return matches;

			for (const emoji of emojis) {
				if (emoji.aliases.some(alias => alias === newQ)) {
					matches.add(emoji);
					if (matches.size >= max) break;
				}
			}
			if (matches.size >= max) return matches;

			for (const emoji of emojis) {
				if (emoji.name.startsWith(newQ)) {
					matches.add(emoji);
					if (matches.size >= max) break;
				}
			}
			if (matches.size >= max) return matches;

			for (const emoji of emojis) {
				if (emoji.aliases.some(alias => alias.startsWith(newQ))) {
					matches.add(emoji);
					if (matches.size >= max) break;
				}
			}
			if (matches.size >= max) return matches;

			for (const emoji of emojis) {
				if (emoji.name.includes(newQ)) {
					matches.add(emoji);
					if (matches.size >= max) break;
				}
			}
			if (matches.size >= max) return matches;

			for (const emoji of emojis) {
				if (emoji.aliases.some(alias => alias.includes(newQ))) {
					matches.add(emoji);
					if (matches.size >= max) break;
				}
			}
		}

		return matches;
	};

	const searchUnicode = () => {
		if (activeTab.value !== 'unicode') return new Set<UnicodeEmojiDef>();
		const max = 48;
		const emojis = emojilist;
		const matches = new Set<UnicodeEmojiDef>();

		const exactMatch = emojis.find(emoji => emoji.name === newQ);
		if (exactMatch) matches.add(exactMatch);

		if (newQ.includes(' ')) { // AND検索
			const keywords = newQ.split(' ');

			for (const emoji of emojis) {
				if (keywords.every(keyword => emoji.name.includes(keyword))) {
					matches.add(emoji);
					if (matches.size >= max) break;
				}
			}
			if (matches.size >= max) return matches;

			for (const index of Object.values(store.s.additionalUnicodeEmojiIndexes)) {
				if (matches.size >= max) return matches;
				for (const emoji of emojis) {
					if (keywords.every(keyword => index[emoji.char]?.some(k => k.includes(keyword)))) {
						matches.add(emoji);
						if (matches.size >= max) break;
					}
				}
			}
		} else {
			for (const emoji of emojis) {
				if (emoji.name.startsWith(newQ)) {
					matches.add(emoji);
					if (matches.size >= max) break;
				}
			}
			if (matches.size >= max) return matches;

			for (const index of Object.values(store.s.additionalUnicodeEmojiIndexes)) {
				if (matches.size >= max) return matches;
				for (const emoji of emojis) {
					if (index[emoji.char]?.some(k => k.startsWith(newQ))) {
						matches.add(emoji);
						if (matches.size >= max) break;
					}
				}
			}

			if (matches.size >= max) return matches;
			for (const emoji of emojis) {
				if (emoji.name.includes(newQ)) {
					matches.add(emoji);
					if (matches.size >= max) break;
				}
			}
			if (matches.size >= max) return matches;

			for (const index of Object.values(store.s.additionalUnicodeEmojiIndexes)) {
				if (matches.size >= max) return matches;
				for (const emoji of emojis) {
					if (index[emoji.char]?.some(k => k.includes(newQ))) {
						matches.add(emoji);
						if (matches.size >= max) break;
					}
				}
			}
		}

		return matches;
	};

	searchResultCustom.value = Array.from(searchCustom());
	searchResultUnicode.value = Array.from(searchUnicode());
}

function canReact(emoji: Misskey.entities.EmojiSimple | UnicodeEmojiDef | string): boolean {
	return !props.targetNote || checkReactionPermissions($i!, props.targetNote, emoji);
}

function filterCategory(emoji: Misskey.entities.EmojiSimple, category: string): boolean {
	return category === '' ? (emoji.category === 'null' || !emoji.category) : emoji.category === category;
}

function focus() {
	// 初始焦点留在面板上，重复打开时保留用户已经选择的控件。
	if (!rootEl.value?.contains(window.document.activeElement)) {
		rootEl.value?.focus({ preventScroll: true });
	}
}

function reset() {
	groupSelectionRequest++;
	categoryCentering = false;
	cancelContentAnimation();
	stopEmojiScroll();
	stopCategoryScroll();
	emojisEl.value?.scrollTo({ top: 0, behavior: 'instant' });
	q.value = '';
	activeTab.value = 'unicode';
	activeGroup.value = 'recent';
	void centerActiveCategory(false);
}

function getKey(emoji: string | Misskey.entities.EmojiSimple | UnicodeEmojiDef): string {
	return typeof emoji === 'string' ? emoji : 'char' in emoji ? emoji.char : `:${emoji.name}:`;
}

function getDef(emoji: string): string | Misskey.entities.EmojiSimple | UnicodeEmojiDef {
	if (emoji.includes(':')) {
		// カスタム絵文字が存在する場合はその情報を持つオブジェクトを返し、
		// サーバの管理画面から削除された等で情報が見つからない場合は名前の文字列をそのまま返しておく（undefinedを返すとエラーになるため）
		const name = emoji.replaceAll(':', '');
		return customEmojisMap.get(name) ?? emoji;
	} else {
		return getUnicodeEmoji(emoji);
	}
}

function chosen(emoji: string | Misskey.entities.EmojiSimple | UnicodeEmojiDef, ev?: PointerEvent) {
	const el = ev && (ev.currentTarget ?? ev.target) as HTMLElement | null | undefined;
	if (el && prefer.s.animation) {
		const rect = el.getBoundingClientRect();
		const x = rect.left + (el.offsetWidth / 2);
		const y = rect.top + (el.offsetHeight / 2);
		const { dispose } = os.popup(MkRippleEffect, { x, y }, {
			end: () => dispose(),
		});
	}

	const key = getKey(emoji);
	emit('chosen', key);

	haptic();

	// 最近使った絵文字更新
	if (!pinned.value?.includes(key)) {
		let recents = store.s.recentlyUsedEmojis;
		recents = recents.filter((emoji) => emoji !== key);
		recents.unshift(key);
		store.set('recentlyUsedEmojis', recents.splice(0, 32));
	}
}

function input(): void {
	// Using custom input event instead of v-model to respond immediately on
	// Android, where composition happens on all languages
	// (v-model does not update during composition)
	q.value = searchEl.value?.value.trim() ?? '';
}

function paste(event: ClipboardEvent): void {
	const pasted = event.clipboardData?.getData('text') ?? '';
	if (done(pasted, false)) {
		event.preventDefault();
	}
}

function onKeydown(ev: KeyboardEvent) {
	if (composing.value || ev.isComposing || ev.key === 'Process' || ev.keyCode === 229) {
		if (ev.key === 'Enter' || ev.code === 'Enter') {
			ev.stopPropagation();
		}
		return;
	}
	if (ev.key === 'Enter') {
		ev.preventDefault();
		ev.stopPropagation();
		done();
	}
	if (ev.key === 'Escape') {
		ev.preventDefault();
		ev.stopPropagation();
		emit('esc');
	}
}

function done(query?: string, allowSearchResult = true): boolean | void {
	if (query == null) query = q.value;
	if (query == null || typeof query !== 'string') return;

	const q2 = query.replace(/:/g, '');
	const exactMatchCustom = customEmojisMap.get(q2);
	if (exactMatchCustom) {
		chosen(exactMatchCustom);
		return true;
	}
	const exactMatchUnicode = emojilist.find(emoji => emoji.char === q2 || emoji.name === q2);
	if (exactMatchUnicode) {
		chosen(exactMatchUnicode);
		return true;
	}
	if (!allowSearchResult) return false;
	if (searchedQuery.value !== query) {
		window.clearTimeout(searchTimer);
		searchTimer = undefined;
		search(query);
	}
	if (searchResultCustom.value.length > 0) {
		chosen(searchResultCustom.value[0]);
		return true;
	}
	if (searchResultUnicode.value.length > 0) {
		chosen(searchResultUnicode.value[0]);
		return true;
	}
}

function settings() {
	emit('esc');
	router.push('/settings/emoji-palette');
}

onMounted(() => {
	updateReducedMotion();
	reducedMotionQuery.addEventListener('change', updateReducedMotion);
	window.addEventListener('pointerup', onCategoryPointerUp, { passive: true });
	window.addEventListener('pointercancel', onCategoryPointerUp, { passive: true });
	if (props.autoFocus) focus();
	onEmojiScroll();
	void centerActiveCategory(false);
	if (categoriesEl.value) {
		categoriesResizeObserver = new ResizeObserver(() => { void centerActiveCategory(false); });
		categoriesResizeObserver.observe(categoriesEl.value);
	}
});

defineExpose({
	focus,
	reset,
});
</script>

<style lang="scss" module>
@use '../styles/search.scss' as search;

.root {
	display: flex;
	flex-direction: column;
	container-type: inline-size;
	box-sizing: border-box;
	min-width: 0;
	width: calc(var(--eachSize) * var(--columns) + 24px);
	height: calc(var(--eachSize) * var(--rows) + 106px);
	--MI-emojiHeight: var(--emojiSize);
	--MI-emojiVerticalAlign: 0;

	&:global(._acrylic) {
		background: color-mix(in srgb, var(--MI_THEME-panel) 96%, transparent);
	}

	&.s1 {
		--eachSize: 40px;
		--emojiSize: 20px;
	}

	&.s2 {
		--eachSize: 44px;
		--emojiSize: 24px;
	}

	&.s3 {
		--eachSize: 48px;
		--emojiSize: 28px;
	}

	&.s4 {
		--eachSize: 52px;
		--emojiSize: 32px;
	}

	&.s5 {
		--eachSize: 56px;
		--emojiSize: 36px;
	}

	&.w1 { --columns: 5; }
	&.w2 { --columns: 6; }
	&.w3 { --columns: 7; }
	&.w4 { --columns: 8; }
	&.w5 { --columns: 9; }

	&.h1 { --rows: 3; }
	&.h2 { --rows: 4; }
	&.h3 { --rows: 6; }
	&.h4 { --rows: 8; }

	&.asDrawer {
		// Presentation mode must not override the user's picker size preferences.
		margin-inline: auto;
	}

	&.asWindow {
		width: 100% !important;
		max-width: none;
		height: 100% !important;
	}

	&.animated {
		@media (prefers-reduced-motion: no-preference) {
			.typeButton { transition: color 160ms ease; }
			.toolbarButton { transition: color 140ms ease; }
		}
	}
}

.types {
	display: flex;
	align-items: stretch;
	justify-content: flex-start;
	flex: none;
	height: 32px;
	padding-inline: 12px;
	border-bottom: var(--MI-divider);
}

.typeButton {
	color: var(--MI_THEME-fgTransparentWeak);
	font-size: 14px;
	font-weight: 500;

	&:hover { color: var(--MI_THEME-fgTransparent); }
	&.active {
		--MI-tabUnderlineOpacity: 1;
		color: var(--MI_THEME-accent);
	}
	&:focus-visible { outline: 2px solid var(--MI_THEME-focus); outline-offset: -2px; }
}

.search {
	@include search.container;
	flex: none;
	height: 30px;
	margin: 6px 12px 4px;
	border-radius: calc(var(--MI-radius) * 2);
	font-size: 14px;

	> i { @include search.icon; font-size: 16px; }
	> input { @include search.input; }
}

.main {
	display: flex;
	flex: 1;
	min-height: 0;
}

.toolbar {
	display: flex;
	flex: none;
	align-items: center;
	gap: 2px;
	box-sizing: border-box;
	min-height: 32px;
	padding: 1px 6px calc(1px + env(safe-area-inset-bottom, 0px));
	border-top: var(--MI-divider);
}

.categories {
	display: flex;
	flex: 1;
	align-items: center;
	gap: 2px;
	min-width: 0;
	overflow-x: auto;
	scrollbar-width: none;
	overscroll-behavior-x: contain;

	&.overflowing::after {
		content: '';
		flex: 0 0 max(0px, calc(50% - 18px));
	}

	> .toolbarButton { margin-inline: 4px; }
}

.toolbarButton {
	display: grid;
	place-items: center;
	flex: 0 0 24px;
	width: 24px;
	height: 24px;
	border-radius: calc(var(--MI-radius) / 2);
	font-size: 16px;
	color: var(--MI_THEME-fgTransparentWeak);

	&:hover { color: var(--MI_THEME-fgTransparent); }
	&.active {
		color: var(--MI_THEME-accent);
	}
	&:focus-visible { outline: 2px solid var(--MI_THEME-focus); outline-offset: -2px; }
}

.settingsButton {
	margin-left: auto;
}

.emojis {
	flex: 1;
	min-width: 0;
	height: 100%;
	padding-inline: 2px;
	overflow-y: auto;
	overflow-x: hidden;
	scrollbar-gutter: stable;

	:global(.title) {
		position: sticky;
		top: 0;
		z-index: 2;
		padding: 0 10px;
		line-height: 28px;
		font-size: 13px;
		font-weight: 500;
		color: var(--MI_THEME-fgTransparentWeak);
		background: transparent;
		cursor: default;

		&:global(.stuck) {
			background: color-mix(in srgb, var(--MI_THEME-panel) 96%, transparent);
			-webkit-backdrop-filter: var(--MI-blur, blur(15px));
			backdrop-filter: var(--MI-blur, blur(15px));
		}
	}

	section > :global(.body) {
		position: relative;
		display: grid;
		// 受浮层边界压缩时自动减列，格子保持正方形供虚拟列表测量。
		grid-template-columns: repeat(auto-fill, minmax(min(100%, max(calc(var(--eachSize) - 4px), calc(100% / var(--columns)))), 1fr));
		padding: 4px 10px 8px;

		> :global(.item) {
			position: relative;
			display: grid;
			place-items: center;
			box-sizing: border-box;
			width: 100%;
			height: auto;
			min-width: 0;
			padding: 0;
			aspect-ratio: 1;
			contain: strict;
			border-radius: calc(var(--MI-radius) / 2);
			font-size: var(--emojiSize);
			line-height: 1;

			&::before {
				content: '';
				position: absolute;
				inset: 0;
				z-index: 0;
				width: min(calc(var(--emojiSize) + 6px), calc(100% - 4px));
				height: min(calc(var(--emojiSize) + 6px), calc(100% - 4px));
				margin: auto;
				border-radius: calc(var(--MI-radius) / 2);
				pointer-events: none;
			}

			&:hover:not(:disabled)::before { background: var(--MI_THEME-buttonHoverBg); }
			&:active:not(:disabled)::before { background: var(--MI_THEME-accentedBg); }
			&:focus-visible { outline: 2px solid var(--MI_THEME-focus); outline-offset: -2px; }
			&:disabled {
				cursor: not-allowed;
				background: linear-gradient(-45deg, transparent 0% 48%, var(--MI_THEME-fgTransparentWeak) 48% 52%, transparent 52% 100%);
				opacity: 1;

				> :global(.emoji) { filter: grayscale(1); opacity: 0.65; }
			}

			> :global(.emoji) {
				position: relative;
				z-index: 1;
				width: var(--emojiSize);
				height: var(--emojiSize);
				max-width: 100%;
				max-height: 100%;
				vertical-align: var(--MI-emojiVerticalAlign);
				pointer-events: none;
				object-fit: contain;
			}
		}
	}
}

.empty {
	padding: 32px 12px;
	text-align: center;
	font-size: 13px;
	color: var(--MI_THEME-fgTransparentWeak);
}
</style>

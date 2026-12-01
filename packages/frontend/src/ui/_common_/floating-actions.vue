<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<div ref="root" :class="[$style.root, { [$style.animated]: prefer.s.animation }]">
	<div :class="$style.availableSpace">
		<nav :class="$style.rail" :style="{ '--rail-item-count': toolCount }" :aria-label="i18n.ts.tools" @scroll="clearPreview">
			<div :class="[$style.group, $style.membership]">
				<a
					ref="membershipHandle" class="_button" :class="$style.action" href="/membership" target="_blank" rel="noopener noreferrer" :aria-label="membership.label"
					@pointerenter="showPreview(membership, $event)" @pointerleave="leavePreview" @focus="showPreview(membership, $event)" @blur="leavePreview"
					@keydown.tab.exact="focusMembershipAction"
				>
					<i :class="$style.icon" :style="{ maskImage: `url(&quot;${membershipIcon}&quot;)` }" aria-hidden="true"></i>
					<span :class="$style.membershipText">{{ i18n.ts._floatingTools.openMembership }}</span>
				</a>
			</div>
			<div v-for="(group, index) in toolbarGroups" :key="index" :class="$style.group">
				<button
					v-for="tool in group" :key="tool.key"
					type="button" class="_button" :class="[$style.action, { [$style.previewing]: preview?.key === tool.key }]"
					:aria-label="tool.label"
					:aria-expanded="tool.key === 'search' ? searchOpen : tool.key === 'qr' ? preview?.key === 'qr' : undefined"
					:aria-haspopup="tool.key === 'search' ? 'dialog' : undefined"
					@pointerenter="showPreview(tool, $event)" @pointerleave="leavePreview" @focus="showPreview(tool, $event)" @blur="leavePreview"
					@click="activate(tool, $event)"
				>
					<span :class="$style.actionFace" aria-hidden="true">
						<span v-if="tool.key !== 'qr'" :class="$style.label"><span>{{ tool.label }}</span></span>
					</span>
					<i :class="$style.icon" :style="{ maskImage: `url(&quot;${tool.icon}&quot;)` }" aria-hidden="true"></i>
					<span v-if="tool.key === 'messages' && $i?.hasUnreadChatMessages" class="_indicatorCircle" :class="$style.indicator" :aria-label="i18n.ts.unread"></span>
				</button>
			</div>
		</nav>
	</div>
	<Transition :css="prefer.s.animation" :enterActiveClass="$style.previewMotion" :leaveActiveClass="$style.previewMotion" :enterFromClass="$style.previewClosed" :leaveToClass="$style.previewClosed">
	<div v-if="preview?.key === 'membership' || preview?.key === 'qr'" :key="preview.key" ref="previewElement" :class="[$style.preview, { [$style.memberSlide]: preview.key === 'membership' }]" :style="{ '--preview-center': previewCenter + 'px', right: previewRight + 'px' }" @pointerleave="leavePreview">
		<div v-if="preview.key === 'membership'" :class="$style.memberPreview">
			<span :class="$style.memberCard">
				<span :class="$style.memberArt" aria-hidden="true"></span>
				<strong>{{ i18n.ts._floatingTools.membership }}</strong>
				<span :class="$style.memberDescription">{{ i18n.ts._floatingTools.unavailable }}</span>
				<a ref="membershipAction" :class="$style.memberAction" href="/membership" target="_blank" rel="noopener noreferrer" @keydown.shift.tab.prevent="membershipHandle?.focus()" @keydown.tab.exact.prevent="focusNextTool" @blur="leavePreview">{{ i18n.ts._floatingTools.viewMembership }}</a>
			</span>
		</div>
		<div v-else-if="preview.key === 'qr'" :class="$style.codes" role="region" :aria-label="i18n.ts.qr">
			<figure v-for="code in qrCodes" :key="code.label"><img :src="code.src" :alt="code.label"/><figcaption>{{ code.label }}</figcaption></figure>
			<MkLoading v-if="qrLoading" mini/>
			<span v-else-if="qrCodes.length === 0">{{ i18n.ts._share.qrCodeFailed }}</span>
		</div>
	</div>
	</Transition>
</div>
</template>

<script lang="ts" setup>
import { computed, onBeforeUnmount, onMounted, ref, useTemplateRef, watch } from 'vue';
import { getScrollContainer } from '@@/js/scroll.js';
import membershipIcon from '../../../assets/toolbar/membership.svg';
import accountIcon from '../../../assets/toolbar/user-3-line.svg';
import cartIcon from '../../../assets/toolbar/shopping-cart-2-line.svg';
import couponsIcon from '../../../assets/toolbar/coupon-2-line.svg';
import checkinIcon from '../../../assets/toolbar/gift-2-line.svg';
import messagesIcon from '../../../assets/toolbar/mail-send-line.svg';
import searchIcon from '../../../assets/toolbar/search-line.svg';
import supportIcon from '../../../assets/toolbar/customer-service-2-line.svg';
import feedbackIcon from '../../../assets/toolbar/feedback-line.svg';
import qrIcon from '../../../assets/toolbar/qr-code-line.svg';
import topIcon from '../../../assets/toolbar/rocket-2-line.svg';
import FloatingSearch from './floating-search.vue';
import { i18n } from '@/i18n.js';
import { mainRouter } from '@/router.js';
import { prefer } from '@/preferences.js';
import { $i } from '@/i.js';
import { instance } from '@/instance.js';
import { pleaseLogin } from '@/utility/please-login.js';
import { resolveSupportContact } from '@/utility/support-contact.js';
import { url as siteUrl } from '@@/js/config.js';
import * as os from '@/os.js';

const props = defineProps<{
	content: HTMLElement | null;
}>();

type Tool = { key: 'account' | 'cart' | 'coupons' | 'checkin' | 'messages' | 'search' | 'support' | 'feedback' | 'qr' | 'top'; label: string; icon: string };
const t = i18n.ts._floatingTools;
const membership = { key: 'membership' as const, label: t.membership };
type Preview = Pick<Tool, 'key' | 'label'> | typeof membership;
// 右侧入口顺序固定，点击时再检查登录状态和权限。
const toolbarGroups: Tool[][] = [[
	{ key: 'account', label: t.account, icon: accountIcon },
	{ key: 'cart', label: t.cart, icon: cartIcon },
	{ key: 'coupons', label: t.coupons, icon: couponsIcon },
	{ key: 'checkin', label: i18n.ts._checkin.dailyCheckin, icon: checkinIcon },
	{ key: 'messages', label: t.messages, icon: messagesIcon },
	{ key: 'search', label: i18n.ts.search, icon: searchIcon },
], [
	{ key: 'support', label: t.support, icon: supportIcon },
	{ key: 'feedback', label: i18n.ts.feedback, icon: feedbackIcon },
	{ key: 'qr', label: i18n.ts.qr, icon: qrIcon },
	{ key: 'top', label: i18n.ts.backToTop, icon: topIcon },
]];
const toolCount = toolbarGroups.flat().length;
const root = useTemplateRef('root');
const searchOpen = ref(false);
const supportUrl = computed(() => resolveSupportContact(instance.inquiryUrl));
const preview = ref<Preview | null>(null);
const previewElement = useTemplateRef('previewElement');
const membershipHandle = useTemplateRef('membershipHandle');
const membershipAction = useTemplateRef('membershipAction');
const previewCenter = ref(0);
const previewRight = ref(0);
const qrCodes = ref<{ src: string; label: string }[]>([]);
const qrLoading = ref(false);
let previewTrigger: HTMLElement | null = null;
let scrollFrame: number | null = null;

function focusMembershipAction(event: KeyboardEvent) {
	if (membershipAction.value) {
		event.preventDefault();
		membershipAction.value.focus({ preventScroll: true });
	}
}

function focusNextTool() {
	root.value?.querySelector<HTMLButtonElement>('nav button')?.focus({ preventScroll: true });
}

function clearPreview() {
	preview.value = null;
	previewTrigger = null;
}

function leavePreview(event: PointerEvent | FocusEvent) {
	const next = event.relatedTarget;
	if (next instanceof Node && (previewTrigger?.contains(next) || previewElement.value?.contains(next))) return;
	clearPreview();
}

function showPreview(tool: Preview, event: Event) {
	if (searchOpen.value || !(event.currentTarget instanceof HTMLElement)) return;
	previewTrigger = event.currentTarget;
	const rect = previewTrigger.getBoundingClientRect();
	previewRight.value = window.document.documentElement.clientWidth - (tool.key === 'membership' ? rect.right : rect.left);
	previewCenter.value = rect.top + rect.height / 2;
	preview.value = tool;
}

async function activate(tool: Tool, event: MouseEvent) {
	showPreview(tool, event);
	if (tool.key === 'search') {
		if (searchOpen.value) return;
		searchOpen.value = true;
		const { dispose } = os.popup(FloatingSearch, { returnFocusTo: event.currentTarget as HTMLElement }, {
			closed: () => { dispose(); searchOpen.value = false; clearPreview(); },
		});
		return;
	}
	if (tool.key === 'qr') return;
	if (tool.key === 'top') { backToTop(); return; }
	if (tool.key === 'support') {
		if (supportUrl.value) {
			window.open(supportUrl.value, '_blank', 'noopener,noreferrer');
		} else {
			os.toast(t.supportNotConfigured);
		}
		return;
	}
	if (tool.key !== 'feedback' && !$i) {
		await pleaseLogin();
		return;
	}
	if (tool.key === 'messages' && $i?.policies.chatAvailability === 'unavailable') {
		os.toast(i18n.ts._chat.chatNotAvailableForThisAccountOrServer);
		return;
	}
	const paths = { account: '/my', cart: '/cart', coupons: '/coupons', checkin: '/checkin', messages: '/chat', feedback: '/feedback' };
	mainRouter.pushByPath(paths[tool.key], 'forcePage');
}

function onOutside(event: PointerEvent) {
	if (event.target instanceof Element && event.target.closest('#misskey-popups')) return;
	if (root.value && !event.composedPath().includes(root.value)) clearPreview();
}

function onKeydown(event: KeyboardEvent) {
	if (event.defaultPrevented || (event.target instanceof Element && event.target.closest('#misskey-popups'))) return;
	if (event.key === 'Escape' && preview.value) {
		event.preventDefault();
		clearPreview();
	}
}

watch(() => preview.value?.key === 'qr', async (show, _, onCleanup) => {
	if (!show) return;
	let current = true;
	onCleanup(() => { current = false; });
	qrLoading.value = true;
	qrCodes.value = [];
	try {
		const { qrcode } = await import('etiket/qr');
		if (!current) return;
		const currentUrl = new URL(mainRouter.getCurrentFullPath(), siteUrl).href;
		const home = new URL('/', siteUrl).href;
		const targets = [{ value: currentUrl, label: t.currentPage }];
		if (currentUrl !== home) targets.push({ value: home, label: t.siteHome });
		qrCodes.value = targets.map(({ value, label }) => ({
			src: 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(qrcode(value, { size: 144, margin: 4 })),
			label,
		}));
	} catch {
		// 二维码生成失败时由面板显示错误。
	} finally {
		if (current) qrLoading.value = false;
	}
});

mainRouter.useListener('change', clearPreview);
onMounted(() => {
	window.document.addEventListener('pointerdown', onOutside);
	window.document.addEventListener('keydown', onKeydown);
	window.addEventListener('resize', clearPreview);
});
onBeforeUnmount(() => {
	window.document.removeEventListener('pointerdown', onOutside);
	window.document.removeEventListener('keydown', onKeydown);
	window.removeEventListener('resize', clearPreview);
});

function cancelScroll() {
	if (scrollFrame !== null) cancelAnimationFrame(scrollFrame);
	scrollFrame = null;
}

function isCurrentPage(element: HTMLElement, content: HTMLElement): boolean {
	let page = element.closest<HTMLElement>('[data-page-path]');
	while (page && content.contains(page)) {
		const stack = page.parentElement?.closest<HTMLElement>('[data-current-page]');
		if (stack && page.dataset.pagePath !== stack.dataset.currentPage) return false;
		page = stack?.parentElement?.closest<HTMLElement>('[data-page-path]') ?? null;
	}
	return true;
}

function getPageScrollContainer(): HTMLElement | null {
	const content = props.content;
	if (!content) return null;

	// PageWithHeader may delegate scrolling to a surrounding wide-page layout.
	// A narrow settings/admin index has only its navigation as page content.
	// In wide layouts, keep ignoring the independently scrollable side navigation.
	const candidates = content.querySelectorAll<HTMLElement>('[data-page-body], ._pageScrollable, ._pageScrollableReversed, ._pageLayoutWithSidebar, ._pageContainer, ._pageLayout:not(:has(> ._pageContent)) > ._pageNavigation');
	for (const candidate of candidates) {
		if (!isCurrentPage(candidate, content) || candidate.getClientRects().length === 0) continue;
		const container = getScrollContainer(candidate);
		if (container && content.contains(container) && container.scrollHeight > container.clientHeight) return container;
	}
	return null;
}

function getTop(container: HTMLElement): number {
	return window.getComputedStyle(container).flexDirection === 'column-reverse'
		? container.clientHeight - container.scrollHeight
		: 0;
}

function backToTop() {
	cancelScroll();
	const container = getPageScrollContainer();
	if (!container) return;
	const top = getTop(container);
	if (!prefer.s.animation || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
		container.scrollTo({ top, behavior: 'instant' });
		return;
	}

	const startTop = container.scrollTop;
	const path = mainRouter.getCurrentFullPath();
	const duration = 300;
	let elapsed = 0;
	let previousFrameTime: number | null = null;
	const step = (now: number) => {
		// Stop when navigation replaces the active page, including retained tabs.
		const content = props.content;
		if (mainRouter.getCurrentFullPath() !== path || !content?.contains(container) || !isCurrentPage(container, content)) {
			cancelScroll();
			return;
		}
		// Start with the first painted frame. Rendering a long timeline must not
		// consume the animation before it starts, or skip it after one slow frame.
		if (previousFrameTime !== null) elapsed += Math.min(Math.max(now - previousFrameTime, 0), 50);
		previousFrameTime = now;
		const progress = Math.min(elapsed / duration, 1);
		const eased = 1 - (1 - progress) ** 3;
		container.scrollTo({ top: startTop + (top - startTop) * eased, behavior: 'instant' });
		scrollFrame = progress < 1 ? requestAnimationFrame(step) : null;
	};
	scrollFrame = requestAnimationFrame(step);
}

watch(() => props.content, (content, _, onCleanup) => {
	if (!content) return;
	const interruptEvents = ['wheel', 'touchstart', 'pointerdown', 'keydown'] as const;
	for (const event of interruptEvents) content.addEventListener(event, cancelScroll, { capture: true, passive: true });

	onCleanup(() => {
		cancelScroll();
		for (const event of interruptEvents) content.removeEventListener(event, cancelScroll, true);
	});
}, { immediate: true, flush: 'post' });
</script>

<style lang="scss" module>
.root {
	--rail-width: 40px;
	--rail-corner: 4px;
	--MI-iconScale: 1;
	--rail-gap: 10px;
	--rail-start: max(calc(var(--MI-globalHeaderHeight) + 12px), calc(100dvh - 600px));
	--rail-bottom: calc(var(--MI-siteFooterHeight, 0px) + 12px);
	--rail-space: calc(100dvh - var(--rail-start) - var(--rail-bottom));
	--rail-accent: #e04a1c;
	--rail-fg: light-dark(#5f6575, var(--MI_THEME-fg));
	--rail-bg: light-dark(#fff, var(--MI_THEME-panel));
	--rail-border: light-dark(#f5f6f7, transparent);
	--rail-shadow: light-dark(rgb(181 181 181 / 32%), var(--MI_THEME-shadow));
	--rail-open-shadow: 0 3px 10px var(--MI_THEME-shadow);
	position: fixed;
	z-index: 100;
	inset-inline-end: env(safe-area-inset-right, 0px);
	// 保持首项起点稳定，显示更多操作时沿当前位置向下延伸。
	inset-block-start: var(--rail-start);
	width: var(--rail-width);
	pointer-events: none;

	@media (max-height: 640px) {
		--rail-gap: 2px;
	}
}

.availableSpace {
	container: floating-rail / size;
	block-size: max(0px, var(--rail-space));
}

.rail {
	// 会员占 108px，组边框和会员下边距共 4px。空间不足时整组向左换列。
	--rail-item-height: clamp(24px, calc((var(--rail-space) - 112px - 2 * var(--rail-gap)) / var(--rail-item-count)), 42px);
	display: flex;
	flex-flow: column wrap-reverse;
	align-content: flex-start;
	gap: var(--rail-gap);
	width: 100%;
	max-block-size: var(--rail-space);

	@media (max-height: 419px) {
		flex-direction: row-reverse;
		flex-wrap: nowrap;
		align-items: flex-start;
		width: max-content;
		float: inline-end;
	}

	@container floating-rail (max-height: 146px) {
		> .group:not(.membership) {
			display: grid;
			grid-template-columns: repeat(2, var(--rail-width));
			width: auto;
		}
	}

	@container floating-rail (max-height: 108px) {
		.membership .action { min-height: var(--rail-item-height); }
		.membershipText { display: none; }
	}
}

.group {
	position: relative;
	flex: none;
	width: var(--rail-width);
	pointer-events: auto;
	min-width: 0;
	background: var(--rail-bg);
	border-top: 1px solid var(--rail-border);
	box-sizing: border-box;
	border-start-start-radius: var(--rail-corner);
	border-end-start-radius: var(--rail-corner);

	&::before {
		content: '';
		position: absolute;
		inset: 0;
		border-radius: inherit;
		box-shadow: -8px 0 35px var(--rail-shadow);
		clip-path: inset(0 -1px 0 -48px);
		pointer-events: none;
	}
}

.action {
	position: relative;
	display: flex;
	align-items: center;
	justify-content: center;
	width: 100%;
	height: var(--rail-item-height);
	box-sizing: border-box;
	padding: 0;
	color: var(--rail-fg);
	font-size: 20px;

	> i {
		position: relative;
		display: inline-flex;
		align-items: center;
		justify-content: center;
		width: 20px;
		height: 21px;
		font-size: 20px;
		line-height: 1;
	}
	&.previewing {
		z-index: 1;
		color: #fff;
		.actionFace { opacity: 1; }
		.label { grid-template-columns: minmax(0, 1fr); }
	}
	&:focus-visible { outline: 2px solid var(--MI_THEME-focus); outline-offset: -2px; }
}

button.action::after {
	content: '';
	position: absolute;
	inset: 0;
	z-index: 2;
}

.actionFace {
	position: absolute;
	inset-block: 5px;
	inset-inline-end: 0;
	display: flex;
	align-items: center;
	width: max-content;
	padding-inline-end: var(--rail-width);
	background: var(--rail-accent);
	box-shadow: var(--rail-open-shadow);
	opacity: 0;

	&:has(.label) {
		border-start-start-radius: 16px;
		border-end-start-radius: 16px;
	}
}

.membership {
	position: relative;
	z-index: 2;
	border: 0;
	background: var(--rail-accent);
	color: #fff;
	margin-bottom: 2px;
	box-shadow: none;
	&::before { display: none; }

	.action {
		flex-direction: column;
		justify-content: center;
		gap: 5px;
		height: auto;
		min-height: 108px;
		padding: 6px 4px;
		color: inherit;
		text-decoration: none;

		> i { width: 24px; height: 24px; font-size: 24px; }
	}
}

.icon {
	background: currentColor;
	mask-position: center;
	mask-size: contain;
	mask-repeat: no-repeat;
}

.membershipText {
	max-width: 28px;
	overflow-wrap: anywhere;
	text-align: center;
	font-size: 12px;
	font-weight: 400;
	line-height: 1.4;
}

.indicator {
	position: absolute;
	top: 6px;
	inset-inline-end: 4px;
	color: var(--MI_THEME-indicator);
	font-size: 7px;
}

.preview {
	position: fixed;
	pointer-events: auto;
	top: 4px;
	translate: 0 clamp(0px, calc(var(--preview-center) - 4px - 50%), calc(100dvh - var(--rail-bottom) - 4px - 100%));
	z-index: 1;
}

.preview.memberSlide {
	opacity: 1;
	clip-path: none;

	&.previewMotion { transition: transform .3s ease; }
	&.previewClosed { transform: translateX(100%); }
	@media (prefers-reduced-motion: reduce) {
		&.previewMotion { transition: none; }
	}
}

.label {
	display: grid;
	grid-template-columns: minmax(0, 0fr);
	min-width: 0;
	overflow: hidden;
	font-size: 14px;
	white-space: nowrap;

	> span {
		display: block;
		box-sizing: border-box;
		width: max-content;
		min-width: 80px;
		max-width: min(280px, calc(100vw - var(--rail-width)));
		padding-inline: 10px;
		overflow: hidden;
		text-align: end;
		text-overflow: ellipsis;
	}
}

@media (prefers-reduced-motion: no-preference) {
	.animated {
		.action { transition: color .18s ease-out; }
		.actionFace { transition: opacity .18s ease-out; }
		.label { transition: grid-template-columns .18s ease-out; }
	}
}

.memberPreview,
.codes {
	box-sizing: border-box;
	border-radius: var(--MI-radius);
	border-start-end-radius: 0;
	border-end-end-radius: 0;
	background: var(--MI_THEME-popup);
	color: var(--MI_THEME-fg);
	box-shadow: var(--rail-open-shadow);
}

.memberPreview {
	display: block;
	width: 200px;
	height: 108px;
	padding: 10px;
	border-radius: var(--rail-corner) 0 0 var(--rail-corner);
	text-align: start;
	text-decoration: none;
	background: var(--rail-accent);
}

.memberCard {
	position: relative;
	display: flex;
	flex-direction: column;
	align-items: flex-start;
	height: 100%;
	box-sizing: border-box;
	padding: 10px;
	color: light-dark(#121212, var(--MI_THEME-fg));
	font-size: 14px;
	line-height: 1.4;

	> :not(.memberArt) { position: relative; }
	> strong { font-weight: 500; }
}

.memberArt {
	position: absolute;
	inset-block: 0;
	inset-inline-start: 0;
	inset-inline-end: calc(var(--rail-width) - 10px);
	overflow: clip;
	border-radius: 4px 0 0 4px;
	background: light-dark(#fff, var(--MI_THEME-panel));
	pointer-events: none;

	&::before, &::after {
		content: '';
		position: absolute;
		inset-inline-start: 97px;
		bottom: -2px;
		width: 80px;
		height: 58px;
		clip-path: polygon(23% 0, 82% 0, 100% 43%, 50% 100%, 0 43%, 23% 0, 29% 11%, 12% 44%, 50% 87%, 88% 44%, 75% 11%, 29% 11%);
		background: light-dark(#f0f4fb, var(--MI_THEME-panelHighlight));
	}

	&::after {
		clip-path: polygon(25% 40%, 38.5% 40%, 49.2% 52.5%, 60% 40%, 74% 40%, 49.2% 69%);
	}
}

.memberDescription {
	color: light-dark(#8590a6, var(--MI_THEME-fgTransparentWeak));
	font-size: 12px;
}

.memberAction {
	display: inline-grid;
	place-items: center;
	min-width: 60px;
	height: 24px;
	margin-top: auto;
	border-radius: 4px;
	background: var(--rail-accent);
	color: #fff;
	font-size: 12px;
	font-weight: 500;
}

.codes {
	display: flex;
	gap: 10px;
	align-items: center;
	justify-content: flex-end;
	padding: 0 4px;
	background: transparent;
	box-shadow: none;
	max-width: calc(100vw - var(--rail-width) - 8px);
	min-height: 137px;

	&:has(figure + figure) { width: 400px; }
	> * { box-shadow: 0 2px 6px rgb(from var(--MI_THEME-shadow) r g b / min(calc(alpha * .5), .08)); }
	figure { display: grid; gap: 6px; margin: 0; padding: 8px; border: var(--MI-divider); border-radius: 4px; background: var(--MI_THEME-panel); color: var(--MI_THEME-fg); text-align: center; }
	img { display: block; width: 98px; height: 98px; background: #fff; }
	figcaption { font-size: 12px; line-height: 15px; }
}
</style>

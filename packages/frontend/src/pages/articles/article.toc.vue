<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<button v-if="floating" type="button" class="_button _shadow" :class="$style.floatingButton" :aria-label="i18n.ts._article.tableOfContents" aria-haspopup="menu" :aria-expanded="menuOpen" @click="showFloatingContents"><i class="ti ti-list-details" aria-hidden="true"></i></button>
<section v-else class="_panel _card" :class="[$style.root, { [$style.compact]: compact, [$style.expanded]: expanded }]">
	<button type="button" class="_button" :class="$style.summary" :aria-expanded="expanded" :aria-controls="contentsId" @click="expanded = !expanded">
		<span :class="$style.title">{{ i18n.ts._article.tableOfContents }}</span>
		<i class="ti ti-chevron-down" :class="$style.chevron" aria-hidden="true"></i>
	</button>
	<div :id="contentsId" :class="$style.collapse" :inert="!expanded">
		<div :class="$style.collapseInner">
			<nav ref="contentsEl" :aria-label="i18n.ts._article.tableOfContents" :class="$style.contents">
				<div :class="$style.track">
					<ol :class="$style.list">
						<li v-for="(heading, index) in headings" :key="heading.id">
							<a
								:ref="el => setLinkEl(heading.id, el)"
								:href="`#${encodeURIComponent(heading.id)}`"
								:class="[$style.link, {
									[$style.active]: index === activeIndex,
									[$style.passed]: index < activeIndex,
									[$style.sub]: heading.level > firstLevel,
								}]"
								:title="heading.text"
								:aria-current="index === activeIndex ? 'location' : undefined"
								@click.prevent="scrollToHeading(heading.id)"
							>
								<span :class="$style.nodeSlot" aria-hidden="true">
									<span :class="$style.node"></span>
								</span>
								<span :class="$style.linkText" :style="{ paddingInlineStart: `${headingDepth(heading) * INDENT}px` }">{{ heading.text }}</span>
							</a>
						</li>
					</ol>
				</div>
			</nav>
		</div>
	</div>
</section>
</template>

<script lang="ts" setup>
import { computed, inject, nextTick, onBeforeUnmount, ref, useId, useTemplateRef, watch } from 'vue';
import type { ComponentPublicInstance } from 'vue';
import type { MarkdownHeading } from '@/components/MkMarkdown.vue';
import { getScrollContainer, getStickyTop } from '@@/js/scroll.js';
import { i18n } from '@/i18n.js';
import { prefer } from '@/preferences.js';
import { DI } from '@/di.js';
import * as os from '@/os.js';

const props = withDefaults(defineProps<{ headings: MarkdownHeading[]; previewId: string; compact: boolean; floating?: boolean }>(), { floating: false });
const contentsId = useId();
const expanded = ref(!props.compact);
const menuOpen = ref(false);
const activeId = ref<string | undefined>(props.headings[0]?.id);
const firstLevel = computed(() => Math.min(...props.headings.map(heading => heading.level)));
const activeIndex = computed(() => {
	if (props.headings.length === 0) return -1;
	const index = activeId.value ? props.headings.findIndex(heading => heading.id === activeId.value) : 0;
	return index >= 0 ? index : 0;
});
const contentsEl = useTemplateRef('contentsEl');
const linkEls = new Map<string, HTMLElement>();
const pageActive = inject(DI.pageActive, ref(true));
let unmounted = false;

// 子目录在节点轴线右侧的清晰层级缩进。
const INDENT = 12;
// 点击跳转的平滑滚动期间暂停滚动监听，避免高亮在途经标题间来回跳动。
let lockedUntil = 0;

function headingDepth(heading: MarkdownHeading): number {
	return Math.min(3, Math.max(0, heading.level - firstLevel.value));
}

watch(() => props.compact, compact => { expanded.value = !compact; });

function setLinkEl(id: string, el: Element | ComponentPublicInstance | null) {
	if (el instanceof HTMLElement) linkEls.set(id, el);
	else linkEls.delete(id);
}

function animated() {
	return prefer.s.animation && !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function syncActiveLink() {
	const link = activeId.value ? linkEls.get(activeId.value) : undefined;
	const contents = contentsEl.value;
	if (!link || !contents || contents.scrollHeight <= contents.clientHeight) return;
	// 用户正在浏览目录时只更新高亮，不把手动滚动拉回正文当前位置。
	if (contents.matches(':hover, :focus-within')) return;
	// 只滚动目录自身，不能用 scrollIntoView 带动页面滚动。
	const top = link.offsetTop;
	const bottom = top + link.offsetHeight;
	if (top < contents.scrollTop + 8) contents.scrollTo({ top: Math.max(0, top - 8), behavior: 'instant' });
	else if (bottom > contents.scrollTop + contents.clientHeight - 8) contents.scrollTo({ top: bottom - contents.clientHeight + 8, behavior: 'instant' });
}

watch([activeId, expanded, () => props.headings], () => { void nextTick(syncActiveLink); }, { flush: 'post', immediate: true });

async function showFloatingContents(event: PointerEvent) {
	if (menuOpen.value || props.headings.length === 0) return;
	const previewId = props.previewId;
	let selectedHeading: string | undefined;
	menuOpen.value = true;
	try {
		await os.popupMenu(props.headings.map(heading => ({
			text: heading.text,
			active: heading.id === activeId.value,
			actionOnActive: true,
			action: () => { selectedHeading = heading.id; },
		})), event.currentTarget);
		// 菜单关闭并恢复焦点之后再定位，避免抢回正文标题的焦点。
		if (!unmounted && pageActive.value && props.previewId === previewId && selectedHeading && props.headings.some(heading => heading.id === selectedHeading)) scrollToHeading(selectedHeading);
	} finally {
		menuOpen.value = false;
	}
}

function scrollToHeading(id: string) {
	const preview = window.document.getElementById(props.previewId);
	const heading = window.document.getElementById(id);
	if (!preview || !heading || !preview.contains(heading)) return;
	const container = getScrollContainer(preview);
	const top = heading.getBoundingClientRect().top - (container?.getBoundingClientRect().top ?? 0)
		+ (container?.scrollTop ?? window.scrollY) - getStickyTop(preview, container) - 16;
	const smooth = animated();
	lockedUntil = Date.now() + (smooth ? 800 : 100);
	heading.setAttribute('tabindex', '-1');
	heading.focus({ preventScroll: true });
	(container ?? window).scrollTo({ top, behavior: smooth ? 'smooth' : 'instant' });
	activeId.value = id;
}

onBeforeUnmount(() => { unmounted = true; });

watch([() => props.headings, () => props.previewId], async (_value, _previous, onCleanup) => {
	let disposed = false;
	let frame = 0;
	let removeListeners = () => {};
	onCleanup(() => {
		disposed = true;
		cancelAnimationFrame(frame);
		removeListeners();
	});
	// 目录事件来自 Markdown 渲染，等本轮 DOM 更新后再读取标题位置。
	await nextTick();
	if (disposed) return;
	const preview = window.document.getElementById(props.previewId);
	if (!preview) return;
	const container = getScrollContainer(preview);
	const scrollTarget = container ?? window;
	const headings = props.headings.map(heading => window.document.getElementById(heading.id))
		.filter((heading): heading is HTMLElement => heading != null && preview.contains(heading));
	const updateActive = () => {
		frame = 0;
		if (Date.now() < lockedUntil) return;
		const top = (container?.getBoundingClientRect().top ?? 0) + getStickyTop(preview, container) + 24;
		let current: HTMLElement | undefined = headings[0];
		for (const heading of headings) {
			if (heading.getBoundingClientRect().top > top) break;
			current = heading;
		}
		const scrollTop = container?.scrollTop ?? window.scrollY;
		const viewportHeight = container?.clientHeight ?? window.innerHeight;
		const scrollHeight = container?.scrollHeight ?? window.document.documentElement.scrollHeight;
		if (scrollTop > 0 && scrollTop + viewportHeight >= scrollHeight - 2) current = headings.at(-1);
		activeId.value = current?.id;
	};
	const scheduleUpdate = () => { if (!frame) frame = requestAnimationFrame(updateActive); };
	const observer = new ResizeObserver(scheduleUpdate);
	observer.observe(preview);
	scrollTarget.addEventListener('scroll', scheduleUpdate, { passive: true });
	window.addEventListener('resize', scheduleUpdate, { passive: true });
	removeListeners = () => {
		observer.disconnect();
		scrollTarget.removeEventListener('scroll', scheduleUpdate);
		window.removeEventListener('resize', scheduleUpdate);
	};
	updateActive();
}, { immediate: true, flush: 'post' });
</script>

<style lang="scss" module>
@use '@/styles/card-header.scss';

.floatingButton {
	display: grid;
	flex-shrink: 0;
	place-items: center;
	width: 44px;
	height: 44px;
	border-radius: 50%;
	background: var(--MI_THEME-panel);
	color: var(--MI_THEME-fgTransparentWeak);
	font-size: 18px;
	pointer-events: auto;

	&:hover { color: var(--MI_THEME-accent); }
	&:focus-visible { outline: 2px solid var(--MI_THEME-focus); outline-offset: 2px; }
}

.root {
	--MI-articleTocMaxHeight: min(60dvh, 480px);
	min-width: 0;
	overflow: hidden;
}
.compact { background: var(--MI_THEME-bg); }

.summary {
	display: flex;
	align-items: center;
	justify-content: space-between;
	gap: var(--MI-marginHalf);
	width: 100%;
	box-sizing: border-box;
	padding: 13px 16px 10px;
	text-align: start;

	&:focus-visible { outline: 2px solid var(--MI_THEME-focus); outline-offset: -2px; }
}

.title {
	@include card-header.label;
	color: var(--MI_THEME-fg);
}

.chevron {
	color: var(--MI_THEME-fgTransparentWeak);
	width: 14px;
	height: 14px;
	font-size: 14px;
	display: inline-flex;
	align-items: center;
	justify-content: center;

	&::before {
		transform: rotate(0deg);
		transition: transform .2s ease;
	}
}

.expanded .chevron::before { transform: rotate(180deg); }

// 用网格行高过渡实现展开收起动画，内容高度无需写死。
.collapse {
	display: grid;
	grid-template-rows: 0fr;
	transition: grid-template-rows .2s ease;
}

.expanded > .collapse { grid-template-rows: 1fr; }

.collapseInner {
	min-height: 0;
	// 动画只裁切外层，避免滚动区在展开途中被压低而误显示滚动条。
	overflow: hidden;
}

.contents {
	max-height: var(--MI-articleTocMaxHeight);
	overflow-y: auto;
	// 目录到达边界后继续滚动同列侧栏，列间隔离由外层滚动容器负责。
	overscroll-behavior: auto;
	scrollbar-width: thin;
	padding: 2px 16px 14px;
}

.track {
	position: relative;
	margin: 0;
}

.list {
	position: relative;
	display: flex;
	flex-direction: column;
	gap: 1px;
	margin: 0;
	padding: 0;
	list-style: none;

	&::before {
		content: '';
		position: absolute;
		inset-block: 14px;
		inset-inline-start: 5.5px;
		width: 1px;
		background: color-mix(in srgb, var(--MI_THEME-fg) 10%, transparent);
	}
}

.link {
	position: relative;
	display: flex;
	align-items: center;
	gap: 10px;
	padding-block: 5px;
	padding-inline-end: 2px;
	color: var(--MI_THEME-fg);
	font-size: 1rem;
	font-weight: 500;
	line-height: 1.5;
	text-decoration: none;
	transition: color .15s ease;

	&:hover {
		text-decoration: none;
		color: var(--MI_THEME-fg);

		.node {
			border-color: color-mix(in srgb, var(--MI_THEME-fg) 42%, transparent);
		}
	}

	&.passed .node {
		background: color-mix(in srgb, var(--MI_THEME-accent) 28%, var(--MI_THEME-panel));
		border-color: color-mix(in srgb, var(--MI_THEME-accent) 55%, transparent);
	}

	&.active {
		color: var(--MI_THEME-accent);
		font-weight: 600;

		.node {
			background: var(--MI_THEME-accent);
			border-color: var(--MI_THEME-accent);
			box-shadow: 0 0 0 4px color-mix(in srgb, var(--MI_THEME-accent) 18%, transparent);
		}
	}

	&:focus-visible { outline: 2px solid var(--MI_THEME-focus); outline-offset: -2px; border-radius: 4px; }
}

.nodeSlot {
	position: relative;
	z-index: 1;
	display: grid;
	place-items: center;
	flex: 0 0 12px;
	width: 12px;
	height: 12px;
}

.node {
	display: block;
	width: 9px;
	height: 9px;
	box-sizing: border-box;
	border-radius: 50%;
	background: var(--MI_THEME-panel);
	border: 1.5px solid color-mix(in srgb, var(--MI_THEME-fg) 22%, transparent);
	transition: background-color .2s ease, border-color .2s ease, box-shadow .2s ease;
}

.linkText {
	display: block;
	flex: 1;
	min-width: 0;
	overflow: hidden;
	white-space: nowrap;
	text-overflow: ellipsis;
}

.sub {
	color: var(--MI_THEME-fgTransparentWeak);
	font-size: .93rem;
	font-weight: 400;

	.node {
		width: 6px;
		height: 6px;
	}
}

@media (prefers-reduced-motion: reduce) {
	.chevron::before, .collapse, .link, .node { transition: none; }
}
</style>

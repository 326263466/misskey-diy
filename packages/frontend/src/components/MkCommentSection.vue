<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<section ref="rootEl" class="_panelPadding" :class="[$style.root, { _panel: panel }]" :style="docked ? { paddingBlockEnd: `calc(var(--MI-cardPadding) + ${composerHeight}px)` } : undefined" :aria-label="i18n.ts._article.comment" tabindex="-1">
	<div v-if="showHeading || showThreads" :class="$style.toolbar">
		<h2 v-if="showHeading" :class="$style.heading">
			{{ i18n.ts._article.comment }} <span v-if="count != null">{{ count }}</span>
			<span v-if="showThreads && paginator.items.value.length > 0 && (paginator.fetching.value || paginator.error.value)" :class="$style.headingStatus">
				<MkLoading v-if="paginator.fetching.value" em/>
				<button v-else type="button" class="_textButton" :class="$style.retryButton" :disabled="!active || disabled" @click="retry">{{ i18n.ts.retry }}</button>
			</span>
		</h2>
		<div v-if="showThreads" :class="$style.sort" role="group" :aria-label="i18n.ts._comment.sort">
			<button type="button" class="_button" :class="{ [$style.selected]: sort === 'hot' }" :aria-pressed="sort === 'hot'" :disabled="!active || disabled || sortDisabled" @click="changeSort('hot')">{{ i18n.ts._comment.hot }}</button>
			<button type="button" class="_button" :class="{ [$style.selected]: sort === 'newest' }" :aria-pressed="sort === 'newest'" :disabled="!active || disabled || sortDisabled" @click="changeSort('newest')">{{ i18n.ts._comment.latest }}</button>
		</div>
	</div>
	<Teleport :to="overlayHost ?? 'body'" :disabled="!docked" defer>
		<div ref="composerEl" :class="{ [$style.composerDock]: docked }" :style="docked ? dockStyle : undefined"><slot name="composer"></slot></div>
	</Teleport>
	<div v-if="$slots.actionError" role="alert" :class="$style.error"><slot name="actionError"></slot></div>
	<MkPaginationBar v-show="showThreads" :items="paginator.items.value" :total="paginator.total.value ?? 0" :page="paginator.page.value" :pageSize="paginator.pageSize.value" :disabled="!active || disabled || paginator.fetching.value" simple :inPageFooter="false" @update:page="changePage">
		<div :class="$style.list" :aria-busy="paginator.fetching.value">
			<div v-if="paginator.items.value.length > 0" :class="$style.threads"><slot :items="paginator.items.value"></slot></div>
			<MkCommentEmpty v-else-if="paginator.fetching.value || paginator.error.value || !paginator.hasMore.value">
				<template v-if="paginator.fetching.value" #status><MkLoading em/><span>{{ i18n.ts.loading }}</span></template>
				<template v-else-if="paginator.error.value" #status><button type="button" class="_textButton" :class="$style.retryButton" :disabled="!active || disabled" @click="retry">{{ i18n.ts.retry }}</button></template>
			</MkCommentEmpty>
			<MkButton v-if="!showHeading && paginator.items.value.length > 0 && paginator.error.value && !paginator.fetching.value" small :class="$style.retry" :disabled="!active || disabled" @click="retry">{{ i18n.ts.retry }}</MkButton>
		</div>
	</MkPaginationBar>
</section>
</template>

<script lang="ts">
export const COMMENT_PAGE_SIZE = 10;
export type CommentSort = 'hot' | 'newest';
</script>

<script lang="ts" setup generic="T">
import { computed, inject, ref, useTemplateRef, watch } from 'vue';
import MkCommentEmpty from '@/components/MkCommentEmpty.vue';
import MkButton from '@/components/MkButton.vue';
import MkPaginationBar from '@/components/MkPaginationBar.vue';
import type { CommentPaginator } from '@/utility/flat-note-replies.js';
import { i18n } from '@/i18n.js';
import { DI } from '@/di.js';

const props = withDefaults(defineProps<{
	paginator: CommentPaginator<T>;
	count?: number;
	showHeading?: boolean;
	panel?: boolean;
	disabled?: boolean;
	active?: boolean;
	showThreads?: boolean;
	composerDocked?: boolean;
	sort?: CommentSort;
	sortDisabled?: boolean;
}>(), {
	showHeading: true,
	panel: true,
	active: true,
	showThreads: true,
	sort: 'hot',
});

const emit = defineEmits<{
	(event: 'pageChange'): void;
	(event: 'update:sort', sort: CommentSort): void;
}>();

function changeSort(sort: CommentSort): void {
	if (!props.active || props.disabled || props.sortDisabled || sort === props.sort) return;
	emit('update:sort', sort);
}

function changePage(page: number): void {
	if (!props.active || props.disabled || props.paginator.fetching.value) return;
	emit('pageChange');
	void props.paginator.setPage(page);
}

function retry(event: MouseEvent): void {
	if (!props.active || props.disabled || props.paginator.fetching.value) return;
	// 重试按钮切成加载状态前保留键盘位置，不滚动页面或在返回后抢焦点。
	if (window.document.activeElement === event.currentTarget) rootEl.value?.focus({ preventScroll: true });
	void props.paginator.retry();
}

const rootEl = useTemplateRef('rootEl');
const overlayHost = inject(DI.pageOverlayHost, ref(null));
const composerEl = useTemplateRef('composerEl');
const composerHeight = ref(0);
const docked = computed(() => props.composerDocked && props.active);
const dockStyle = ref<Record<string, string>>({});

// 常驻输入框展开和收起时，列表末尾都保留实际高度，不遮住最后一条评论。
watch([composerEl, docked], ([element, enabled], _previous, onCleanup) => {
	composerHeight.value = 0;
	dockStyle.value = {};
	if (!element || !enabled) return;
	const viewport = window.visualViewport;
	let frame = 0;

	// 软键盘只缩小可视视口时，输入栏仍贴在键盘上方。
	function updatePosition() {
		frame = 0;
		const height = viewport?.height ?? window.innerHeight;
		dockStyle.value = {
			bottom: `${Math.max(0, window.innerHeight - (viewport?.offsetTop ?? 0) - height)}px`,
			'--MI-commentDockViewportHeight': `${height}px`,
		};
	}

	function schedulePosition() {
		if (!frame) frame = requestAnimationFrame(updatePosition);
	}

	const updateHeight = () => { composerHeight.value = element.offsetHeight; };
	const observer = new ResizeObserver(updateHeight);
	observer.observe(element);
	updatePosition();
	updateHeight();
	window.addEventListener('resize', schedulePosition, { passive: true });
	viewport?.addEventListener('resize', schedulePosition, { passive: true });
	viewport?.addEventListener('scroll', schedulePosition, { passive: true });
	onCleanup(() => {
		if (frame) cancelAnimationFrame(frame);
		observer.disconnect();
		window.removeEventListener('resize', schedulePosition);
		viewport?.removeEventListener('resize', schedulePosition);
		viewport?.removeEventListener('scroll', schedulePosition);
	});
}, { flush: 'post' });

defineExpose({ rootEl });

defineSlots<{
	composer?: () => unknown;
	actionError?: () => unknown;
	default?: (props: { items: T[] }) => unknown;
}>();
</script>

<style lang="scss" module>
.root { display: flex; flex-direction: column; gap: var(--MI-margin); scroll-margin-top: calc(var(--MI-stickyTop, 0px) + 16px); }
.composerDock {
	--MI-commentDockMaxHeight: min(60dvh, 420px, calc(var(--MI-commentDockViewportHeight, 100dvh) - 16px));
	position: fixed;
	inset-inline: 0;
	bottom: 0;
	z-index: 20;
	pointer-events: auto;
	padding: 8px max(12px, env(safe-area-inset-right, 0px)) calc(8px + env(safe-area-inset-bottom, 0px)) max(12px, env(safe-area-inset-left, 0px));
	box-sizing: border-box;
	background: var(--MI_THEME-panel);
	color: var(--MI_THEME-fg);
	border-top: var(--MI-divider);
	> form {
		max-height: max(0px, calc(var(--MI-commentDockMaxHeight) - 16px - var(--MI-dividerWidth) - env(safe-area-inset-bottom, 0px)));
	}
}
.toolbar { display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 8px 16px; }
.heading { display: flex; align-items: center; gap: 6px; margin: 0; font-size: 1.2em; }
.sort {
	display: flex;
	gap: 12px;
	margin-inline-start: auto;
	font-size: 13px;
	color: var(--MI_THEME-fgTransparentWeak);
	> button { padding: 4px 0; }
	> .selected { color: var(--MI_THEME-fg); font-weight: 600; }
	> button:focus-visible { outline: 2px solid var(--MI_THEME-focus); outline-offset: 3px; }
}
.heading > span { color: var(--MI_THEME-fgTransparentWeak); font-size: .85em; font-weight: normal; }
.headingStatus { display: inline-flex; align-items: center; }
.retryButton { font: inherit; }
.list { position: relative; display: flex; flex-direction: column; gap: var(--MI-margin); }
// 线程之间不留间隙，由每条评论的内边距和分割线隔开。
.threads { display: flex; flex-direction: column; }
.retry {
	align-self: flex-start;
	min-height: 32px;
	margin-inline-start: calc(var(--MI-commentAvatarSize, 36px) + var(--MI-commentColumnGap, 12px));
}
.error { color: var(--MI_THEME-error) !important; }
</style>

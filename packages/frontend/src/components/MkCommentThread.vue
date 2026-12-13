<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<div ref="rootEl" :class="[$style.thread, { [$style.nested]: nested }]">
	<slot :items="[]"></slot>
	<div v-if="!nested && paginator" v-show="hasRepliesContent" :class="$style.replies" :aria-busy="paginator.fetching.value">
		<button v-if="paginator.hasPrevious.value" type="button" class="_textButton" :class="[$style.replyAction, $style.replyStatus]" :disabled="!active || disabled || paginator.fetching.value || paginator.error.value" @click="runAction(paginator.loadPrevious)">{{ i18n.ts._comment.previousPage }} <i class="ti ti-chevron-up" aria-hidden="true"></i></button>
		<slot name="replies" :items="paginator.items.value"></slot>
		<div v-if="showActions" :class="$style.replyActions">
			<button ref="moreButton" type="button" class="_textButton" :class="$style.replyAction" :disabled="!active || disabled" :aria-disabled="!active || disabled || paginator.fetching.value" :aria-expanded="canCollapse" :aria-busy="paginator.fetching.value" @click="activateMainAction">
				{{ mainActionLabel }}
				<span :class="$style.replyActionIcon"><MkLoading v-if="actionPending && paginator.fetching.value" em/><i v-else :class="paginator.error.value ? 'ti ti-refresh' : paginator.hasMore.value ? 'ti ti-chevron-down' : 'ti ti-chevron-up'" aria-hidden="true"></i></span>
			</button>
			<button v-if="showCollapse" ref="collapseButton" type="button" class="_textButton" :class="$style.replyAction" :disabled="!active || disabled" :aria-disabled="!active || disabled || paginator.fetching.value" @click="collapse">
				{{ i18n.ts._comment.collapseReplies }}
				<span :class="$style.replyActionIcon"><i class="ti ti-chevron-up" aria-hidden="true"></i></span>
			</button>
		</div>
	</div>
</div>
</template>

<script lang="ts">
export const COMMENT_REPLY_BATCH_SIZE = 3;
</script>

<script lang="ts" setup generic="T">
import { computed, onBeforeUnmount, ref, useTemplateRef, watch } from 'vue';
import type { CommentPaginator } from '@/utility/flat-note-replies.js';
import { i18n } from '@/i18n.js';

const props = withDefaults(defineProps<{
	nested?: boolean;
	paginator?: CommentPaginator<T> | null;
	active?: boolean;
	disabled?: boolean;
}>(), { active: true });
const emit = defineEmits<{ (event: 'collapse'): void }>();
const rootEl = useTemplateRef('rootEl');
const moreButton = useTemplateRef('moreButton');
const collapseButton = useTemplateRef('collapseButton');
// 自动预取和后台刷新不逐条转圈，只反馈用户主动触发的操作。
const actionPending = ref(false);
let disposed = false;
onBeforeUnmount(() => { disposed = true; });
const canCollapse = computed(() => !!props.paginator && (props.paginator.items.value.length > COMMENT_REPLY_BATCH_SIZE || props.paginator.hasPrevious.value));
const showCollapse = computed(() => canCollapse.value && !!props.paginator && (props.paginator.hasMore.value || props.paginator.error.value));
const showActions = computed(() => {
	const paginator = props.paginator;
	return !!paginator && (paginator.total.value != null || paginator.error.value || actionPending.value) && (paginator.hasMore.value || paginator.error.value || canCollapse.value);
});
const hasRepliesContent = computed(() => !!props.paginator && (props.paginator.items.value.length > 0 || props.paginator.hasPrevious.value || showActions.value));
const mainActionLabel = computed(() => {
	const paginator = props.paginator;
	if (!paginator) return '';
	if (paginator.error.value) return i18n.ts.retry;
	if (!paginator.hasMore.value) return i18n.ts._comment.collapseReplies;
	if (paginator.remainingCount.value == null) return i18n.ts.loading;
	return i18n.tsx._comment.expandReplies({ n: paginator.remainingCount.value });
});

async function runAction(action: () => Promise<void>): Promise<void> {
	if (!props.paginator || !props.active || props.disabled || props.paginator.fetching.value || actionPending.value) return;
	actionPending.value = true;
	try {
		await action();
	} finally {
		actionPending.value = false;
	}
}

function collapse(): void {
	const paginator = props.paginator;
	if (!paginator || !props.active || props.disabled || paginator.fetching.value) return;
	emit('collapse');
	void runAction(paginator.collapse);
}

function activateMainAction(): void {
	const paginator = props.paginator;
	if (!paginator || !props.active || props.disabled || paginator.fetching.value) return;
	if (paginator.error.value || paginator.hasMore.value) void runAction(() => expandReplies(paginator));
	else collapse();
}

async function expandReplies(paginator: CommentPaginator<T>): Promise<void> {
	let retry = paginator.error.value;
	while (!disposed && props.paginator === paginator && props.active && !props.disabled && !props.nested && !paginator.fetching.value && (retry || paginator.hasMore.value)) {
		const page = paginator.page.value;
		const remaining = paginator.remainingCount.value;
		if (retry) await paginator.retry();
		else await paginator.loadMore();
		retry = false;
		if (paginator.error.value || (paginator.page.value === page && paginator.remainingCount.value === remaining)) break;
	}
}

// 在按钮移除前转交现有焦点，异步返回时不打断用户已经转移的焦点。
watch(showCollapse, visible => {
	if (!visible && window.document.activeElement === collapseButton.value) moreButton.value?.focus({ preventScroll: true });
}, { flush: 'sync' });

watch([() => props.active, () => props.nested, () => props.paginator], () => {
	if (!props.nested && props.active && props.paginator?.total.value == null && !props.paginator?.fetching.value && !props.paginator?.error.value) void props.paginator?.loadMore();
}, { immediate: true });

defineExpose({ rootEl });
defineSlots<{
	default?: (props: { items: T[] }) => unknown;
	replies?: (props: { items: T[] }) => unknown;
}>();
</script>

<style lang="scss" module>
.thread {
	--MI-commentAvatarSize: 36px;
	--MI-commentColumnGap: 10px;
	--MI-commentReplyColumnGap: 10px;
	--MI-commentGap: 12px;
	display: grid;
	grid-template-columns: var(--MI-commentAvatarSize) minmax(0, 1fr);
	column-gap: var(--MI-commentColumnGap);
	border-top: var(--MI-divider);
}
.replies {
	grid-column: 2;
	display: flex;
	flex-direction: column;
	min-width: 0;
	margin-bottom: 10px;
	padding: 2px 10px 4px;
	border-radius: var(--MI-radius);
	background: color-mix(in srgb, var(--MI_THEME-fg) 3.5%, transparent);
}
.replies > :is(article, .nested) + :is(article, .nested) {
	--MI-commentChildDivider: var(--MI-divider);
}
.nested { display: contents; }
.replyStatus, .replyActions { margin-inline-start: calc(var(--MI-commentAvatarSize) + var(--MI-commentReplyColumnGap)); }
.replyStatus { align-self: flex-start; min-height: 24px; margin-top: 4px; }
.replyActions { display: flex; align-items: center; flex-wrap: wrap; gap: 12px; margin-top: 2px; overflow-anchor: none; }
.replyAction {
	display: inline-flex;
	align-items: center;
	gap: 4px;
	min-height: 24px;
	padding: 2px 6px;
	margin-inline-start: -6px;
	border-radius: 6px;
	font-size: .9rem;
	font-weight: 500;
	color: var(--MI_THEME-fgTransparentWeak);
	transition: color .14s ease, background-color .14s ease;
}
.replyAction:hover:not(:disabled):not([aria-disabled="true"]) {
	color: var(--MI_THEME-fg);
	background: color-mix(in srgb, var(--MI_THEME-fg) 5%, transparent);
}
.replyAction:focus-visible { outline: 2px solid var(--MI_THEME-focus); outline-offset: 2px; }
.replyActionIcon { display: inline-flex; align-items: center; justify-content: center; flex: none; width: 1em; height: 1em; }

@media (max-width: 500px) {
	.replies {
		grid-column: 1 / -1;
		margin-inline-start: 16px;
		padding: 2px 10px 4px;
	}
}
</style>

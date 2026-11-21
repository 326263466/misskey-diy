<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<div ref="rootEl" :class="[$style.thread, { [$style.nested]: nested }]">
	<slot :items="[]"></slot>
	<div v-if="!nested && paginator" :class="$style.replies" :aria-busy="paginator.fetching.value">
		<button v-if="paginator.hasPrevious.value" type="button" class="_textButton" :class="$style.replyStatus" :disabled="!active || disabled || paginator.fetching.value || paginator.error.value" :aria-label="i18n.ts._comment.previousPage" @click="runAction(paginator.loadPrevious)"><i class="ti ti-chevron-up" aria-hidden="true"></i> {{ i18n.ts.loadMore }}</button>
		<slot name="replies" :items="paginator.items.value"></slot>
		<div v-if="showActions" :class="$style.replyActions">
			<button ref="moreButton" type="button" class="_textButton" :class="$style.replyAction" :disabled="!active || disabled" :aria-disabled="!active || disabled || paginator.fetching.value" :aria-expanded="canCollapse" :aria-busy="paginator.fetching.value" @click="activateMainAction">
				{{ paginator.error.value ? i18n.ts.retry : paginator.hasMore.value ? i18n.ts.loadMore : i18n.ts.showLess }}
				<span :class="$style.replyActionIcon"><MkLoading v-if="actionPending && paginator.fetching.value" em/><i v-else :class="paginator.error.value ? 'ti ti-refresh' : paginator.hasMore.value ? 'ti ti-chevron-down' : 'ti ti-chevron-up'" aria-hidden="true"></i></span>
			</button>
			<button v-if="showCollapse" ref="collapseButton" type="button" class="_textButton" :class="$style.replyAction" :disabled="!active || disabled" :aria-disabled="!active || disabled || paginator.fetching.value" @click="collapse">
				{{ i18n.ts.showLess }}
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
import { computed, ref, useTemplateRef, watch } from 'vue';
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
const canCollapse = computed(() => !!props.paginator && (props.paginator.items.value.length > COMMENT_REPLY_BATCH_SIZE || props.paginator.hasPrevious.value));
const showCollapse = computed(() => canCollapse.value && !!props.paginator && (props.paginator.hasMore.value || props.paginator.error.value));
const showActions = computed(() => {
	const paginator = props.paginator;
	return !!paginator && (paginator.total.value != null || paginator.error.value || actionPending.value) && (paginator.hasMore.value || paginator.error.value || canCollapse.value);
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
	if (paginator.error.value) void runAction(paginator.retry);
	else if (paginator.hasMore.value) void runAction(paginator.loadMore);
	else collapse();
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
	--MI-commentAvatarSize: 32px;
	--MI-commentColumnGap: 12px;
	--MI-commentGap: 16px;
	display: grid;
	grid-template-columns: var(--MI-commentAvatarSize) minmax(0, 1fr);
	column-gap: var(--MI-commentColumnGap);
	border-top: var(--MI-divider);
}
.replies { grid-column: 2; display: flex; flex-direction: column; min-width: 0; }
.nested { display: contents; }
.replyStatus { align-self: flex-start; min-height: 32px; margin-top: 8px; }
.replyActions { display: flex; align-items: center; flex-wrap: wrap; gap: 16px; margin-top: 8px; overflow-anchor: none; }
.replyAction { display: inline-flex; align-items: center; gap: 4px; min-height: 32px; }
.replyActionIcon { display: inline-flex; align-items: center; justify-content: center; flex: none; width: 1em; height: 1em; }
</style>

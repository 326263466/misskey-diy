<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<component :is="prefer.s.enablePullToRefresh ? MkPullToRefresh : 'div'" :refresher="() => reload()">
	<template v-if="!(paginator.items.value.length === 0 && paginator.fetching.value)">
		<MkError v-if="paginator.error.value && !paginator.fetching.value" @retry="paginator.init()"/>

		<div v-else-if="paginator.items.value.length === 0" key="_empty_">
			<slot name="empty" :fetching="fetching"><MkResult type="empty" :text="i18n.ts.noNotifications"/></slot>
			<div :class="$style.loadMore">
				<template v-if="canFetchMore">
					<MkLoading v-if="loadingMore" :class="$style.loadMoreStatus" inline/>
					<MkButton v-else :class="$style.loadMoreStatus" small @click="fetchMore">{{ loadMoreError ? i18n.ts.retry : i18n.ts.loadMore }}</MkButton>
				</template>
			</div>
		</div>

		<div v-else ref="rootEl">
			<component
				:is="prefer.s.animation ? TransitionGroup : 'div'" :class="[$style.notifications, { [$style.plain]: plain }]"
				:enterActiveClass="$style.transition_x_enterActive"
				:leaveActiveClass="$style.transition_x_leaveActive"
				:enterFromClass="$style.transition_x_enterFrom"
				:leaveToClass="$style.transition_x_leaveTo"
				:moveClass="$style.transition_x_move"
				tag="div"
			>
				<div v-for="(notification, i) in paginator.items.value" :key="notification.id" :data-scroll-anchor="notification.id" :class="[$style.item, { [$style.groupStart]: isGroupStart(i), [$style.groupEnd]: isGroupEnd(i) }]">
					<h3 v-if="isGroupStart(i)" :class="$style.date"><time :datetime="notification.createdAt">{{ getDateLabel(notification.createdAt) }}</time></h3>
					<XNotification :class="$style.content" :notification="notification" :withTime="true" :full="true" :plain="plain"/>
				</div>
			</component>
			<div :class="$style.loadMore">
				<template v-if="canFetchMore">
					<MkLoading v-if="loadingMore" :class="$style.loadMoreStatus" inline/>
					<template v-else>
						<div v-if="liveActive && !fetching && !loadMoreError && !paginator.manualContinuation.value" v-appear.scroll="fetchMore" :class="$style.sentinel" aria-hidden="true"></div>
						<MkButton :class="$style.loadMoreStatus" small :disabled="!liveActive || fetching" @click="fetchMore">{{ loadMoreError ? i18n.ts.retry : i18n.ts.loadMore }}</MkButton>
					</template>
				</template>
			</div>
		</div>
	</template>
	<!-- 保留加载动画，直到本次内容挂载结束。 -->
	<MkLoading v-if="paginator.items.value.length === 0 && paginator.fetching.value" :page="pageEmpty" :data-content-loading="pageEmpty ? '' : undefined"/>
</component>
</template>

<script lang="ts" setup>
import { onActivated, onDeactivated, onUnmounted, onMounted, computed, inject, ref, useTemplateRef, TransitionGroup, markRaw, watch } from 'vue';
import * as Misskey from 'misskey-js';
import { notificationTypes } from 'misskey-js';
import { useInterval } from '@@/js/use-interval.js';
import { useDocumentVisibility } from '@@/js/use-document-visibility.js';
import { getScrollContainer, scrollToTop } from '@@/js/scroll.js';
import { dateOnlyFormat } from '@@/js/intl-const.js';
import XNotification from '@/components/MkNotification.vue';
import { useStream } from '@/stream.js';
import { i18n } from '@/i18n.js';
import MkPullToRefresh from '@/components/MkPullToRefresh.vue';
import MkButton from '@/components/MkButton.vue';
import { prefer } from '@/preferences.js';
import { store } from '@/store.js';
import { isSeparatorNeeded } from '@/utility/timeline-date-separate.js';
import { NotificationPaginator } from '@/utility/notification-paginator.js';
import { DI } from '@/di.js';

const props = withDefaults(defineProps<{
	excludeTypes?: typeof notificationTypes[number][] | null;
	pageEmpty?: boolean;
	plain?: boolean;
}>(), {
	pageEmpty: false,
	plain: false,
});

const rootEl = useTemplateRef('rootEl');
const pageActive = inject(DI.pageActive, ref(true));
const restorePending = inject(DI.routeScrollPending, ref(false));
const activated = ref(true);
const liveActive = computed(() => pageActive.value && activated.value && !restorePending.value);
onActivated(() => { activated.value = true; });
onDeactivated(() => { activated.value = false; });

const paginator = prefer.s.useGroupedNotifications ? markRaw(new NotificationPaginator('i/notifications-grouped', {
	limit: 20,
	params: () => ({ markAsRead: canMarkAllAsRead() }),
	computedParams: computed(() => ({
		excludeTypes: props.excludeTypes ?? undefined,
	})),
})) : markRaw(new NotificationPaginator('i/notifications', {
	limit: 20,
	params: () => ({ markAsRead: canMarkAllAsRead() }),
	computedParams: computed(() => ({
		excludeTypes: props.excludeTypes ?? undefined,
	})),
}));

const canFetchMore = computed(() => paginator.order.value === 'oldest' ? paginator.canFetchNewer.value : paginator.canFetchOlder.value);
const loadingMore = computed(() => paginator.order.value === 'oldest' ? paginator.fetchingNewer.value : paginator.fetchingOlder.value);
const loadMoreError = computed(() => paginator.order.value === 'oldest' ? paginator.newerError.value : paginator.olderError.value);
const fetching = computed(() => paginator.fetching.value || paginator.fetchingOlder.value || paginator.fetchingNewer.value);

function isGroupStart(index: number): boolean {
	const items = paginator.items.value;
	return index === 0 || isSeparatorNeeded(items[index - 1].createdAt, items[index].createdAt);
}

function isGroupEnd(index: number): boolean {
	const items = paginator.items.value;
	return index === items.length - 1 || isSeparatorNeeded(items[index].createdAt, items[index + 1].createdAt);
}

function getDateLabel(createdAt: string): string {
	return isSeparatorNeeded(new Date().toISOString(), createdAt) ? dateOnlyFormat.format(new Date(createdAt)) : i18n.ts.today;
}

function fetchMore() {
	if (!liveActive.value) return;
	return paginator.order.value === 'oldest' ? paginator.fetchNewer() : paginator.fetchOlder();
}

function isLive(): boolean {
	return paginator.order.value === 'newest' && paginator.initialDate == null && paginator.initialId == null;
}

function canMarkAllAsRead(): boolean {
	// The API and stream read receipts clear every category, including hidden ones.
	return liveActive.value && isLive() && !props.excludeTypes?.length;
}

const MIN_POLLING_INTERVAL = 1000 * 10;
const POLLING_INTERVAL =
	prefer.s.pollingInterval === 1 ? MIN_POLLING_INTERVAL * 1.5 * 1.5 :
	prefer.s.pollingInterval === 2 ? MIN_POLLING_INTERVAL * 1.5 :
	prefer.s.pollingInterval === 3 ? MIN_POLLING_INTERVAL :
	MIN_POLLING_INTERVAL;

if (!store.s.realtimeMode) {
	useInterval(async () => {
		if (!liveActive.value || !isLive()) return;
		paginator.fetchNewer({
			toQueue: !isTop() || isPausingUpdate,
		});
	}, POLLING_INTERVAL, {
		immediate: false,
		afterMounted: true,
	});
}

function isTop() {
	if (scrollContainer == null) return true;
	if (rootEl.value == null) return true;
	const scrollTop = scrollContainer.scrollTop;
	const tlTop = rootEl.value.offsetTop - scrollContainer.offsetTop;
	return scrollTop <= tlTop;
}

function releaseQueue() {
	if (!liveActive.value || !isLive() || paginator.fetching.value || paginator.error.value) return;
	paginator.releaseQueue();
	if (rootEl.value != null) scrollToTop(rootEl.value);
}

let scrollContainer: HTMLElement | null = null;

function onScrollContainerScroll() {
	if (liveActive.value && !paginator.fetching.value && isTop()) {
		paginator.releaseQueue();
	}
}

watch(rootEl, (el) => {
	if (el && scrollContainer == null) {
		scrollContainer = getScrollContainer(el);
		if (scrollContainer == null) return;
		scrollContainer.addEventListener('scroll', onScrollContainerScroll, { passive: true }); // ほんとはscrollendにしたいけどiosが非対応
	}
}, { immediate: true });

watch([liveActive, paginator.fetching, rootEl], ([active, initialFetching]) => {
	if (active && !initialFetching && !paginator.error.value && isLive() && !isPausingUpdate && isTop()) paginator.releaseQueue();
}, { flush: 'post' });

const visibility = useDocumentVisibility();
let isPausingUpdate = false;

watch(visibility, () => {
	if (visibility.value === 'hidden') {
		isPausingUpdate = true;
	} else { // 'visible'
		isPausingUpdate = false;
		if (liveActive.value && isTop()) {
			releaseQueue();
		}
	}
});

function onNotification(notification: Misskey.entities.Notification) {
	const type = notification.type.replace(/:grouped$/, '') as typeof notificationTypes[number];
	const isMuted = props.excludeTypes ? props.excludeTypes.includes(type) : false;
	if (canMarkAllAsRead() && window.document.visibilityState === 'visible') {
		if (store.s.realtimeMode) {
			useStream().send('readNotification');
		}
	}

	if (!isMuted && isLive()) {
		if (liveActive.value && !paginator.fetching.value && isTop() && !isPausingUpdate) {
			paginator.prepend(notification);
		} else {
			paginator.enqueue(notification);
		}
	}
}

function reload() {
	return paginator.reload();
}

let connection: Misskey.IChannelConnection<Misskey.Channels['main']> | null = null;

onMounted(() => {
	paginator.init();

	if (paginator.computedParams) {
		watch(paginator.computedParams, () => {
			paginator.reload();
		}, { immediate: false, deep: true });
	}

	if (store.s.realtimeMode) {
		connection = useStream().useChannel('main');
		connection.on('notification', onNotification);
		connection.on('notificationFlushed', () => { if (liveActive.value) void reload(); });
	}
});

onUnmounted(() => {
	if (connection) connection.dispose();
	if (scrollContainer != null) {
		scrollContainer.removeEventListener('scroll', onScrollContainerScroll);
	}
});

defineExpose({
	reload,
	paginator,
});
</script>

<style lang="scss" module>
.transition_x_move {
	transition: transform 200ms cubic-bezier(.2, 0, 0, 1);
}

.transition_x_enterActive {
	transition: transform 200ms cubic-bezier(.2, 0, 0, 1), opacity 200ms ease;

	&.content,
	.content {
		// Skip Note Rendering有効時、TransitionGroupで通知を追加するときに一瞬がくっとなる問題を抑制する
		content-visibility: visible !important;
	}
}

.transition_x_leaveActive {
	transition: height 120ms ease, opacity 120ms ease;
}

.transition_x_enterFrom {
	opacity: 0;
	transform: translateY(-8px);
}

@supports (interpolate-size: allow-keywords) {
	.transition_x_leaveTo {
		interpolate-size: allow-keywords; // heightのtransitionを動作させるために必要
		height: 0;
	}
}

.transition_x_leaveTo {
	opacity: 0;
}

@media (prefers-reduced-motion: reduce) {
	.transition_x_move,
	.transition_x_enterActive,
	.transition_x_leaveActive {
		transition: none;
	}

	.transition_x_enterFrom {
		opacity: 1;
		transform: none;
	}
}

.notifications {
	container-type: inline-size;
}

.item {
	min-width: 0;

	&:not(.groupEnd) .content::after {
		content: '';
		position: absolute;
		inset-inline: calc(var(--MI-cardPadding) + 52px) var(--MI-cardPadding);
		bottom: 0;
		border-bottom: var(--MI-divider);
	}
}

.content {
	padding: var(--MI-cardPadding);
	background: var(--MI_THEME-panel);
}

.groupStart .content {
	border-start-start-radius: var(--MI-cardRadius);
	border-start-end-radius: var(--MI-cardRadius);
}

.groupEnd .content {
	border-end-start-radius: var(--MI-cardRadius);
	border-end-end-radius: var(--MI-cardRadius);
}

.plain {
	.content {
		padding: 12px 0;
		background: transparent;
		border-radius: 0;
	}

	.item:not(.groupEnd) .content::after {
		inset-inline: 52px 0;
	}
}

.date {
	display: flex;
	align-items: center;
	gap: 12px;
	margin: 20px 2px 8px;
	color: var(--MI_THEME-fgTransparent);
	font-size: 0.8125em;
	font-weight: 600;
	line-height: 1.5;

	&::after {
		content: '';
		flex: 1;
		border-bottom: var(--MI-divider);
	}
}

.item:first-child .date {
	margin-top: var(--MI-notificationDateInset, 12px);
}

@container (max-width: 500px) {
	.item:not(.groupEnd) .content::after { inset-inline: calc(var(--MI-cardPadding) + 50px) var(--MI-cardPadding); }
	.plain .content { padding-inline: 0; }
	.plain .item:not(.groupEnd) .content::after { inset-inline: 50px 0; }
}

.loadMore {
	// 加载、重试和末页共用占位，避免贴底时因高度变化而跳动。
	position: relative;
	display: flex;
	align-items: center;
	justify-content: center;
	min-height: 64px;
	padding-block: 4px;
	box-sizing: border-box;
}

.loadMoreStatus {
	// 状态居中显示，不参与占位的高度计算。
	position: absolute;
	max-width: 100%;
}

.sentinel {
	position: absolute;
	inset-inline: 0;
	bottom: 0;
	height: 1px;
}

</style>

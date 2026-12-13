<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<component :is="prefer.s.enablePullToRefresh && pullToRefresh ? MkPullToRefresh : 'div'" :refresher="() => paginator.reload()" @contextmenu="onContextmenu">
	<div ref="content" :class="$style.content" :style="loadingHeight != null ? { minHeight: `${loadingHeight}px` } : undefined" :aria-busy="fetching || undefined" :data-content-loading="pageEmpty && autoLoad && initialLoading ? '' : undefined">
		<MkPaginationControl v-if="withControl && (feedPaginator || pagePaginator?.controls)" :paginator="paginator" :card="controlCard" :showReload="showReload" :showLoading="showLoading" :toolbarTarget="controlTarget" :style="{ marginBottom: controlTarget == null ? '10px' : '0' }">
			<template v-if="$slots.controlHeader" #header><slot name="controlHeader"></slot></template>
		</MkPaginationControl>

		<slot v-if="!initialLoading && paginator.error.value && !paginator.fetching.value" name="error" :retry="paginator.reload">
			<MkError :text="paginator.errorMessage?.value ?? undefined" @retry="paginator.reload()"/>
		</slot>
		<template v-else-if="!initialLoading && pagePaginator">
			<MkError v-if="pagePaginator.refreshError?.value" :text="pagePaginator.errorMessage?.value ?? undefined" @retry="paginator.reload()"/>
			<slot v-if="pagePaginator.total.value != null && pagePaginator.items.value.length === 0" name="empty" :fetching="fetching"><MkResult type="empty"/></slot>
			<MkPaginationBar
				v-if="pagedMode"
				:items="getItems()"
				:total="pagePaginator.total.value ?? 0"
				:page="pagePaginator.page.value"
				:pageSize="pagePaginator.pageSize.value"
				:disabled="fetching || disabled || !active"
				:loading="showLoading && pagePaginator.pendingAction?.value === 'page'"
				:inPageFooter="inPageFooter"
				:simple="simple"
				:align="align"
				:showPagination="showPagination"
				@update:page="pagePaginator.setPage"
				@update:pageSize="pagePaginator.setPageSize"
			>
				<slot v-if="pagePaginator.items.value.length > 0" :items="getItems()" :fetching="fetching"></slot>
			</MkPaginationBar>
			<template v-else>
				<slot v-if="pagePaginator.items.value.length > 0" :items="getItems()" :fetching="fetching"></slot>
				<div v-if="showPagination && pagePaginator.items.value.length > 0 && pagePaginator.hasMore.value" :class="[$style.loadMore, { [$style.compactLoadMore]: compactLoadMore }]">
					<MkLoading v-if="pagePaginator.pendingAction?.value === 'append' && showLoading" inline showLabel/>
					<template v-else-if="pagePaginator.loadMoreError.value">
						<p v-if="pagePaginator.errorMessage?.value" class="_caption" role="alert">{{ pagePaginator.errorMessage.value }}</p>
						<MkButton small :disabled="disabled || !active" @click="loadMore">{{ i18n.ts.retry }}</MkButton>
					</template>
					<template v-else>
						<div v-if="canAutoLoadMore && !fetching && !disabled" v-appear.scroll="() => { if (!pagePaginator?.loadMoreError.value) loadMore(); }" :class="$style.sentinel" aria-hidden="true"></div>
						<MkButton small :disabled="fetching || disabled || !active" @click="loadMore">{{ i18n.ts.loadMore }}</MkButton>
					</template>
				</div>
			</template>
		</template>
		<template v-else-if="!initialLoading && feedPaginator">
			<slot v-if="feedPaginator.items.value.length === 0" name="empty" :fetching="fetching"><MkResult type="empty"/></slot>
			<div v-else class="_gaps">
				<MkError v-if="feedPaginator.refreshError?.value" @retry="paginator.reload()"/>
				<p v-if="(upError || downError) && feedPaginator.errorMessage?.value" class="_caption" role="alert">{{ feedPaginator.errorMessage.value }}</p>
				<div v-if="(direction === 'up' || direction === 'both') && upButtonVisible" :class="[$style.loadMore, $style.loadMoreAbove]">
					<MkLoading v-if="upButtonLoading && showLoading" inline showLabel/>
					<MkButton v-else-if="upError" small @click="upButtonClick">{{ i18n.ts.retry }}</MkButton>
					<template v-else>
						<div v-if="canAutoLoadMore && !fetching && !disabled" v-appear.scroll.up="() => { if (!upError) upButtonClick(); }" :class="$style.sentinel" aria-hidden="true"></div>
						<MkButton small :disabled="fetching || disabled || !active" @click="upButtonClick">{{ i18n.ts.loadMore }}</MkButton>
					</template>
				</div>
				<slot :items="getItems()" :fetching="fetching"></slot>
				<div v-if="(direction === 'down' || direction === 'both') && !feedPaginator.noPaging && downButtonVisible" :class="$style.loadMore">
					<MkLoading v-if="downButtonLoading && showLoading" inline showLabel/>
					<MkButton v-else-if="downError" small @click="downButtonClick">{{ i18n.ts.retry }}</MkButton>
					<template v-else>
						<div v-if="canAutoLoadMore && !fetching && !disabled" v-appear.scroll="() => { if (!downError) downButtonClick(); }" :class="$style.sentinel" aria-hidden="true"></div>
						<MkButton small :disabled="fetching || disabled || !active" @click="downButtonClick">{{ i18n.ts.loadMore }}</MkButton>
					</template>
				</div>
			</div>
		</template>

		<!-- 先挂载结果，再移除独立的加载节点，不提前结束动画。 -->
		<template v-if="initialLoading">
			<slot name="loading">
				<MkLoading v-if="showLoading" :page="pageEmpty" :showLabel="false"/>
				<div v-else :class="{ [$style.pageState]: pageEmpty }" aria-busy="true"></div>
			</slot>
		</template>
	</div>
</component>
</template>

<script lang="ts">
export type MkPaginationOptions = {
	autoLoad?: boolean;
	showLoading?: boolean;
	showReload?: boolean;
	direction?: 'up' | 'down' | 'both';
	pullToRefresh?: boolean;
	withControl?: boolean;
	controlCard?: boolean;
	controlTarget?: HTMLElement | null;
	pageEmpty?: boolean;
	inPageFooter?: boolean;
	disabled?: boolean;
	simple?: boolean;
	align?: 'start' | 'center' | 'end';
	showPagination?: boolean;
	/** 管理列表使用页码，前台内容默认滚动追加。 */
	paged?: boolean;
	/** 弹窗内的自动续页不保留页面底部占位。 */
	compactLoadMore?: boolean;
};
</script>

<script lang="ts" setup generic="T extends IPaginator | IPagedPaginator">
import { isLink } from '@@/js/is-link.js';
import { onActivated, onDeactivated, onMounted, computed, inject, watch, unref, ref, useTemplateRef } from 'vue';
import type { UnwrapRef } from 'vue';
import type { IPaginator } from '@/utility/paginator.js';
import type { IPagedPaginator } from '@/utility/paged-paginator.js';
import { i18n } from '@/i18n.js';
import { prefer } from '@/preferences.js';
import MkPullToRefresh from '@/components/MkPullToRefresh.vue';
import MkPaginationControl from '@/components/MkPaginationControl.vue';
import MkButton from '@/components/MkButton.vue';
import MkPaginationBar from '@/components/MkPaginationBar.vue';
import { useAdminPresentation } from '@/admin/context.js';
import { DI } from '@/di.js';
import * as os from '@/os.js';

const props = withDefaults(defineProps<MkPaginationOptions & { paginator: T }>(), {
	autoLoad: true,
	showLoading: true,
	showReload: true,
	direction: 'down',
	pullToRefresh: true,
	withControl: false,
	controlCard: false,
	controlTarget: null,
	pageEmpty: false,
	inPageFooter: false,
	disabled: false,
	simple: false,
	align: 'end',
	showPagination: true,
	paged: undefined,
	compactLoadMore: false,
});

const pagedMode = useAdminPresentation(() => props.paged);
const feedPaginator = computed(() => props.paginator.kind === 'feed' ? props.paginator as IPaginator : null);
const pagePaginator = computed(() => props.paginator.kind === 'page' ? props.paginator as IPagedPaginator : null);
const fetching = computed(() => props.paginator.fetching.value || !!feedPaginator.value && (feedPaginator.value.fetchingOlder.value || feedPaginator.value.fetchingNewer.value));
const initialLoading = computed(() => props.paginator.fetching.value && (pagePaginator.value ? pagePaginator.value.total.value == null : props.paginator.items.value.length === 0));
const content = useTemplateRef('content');
const loadingHeight = ref<number | null>(null);
let pendingPaginatorHeight: number | null = null;
const componentActive = ref(true);
const pageActive = inject(DI.pageActive, ref(true));
const restorePending = inject(DI.routeScrollPending, ref(false));
const active = computed(() => componentActive.value && pageActive.value);
const canAutoLoadMore = computed(() => active.value && !restorePending.value);
onActivated(() => { componentActive.value = true; });
onDeactivated(() => { componentActive.value = false; });

watch(() => props.paginator, paginator => {
	const needsInitialLoad = paginator.fetching.value || (paginator.kind === 'page' ? paginator.total.value == null : paginator.items.value.length === 0);
	if (!needsInitialLoad) {
		loadingHeight.value = null;
		pendingPaginatorHeight = null;
		return;
	}
	const height = content.value?.getBoundingClientRect().height ?? 0;
	if (height > 0) {
		pendingPaginatorHeight = height;
		loadingHeight.value = height;
	}
}, { flush: 'sync' });

watch(() => props.paginator.fetching.value, value => {
	// 筛选和翻页保留原高度，避免卡片收缩后又展开。
	if (value) {
		const measured = content.value?.getBoundingClientRect().height ?? 0;
		const preserved = measured > 0 ? measured : pendingPaginatorHeight;
		loadingHeight.value = preserved && preserved > 0 ? preserved : null;
		pendingPaginatorHeight = null;
	} else {
		loadingHeight.value = null;
		pendingPaginatorHeight = null;
	}
}, { flush: 'sync' });

onMounted(() => {
	const initialized = new WeakSet<IPaginator | IPagedPaginator>();
	const loadedParams = new WeakMap<IPaginator | IPagedPaginator, string>();
	const pendingReset = new WeakSet<IPaginator | IPagedPaginator>();
	watch(() => props.paginator, (paginator, _previous, onCleanup) => {
		const params = JSON.stringify(paginator.computedParams?.value ?? null);
		const paramsChanged = loadedParams.has(paginator) && loadedParams.get(paginator) !== params;
		if (paramsChanged) pendingReset.add(paginator);
		if (props.autoLoad && active.value) {
			if (paginator.kind === 'feed') {
				if (!initialized.has(paginator) || paginator.computedParams != null) void paginator.init();
			} else if (paginator.total.value == null || pendingReset.has(paginator)) {
				void paginator.reset();
			} else if (pagedMode.value) {
				void paginator.reload();
			}
			initialized.add(paginator);
			loadedParams.set(paginator, params);
			pendingReset.delete(paginator);
		}
		if (paginator.computedParams) {
			onCleanup(watch(paginator.computedParams, () => {
				if (active.value && props.autoLoad) {
					loadedParams.set(paginator, JSON.stringify(paginator.computedParams?.value ?? null));
					pendingReset.delete(paginator);
					void (paginator.kind === 'page' ? paginator.reset() : paginator.reload());
				} else {
					pendingReset.add(paginator);
					if (props.autoLoad && paginator.kind === 'page') paginator.invalidate();
				}
			}, { deep: true }));
		}
		if (paginator.kind === 'page') onCleanup(() => { if (props.autoLoad) paginator.invalidate(); });
	}, { immediate: true });
	watch([active, () => props.autoLoad], ([value, autoLoad], [previousActive, previousAutoLoad]) => {
		const paginator = props.paginator;
		if (!value) {
			if (autoLoad && paginator.kind === 'page') paginator.invalidate();
			return;
		}
		if (!autoLoad) return;
		if (paginator.kind === 'page') {
			initialized.add(paginator);
			if (pendingReset.has(paginator) || paginator.total.value == null) void paginator.reset();
			else if (pagedMode.value && !previousActive && previousAutoLoad) void paginator.reload();
		} else if (pendingReset.has(paginator) || !initialized.has(paginator)) {
			initialized.add(paginator);
			void paginator.init();
		}
		loadedParams.set(paginator, JSON.stringify(paginator.computedParams?.value ?? null));
		pendingReset.delete(paginator);
	});
});

function getItems() {
	return unref(props.paginator.items) as UnwrapRef<T['items']>;
}

function onContextmenu(ev: PointerEvent) {
	if (!props.showReload || props.disabled) return;
	if (ev.target && isLink(ev.target as HTMLElement)) return;
	if (window.getSelection()?.toString() !== '') return;
	ev.preventDefault();
	ev.stopPropagation();
	os.contextMenu([{
		icon: 'ti ti-refresh', text: i18n.ts.reload, action: () => props.paginator.reload(),
	}], ev);
}

const upError = computed(() => feedPaginator.value?.order.value === 'oldest' ? feedPaginator.value.olderError.value : feedPaginator.value?.newerError.value);
const downError = computed(() => feedPaginator.value?.order.value === 'oldest' ? feedPaginator.value.newerError.value : feedPaginator.value?.olderError.value);
const upButtonVisible = computed(() => feedPaginator.value?.order.value === 'oldest' ? feedPaginator.value.canFetchOlder.value : feedPaginator.value?.canFetchNewer.value);
const upButtonLoading = computed(() => feedPaginator.value?.order.value === 'oldest' ? feedPaginator.value.fetchingOlder.value : feedPaginator.value?.fetchingNewer.value);
const downButtonVisible = computed(() => feedPaginator.value?.order.value === 'oldest' ? feedPaginator.value.canFetchNewer.value : feedPaginator.value?.canFetchOlder.value);
const downButtonLoading = computed(() => feedPaginator.value?.order.value === 'oldest' ? feedPaginator.value.fetchingNewer.value : feedPaginator.value?.fetchingOlder.value);

function upButtonClick() {
	const paginator = feedPaginator.value;
	if (!paginator || !active.value || !upButtonVisible.value || fetching.value || props.disabled) return;
	void (paginator.order.value === 'oldest' ? paginator.fetchOlder() : paginator.fetchNewer());
}

function downButtonClick() {
	const paginator = feedPaginator.value;
	if (!paginator || !active.value || !downButtonVisible.value || fetching.value || props.disabled) return;
	void (paginator.order.value === 'oldest' ? paginator.fetchNewer() : paginator.fetchOlder());
}

function loadMore() {
	if (!active.value || fetching.value || props.disabled) return;
	void pagePaginator.value?.loadMore();
}

defineSlots<{
	controlHeader?: () => void;
	loading?: () => void;
	error?: (props: { retry: () => Promise<void> }) => void;
	empty?: (props: { fetching: boolean }) => void;
	default?: (props: { items: UnwrapRef<T['items']>; fetching: boolean }) => void;
}>();
</script>

<style lang="scss" module>
@use "../styles/page-state.scss";

.pageState { @include page-state.surface; }
.content { position: relative; min-width: 0; }

.loadMore {
	position: relative;
	display: flex;
	flex-direction: column;
	align-items: center;
	justify-content: center;
	gap: 8px;
	min-height: 64px;
	padding-block: 4px;
	box-sizing: border-box;
}

.compactLoadMore {
	min-height: 0;
	padding-block: 0;
}

.sentinel {
	position: absolute;
	inset-inline: 0;
	bottom: 0;
	height: 1px;
}

.loadMoreAbove > .sentinel {
	top: 0;
	bottom: auto;
}
</style>

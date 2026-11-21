<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<PageWithHeader v-model:tab="src" pageScroll :embedded="mobileLayout" translucentOnScroll :class="{ [$style.mobile]: mobileLayout }" :actions="headerActions" :tabs="headerTabs" :swipable="true" :canOmitTitle="true">
	<div class="_pageBody" :class="$style.body">
		<MkPostForm v-if="$i && !mobileLayout && prefer.r.showFixedPostForm.value" class="_panel" fixed :autofocus="false" style="margin-bottom: var(--MI-pageHeaderGap);"/>
		<KeepAlive :max="prefer.s.numberOfPageCache">
			<TabPage ref="tlComponent" :key="timelineKey" :component="MkStreamingNotesTimeline" :identity="timelineKey" :isSelected="isTimelineSelected" :pageProps="timelineProps"/>
		</KeepAlive>
	</div>
</PageWithHeader>
</template>

<script lang="ts" setup>
import { computed, inject, KeepAlive, watch, useTemplateRef, onMounted, onActivated } from 'vue';
import type { Ref } from 'vue';
import type { Tab } from '@/components/global/MkPageHeader.tabs.vue';
import type { MenuItem } from '@/types/menu.js';
import type { BasicTimelineType } from '@/timelines.js';
import type { PageHeaderItem } from '@/types/page-header.js';
import MkStreamingNotesTimeline from '@/components/MkStreamingNotesTimeline.vue';
import MkPostForm from '@/components/MkPostForm.vue';
import * as os from '@/os.js';
import { store } from '@/store.js';
import { i18n } from '@/i18n.js';
import { $i } from '@/i.js';
import { definePage } from '@/page.js';
import { deviceKind } from '@/utility/device-kind.js';
import { deepMerge } from '@/utility/merge.js';
import { isAvailableBasicTimeline } from '@/timelines.js';
import { prefer } from '@/preferences.js';
import { useRouter } from '@/router.js';
import { TabPage } from '@/composables/use-tab-page.js';
import type { TabPageHandle } from '@/composables/use-tab-page.js';

const props = defineProps<{
	initialTab?: string;
}>();

const router = useRouter();
const mobileLayout = inject<Readonly<Ref<boolean>>>('mobileLayout', computed(() => deviceKind === 'smartphone' || window.innerWidth <= 500));

const tlComponent = useTemplateRef<TabPageHandle<{ reloadTimeline: () => void; refreshing: boolean }>>('tlComponent');

type TimelinePageSrc = 'recommended' | 'latest' | 'following';

// 路径未指定标签时（/timeline）沿用上次的选择
const src = computed<TimelinePageSrc>({
	get: () => {
		if (props.initialTab === 'recommended' || props.initialTab === 'latest') return props.initialTab;
		if (!$i) return 'recommended';
		if (props.initialTab === 'following') return 'following';
		return store.r.tl.value.tab ?? (store.r.tl.value.src === 'home' ? 'following' : 'recommended');
	},
	set: (x: TimelinePageSrc) => setSrc(x),
});

function setSrc(newSrc: TimelinePageSrc, replace = false) {
	saveSrc(newSrc);
	if (props.initialTab === newSrc) return;
	if (replace) router.replace('/timeline/:initialTab?', { params: { initialTab: newSrc } });
	else router.push('/timeline/:initialTab?', { params: { initialTab: newSrc } });
}

// 推荐和最新使用相同范围，受原时间线角色策略约束。
const recommendedScope = computed<'global' | 'local'>(() => isAvailableBasicTimeline('global') ? 'global' : 'local');

// 立即同步标签前先初始化推荐源，直接刷新 /timeline/recommended 时才能保存选择。
watch(() => props.initialTab, (tab) => {
	if ($i && (tab === 'recommended' || tab === 'latest' || tab === 'following')) saveSrc(tab);
}, { immediate: true });

const effectiveSrc = computed(() => src.value === 'following' ? 'home' : src.value === 'latest' ? recommendedScope.value : 'recommended');

const srcForAvailability = computed<BasicTimelineType>(() => src.value === 'following' ? 'home' : recommendedScope.value);
const withRenotes = computed<boolean>({
	get: () => store.r.tl.value.filter.withRenotes,
	set: (x) => saveTlFilter('withRenotes', x),
});

const onlyFiles = computed<boolean>({
	get: () => store.r.tl.value.filter.onlyFiles,
	set: (x) => saveTlFilter('onlyFiles', x),
});

const withSensitive = computed<boolean>({
	get: () => store.r.tl.value.filter.withSensitive,
	set: (x) => saveTlFilter('withSensitive', x),
});

const timelineKey = computed(() => JSON.stringify([effectiveSrc.value, srcForAvailability.value, withRenotes.value, onlyFiles.value, withSensitive.value]));
const isTimelineSelected = (identity: string) => identity === timelineKey.value;
const timelineProps = computed(() => ({
	pageEmpty: true, src: effectiveSrc.value, withRenotes: withRenotes.value,
	recommendationScope: recommendedScope.value, withSensitive: withSensitive.value, onlyFiles: onlyFiles.value, sound: true,
}));

const showFixedPostForm = prefer.model('showFixedPostForm');

function saveSrc(newSrc: TimelinePageSrc): void {
	const storedSrc = newSrc === 'following' ? 'home' : recommendedScope.value;
	const out = deepMerge({ src: storedSrc, tab: newSrc }, store.s.tl);

	store.set('tl', out);
}

function saveTlFilter(key: 'withRenotes' | 'withSensitive' | 'onlyFiles', newValue: boolean) {
	const out = deepMerge({ filter: { [key]: newValue } }, store.s.tl);
	store.set('tl', out);
}

function switchTlIfNeeded() {
	// 当前 tab 对应的时间线被角色策略禁用时，退到另一个可用的 tab
	if (src.value === 'following' && !isAvailableBasicTimeline('home')) {
		setSrc('recommended', true);
	} else if (src.value !== 'following' && !isAvailableBasicTimeline(srcForAvailability.value) && isAvailableBasicTimeline('home')) {
		setSrc('following', true);
	}
}

onMounted(() => {
	switchTlIfNeeded();
});
onActivated(() => {
	switchTlIfNeeded();
});

const headerActions = computed<PageHeaderItem[]>(() => {
	const items: PageHeaderItem[] = [{
		icon: 'ti ti-dots',
		text: i18n.ts.options,
		handler: (ev) => {
			const menuItems: MenuItem[] = [];

			menuItems.push({
				type: 'switch',
				icon: 'ti ti-repeat',
				text: i18n.ts.showRenotes,
				ref: withRenotes,
			});

			menuItems.push({
				type: 'switch',
				icon: 'ti ti-eye-exclamation',
				text: i18n.ts.withSensitive,
				ref: withSensitive,
			}, {
				type: 'switch',
				icon: 'ti ti-photo',
				text: i18n.ts.fileAttachedOnly,
				ref: onlyFiles,
			});
			if ($i && !mobileLayout.value) {
				menuItems.push({ type: 'divider' }, {
					type: 'switch',
					text: i18n.ts.showFixedPostForm,
					ref: showFixedPostForm,
				});
			}

			os.popupMenu(menuItems, ev.currentTarget ?? ev.target);
		},
	}];

	if (!mobileLayout.value || !prefer.s.enablePullToRefresh) {
		items.unshift({
			icon: 'ti ti-refresh',
			text: i18n.ts.reload,
			loading: tlComponent.value?.content?.refreshing ?? false,
			handler: () => {
				tlComponent.value?.content?.reloadTimeline();
			},
		});
	}

	return items;
});

const headerTabs = computed(() => [
	{
		key: 'recommended',
		title: i18n.ts.recommended,
	},
	{
		key: 'latest',
		title: i18n.ts._article.latest,
	},
	...($i ? [{
		key: 'following',
		title: i18n.ts._article.following,
	}] : []),
] as Tab[]);

definePage(() => ({
	title: i18n.ts.timeline,
	icon: src.value === 'following' ? 'ti ti-home' : src.value === 'latest' ? 'ti ti-clock' : 'ti ti-sparkles',
}));
</script>

<style lang="scss" module>
.body {
	padding-bottom: 0;
}

.mobile {
	--MI-pageHeaderHeight: var(--MI-mobileTabHeight);
	--MI-pageHeaderRadius: 0px;
}
</style>

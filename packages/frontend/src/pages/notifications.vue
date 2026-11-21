<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<PageWithHeader :embedded="mobileLayout">
	<template #header-actions>
		<div :class="$style.tools">
			<MkPaginationControl v-if="currentPaginator" :key="tab" :paginator="currentPaginator" compact/>
			<button v-if="tab !== 'directNotes'" v-tooltip="i18n.ts.filter" type="button" class="_button" :class="[$style.toolButton, { [$style.active]: currentFilter != null }]" :aria-label="i18n.ts.filter" :aria-pressed="currentFilter != null" @click="setFilter"><i class="ti ti-filter" aria-hidden="true"></i></button>
			<button v-if="tab !== 'directNotes'" v-tooltip="i18n.ts.markAllAsRead" type="button" class="_button" :class="$style.toolButton" :aria-label="i18n.ts.markAllAsRead" @click="markAllAsRead"><i class="ti ti-checks" aria-hidden="true"></i></button>
		</div>
	</template>
	<div class="_pageBody">
		<!-- 指定用户可见但未 @ 的帖子不会产生通知，只能按帖子列表查看。 -->
		<KeepAlive :max="prefer.s.numberOfPageCache">
			<TabPage ref="notificationsTimeline" :key="timelineKey" :component="tab === 'directNotes' ? MkNotesTimeline : MkStreamingNotificationsTimeline" :identity="timelineKey" :isSelected="isTimelineSelected" :pageProps="timelineProps"/>
		</KeepAlive>
	</div>
</PageWithHeader>
</template>

<script lang="ts" setup>
import { computed, inject, KeepAlive, markRaw, ref, useCssModule, useTemplateRef } from 'vue';
import type { ComputedRef, Ref } from 'vue';
import { notificationTypes } from 'misskey-js';
import type { MenuItem } from '@/types/menu.js';
import type { NotificationType } from '@/utility/notification-types.js';
import MkStreamingNotificationsTimeline from '@/components/MkStreamingNotificationsTimeline.vue';
import MkNotesTimeline from '@/components/MkNotesTimeline.vue';
import MkPaginationControl from '@/components/MkPaginationControl.vue';
import * as os from '@/os.js';
import { i18n } from '@/i18n.js';
import { navigationIcons } from '@/navigation-icons.js';
import { definePage } from '@/page.js';
import { useRouter } from '@/router.js';
import { Paginator } from '@/utility/paginator.js';
import type { IPaginator } from '@/utility/paginator.js';
import {
	getNotificationCategoryIcon,
	getNotificationCategoryLabel,
	getNotificationTypeIcon,
	getNotificationTypeLabel,
	getUncategorizedNotificationTypes,
	isNotificationCategory,
	notificationCategories,
} from '@/utility/notification-types.js';
import type { NotificationCategory } from '@/utility/notification-types.js';
import { prefer } from '@/preferences.js';
import { TabPage } from '@/composables/use-tab-page.js';
import type { TabPageHandle } from '@/composables/use-tab-page.js';
import { deviceKind } from '@/utility/device-kind.js';

type NotificationListTab = 'all' | NotificationCategory;

const props = withDefaults(defineProps<{
	initialTab?: string;
}>(), {
	initialTab: 'all',
});

const router = useRouter();
const $style = useCssModule();
const mobileLayout = inject<Readonly<Ref<boolean>>>('mobileLayout', computed(() => deviceKind === 'smartphone' || window.innerWidth <= 500));
// 地址统一用小写连字符：/my/notifications/direct-notes
const tab = computed<NotificationListTab | 'directNotes'>(() => {
	if (props.initialTab === 'direct-notes') return 'directNotes';
	return isNotificationCategory(props.initialTab) ? props.initialTab : 'all';
});

function openTab(value: NotificationListTab) {
	router.pushByPath(value === 'all' ? '/my/notifications' : `/my/notifications/${value}`);
}

const notificationsTimeline = useTemplateRef<TabPageHandle<{ paginator: IPaginator }>>('notificationsTimeline');
// 每个分类各自记住筛选，切换分类后再回来仍保持。
const filters = ref<Record<NotificationListTab, NotificationType | null>>({ all: null, mentions: null, reactions: null, follows: null, chat: null, system: null });
const currentFilter = computed(() => tab.value === 'directNotes' ? null : filters.value[tab.value]);
const excludeTypes = computed(() => {
	if (currentFilter.value) return notificationTypes.filter(type => type !== currentFilter.value);
	if (tab.value === 'all' || tab.value === 'directNotes') return null;
	const included: readonly NotificationType[] = notificationCategories[tab.value];
	return notificationTypes.filter(type => !included.includes(type));
});

const directNotesPaginator = markRaw(new Paginator('notes/mentions', {
	limit: 10,
	params: {
		visibility: 'specified',
	},
}));

const timelineKey = computed(() => `${tab.value}:${currentFilter.value ?? 'all'}`);
const isTimelineSelected = (identity: string) => identity === timelineKey.value;
const timelineProps = computed(() => tab.value === 'directNotes'
	? { paginator: directNotesPaginator, withControl: false, pageEmpty: true, noGap: true }
	: { class: $style.notifications, excludeTypes: excludeTypes.value, pageEmpty: true });
const currentPaginator: ComputedRef<IPaginator | undefined> = computed(() => tab.value === 'directNotes' ? directNotesPaginator : notificationsTimeline.value?.content?.paginator);

// 选中某个分类的子类型时跳到该分类，左侧菜单和内容保持一致。
function typeItems(target: NotificationListTab, types: readonly NotificationType[]): MenuItem[] {
	return types.map(type => ({
		text: getNotificationTypeLabel(type),
		icon: getNotificationTypeIcon(type),
		active: tab.value === target && filters.value[target] === type,
		action: () => {
			filters.value[target] = type;
			if (tab.value !== target) openTab(target);
		},
	}));
}

function setFilter(ev: PointerEvent) {
	if (tab.value === 'directNotes') return;
	const current = tab.value;
	const items: MenuItem[] = [{
		text: i18n.ts.all,
		icon: 'ti ti-inbox',
		active: currentFilter.value == null,
		action: () => {
			filters.value[current] = null;
		},
	}, { type: 'divider' }];
	if (current !== 'all') {
		items.push(...typeItems(current, notificationCategories[current]));
	} else {
		for (const category of Object.keys(notificationCategories) as NotificationCategory[]) {
			items.push({
				type: 'parent',
				text: getNotificationCategoryLabel(category),
				icon: getNotificationCategoryIcon(category),
				children: [{
					text: i18n.ts.all,
					icon: 'ti ti-inbox',
					action: () => {
						filters.value[category] = null;
						openTab(category);
					},
				}, { type: 'divider' }, ...typeItems(category, notificationCategories[category])],
			});
		}
		items.push(...typeItems('all', getUncategorizedNotificationTypes(notificationTypes)));
	}
	os.popupMenu(items, ev.currentTarget ?? ev.target);
}

function markAllAsRead() {
	// 失败提示由 apiWithDialog 处理。
	os.apiWithDialog('notifications/mark-all-as-read', {}).then(() => {
		os.toast(i18n.ts.allMarkedAsRead, 'success');
	}, () => {});
}

definePage(() => ({
	title: i18n.ts.notifications,
	icon: navigationIcons.notifications,
}));
</script>

<style module lang="scss">
.notifications {
	--MI-notificationDateInset: v-bind("mobileLayout ? '12px' : '0px'");
	min-width: 0;
}

.tools {
	display: flex;
	align-items: center;
	flex-wrap: wrap;
	gap: 4px;
	min-width: 0;
}

.toolButton {
	display: grid;
	place-items: center;
	flex: none;
	width: 32px;
	height: 32px;
	border-radius: var(--MI-radius);
	color: var(--MI_THEME-fgTransparent);

	&:hover { background: var(--MI_THEME-buttonHoverBg); }
	&.active { color: var(--MI_THEME-accent); background: var(--MI_THEME-accentedBg); }
	&:focus-visible { outline: 2px solid var(--MI_THEME-focus); outline-offset: 2px; }
}
</style>

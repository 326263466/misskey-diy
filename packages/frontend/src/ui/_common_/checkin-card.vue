<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<MkContainer :showHeader="false" role="region" :aria-label="i18n.ts._checkin.dailyCheckin">
	<MkA v-if="!checkedInToday" to="/checkin" :class="$style.reward">
		<i class="ti ti-gift" aria-hidden="true"></i>{{ i18n.ts._checkin.checkIn }}
	</MkA>
	<button v-else ref="actionButton" type="button" class="_button" :class="$style.reward" :disabled="rewardLoading" @click="showReward">
		<i class="ti ti-gift" aria-hidden="true"></i>
		{{ status?.todayPoints != null ? i18n.tsx._checkin.rewardReceivedToday({ n: numberFormat.format(status.todayPoints) }) : i18n.ts._checkin.checkedIn }}
	</button>

	<div :class="$style.tabs" role="group" :aria-label="i18n.ts._checkin.ranking">
		<button v-for="tab in tabs" :key="tab.type" type="button" class="_button" :class="$style.tab" :aria-pressed="selectedTab.type === tab.type" @click="selectedTab = tab">{{ tab.label }}</button>
	</div>

	<ul v-if="items?.length" :class="$style.list" :aria-label="selectedTab.label">
		<li v-for="item in items" :key="item.user.id">
			<MkA :to="userPage(item.user)" :class="$style.row">
				<MkAvatar :user="item.user" :link="false" imageOnly :class="$style.avatar"/>
				<span :class="$style.identity">
					<MkUserName :user="item.user" :class="$style.name"/>
					<MkTime v-if="selectedTab.type === 'today'" :time="item.checkedInAt" :datetime="item.checkedInAt" :class="$style.time"/>
				</span>
				<span v-if="selectedTab.type === 'today'" :class="$style.value" :title="i18n.ts._checkin.totalPoints"><i class="ti ti-coins" role="img" :aria-label="i18n.ts._checkin.totalPoints"></i>{{ numberFormat.format(item.checkinPoints) }}</span>
				<span v-else-if="selectedTab.type === 'consecutive'" :class="$style.value">{{ i18n.tsx._checkin.streakDaysLabel({ n: numberFormat.format(item.days) }) }}</span>
				<span v-else :class="$style.value">{{ i18n.tsx._checkin.totalDaysLabel({ n: numberFormat.format(item.days) }) }}</span>
			</MkA>
		</li>
	</ul>
	<p v-else-if="items === null" class="_cardEmpty">
		<button type="button" class="_textButton" @click="refreshHomeSidebar(true)">{{ i18n.ts.retry }}</button>
	</p>
	<p v-else class="_cardEmpty" :aria-busy="items === undefined">
		<template v-if="items !== undefined">{{ i18n.ts._checkin.noEntries }}</template>
	</p>

	<MkA to="/community-ranking?type=checkin" class="_homeSidebarFooter">{{ i18n.ts._checkin.ranking }}</MkA>
</MkContainer>
</template>

<script lang="ts" setup>
import { computed, onBeforeUnmount, ref, useTemplateRef, watch } from 'vue';
import { userPage } from '@@/js/user.js';
import { versatileLang } from '@@/js/intl-const.js';
import MkContainer from '@/components/MkContainer.vue';
import { i18n } from '@/i18n.js';
import { useCheckinStatus } from '@/composables/use-checkin-status.js';
import { misskeyApi } from '@/utility/misskey-api.js';
import { refreshHomeSidebar, useHomeSidebar } from '@/utility/home-sidebar.js';
import MkCheckinSuccessDialog from '@/components/MkCheckinSuccessDialog.vue';
import * as os from '@/os.js';

const { checkedInToday, status } = useCheckinStatus();
const actionButton = useTemplateRef<HTMLButtonElement>('actionButton');
const tabs = [
	{ type: 'today', label: i18n.ts._checkin.todayCheckin },
	{ type: 'consecutive', label: i18n.ts._checkin.consecutiveDays },
	{ type: 'total', label: i18n.ts._checkin.totalDays },
] as const;
const selectedTab = ref<(typeof tabs)[number]>(tabs[0]);
const sidebar = useHomeSidebar();
const rankings = computed(() => sidebar.value?.rankings);
const items = computed(() => rankings.value?.[selectedTab.value.type]);
const numberFormat = new Intl.NumberFormat(versatileLang, { maximumFractionDigits: 2 });
const rewardLoading = ref(false);
let successDialog: { dispose: () => void } | undefined;
let rewardRequest: AbortController | undefined;

watch([checkedInToday, () => status.value?.today], (_current, [, previousDay]) => {
	if (previousDay != null) void refreshHomeSidebar(true);
});

async function showReward() {
	if (successDialog || rewardLoading.value) return;
	rewardLoading.value = true;
	const controller = new AbortController();
	rewardRequest = controller;
	try {
		const result = await misskeyApi('i/checkin-status', {}, undefined, controller.signal);
		if (controller.signal.aborted || !result.checkedInToday) return;
		successDialog = os.popup(MkCheckinSuccessDialog, {
			points: result.todayPoints ?? null,
			consecutiveDays: result.consecutiveDays,
			earnedMakeupCards: result.rewardDates.includes(result.today) ? 1 : 0,
			returnFocusTo: actionButton.value ?? undefined,
		}, {
			closed: () => { successDialog?.dispose(); successDialog = undefined; },
		});
	} catch {
		if (!controller.signal.aborted) os.toast(i18n.ts._checkin.loadFailed, 'info');
	} finally {
		rewardLoading.value = false;
	}
}

onBeforeUnmount(() => {
	rewardRequest?.abort();
	successDialog?.dispose();
});
</script>

<style lang="scss" module>
.reward {
	display: flex;
	align-items: center;
	justify-content: center;
	gap: 5px;
	width: 100%;
	padding: 9px var(--MI-cardPadding);
	box-sizing: border-box;
	border-bottom: var(--MI-divider);
	background: linear-gradient(90deg, var(--MI-checkinPromptStart), var(--MI-checkinPromptEnd) 50%);
	background-clip: text;
	-webkit-text-fill-color: transparent;
	color: var(--MI-checkinPromptEnd);
	font-size: 1rem;
	line-height: 1.4;
	text-align: center;

	> i {
		flex-shrink: 0;
		font-size: 16px;
		color: var(--MI-checkinPromptStart);
		-webkit-text-fill-color: currentColor;
	}

	&:disabled {
		cursor: wait;
		opacity: .7;
	}
}

.tabs {
	display: grid;
	grid-template-columns: repeat(3, minmax(0, 1fr));
	padding-inline: var(--MI-cardPadding);
	border-bottom: var(--MI-divider);
}

.tab {
	min-width: 0;
	padding: 9px 2px;
	color: var(--MI_THEME-fgTransparentWeak);
	font-size: .93rem;
	line-height: 1.4;
	text-align: center;
	white-space: nowrap;

	&:hover {
		color: var(--MI_THEME-fg);
	}

	&[aria-pressed="true"] {
		color: var(--MI_THEME-accent);
		font-weight: 600;
	}

	&:focus-visible {
		outline: 2px solid var(--MI_THEME-focus);
		outline-offset: -2px;
	}
}

.list {
	margin: 0;
	padding: 6px calc(var(--MI-cardPadding) - 6px);
	list-style: none;
}

.row {
	display: flex;
	align-items: center;
	gap: 8px;
	padding: 6px;
	border-radius: var(--MI-cardRadius);
	color: inherit;

	&:hover {
		background: var(--MI_THEME-panelHighlight);
	}
}

.avatar {
	flex: 0 0 auto;
	width: 28px;
	height: 28px;
	border-radius: var(--MI-cardRadius);
}

.identity {
	display: flex;
	flex: 1;
	flex-direction: column;
	min-width: 0;
}

.name {
	overflow: hidden;
	font-size: 1rem;
	line-height: 1.35;
	white-space: nowrap;
	text-overflow: ellipsis;
}

.time {
	font-size: .88rem;
	line-height: 1.3;
	color: var(--MI_THEME-fgTransparentWeak);
}

.value {
	display: inline-flex;
	flex-shrink: 0;
	align-items: center;
	gap: 3px;
	font-size: .93rem;
	font-variant-numeric: tabular-nums;
	color: var(--MI_THEME-fgTransparentWeak);
	white-space: nowrap;

	> i {
		font-size: 1em;
	}
}
</style>

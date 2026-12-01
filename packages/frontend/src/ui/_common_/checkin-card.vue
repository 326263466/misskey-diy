<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<section class="_panel _card" :class="$style.root" :aria-label="i18n.ts._checkin.dailyCheckin">
	<MkA v-if="!checkedInToday" to="/checkin" :class="$style.reward">
		<i class="ti ti-gift" aria-hidden="true"></i>{{ i18n.ts._checkin.claimReward }}
	</MkA>
	<button v-else ref="actionButton" type="button" class="_button" :class="$style.reward" :disabled="rewardLoading" @click="showReward">
		<i class="ti ti-gift" aria-hidden="true"></i>
		{{ status?.todayPoints != null ? i18n.tsx._checkin.rewardReceivedToday({ n: numberFormat.format(status.todayPoints) }) : i18n.ts._checkin.checkedIn }}
	</button>
	<div :class="$style.tabs" role="group" :aria-label="i18n.ts._checkin.ranking">
		<button v-for="tab in tabs" :key="tab.type" type="button" class="_button" :class="$style.tab" :aria-pressed="selectedTab.type === tab.type" @click="selectedTab = tab"><span>{{ tab.label }}</span></button>
	</div>
	<ul v-if="items?.length" :class="$style.list" :aria-label="selectedTab.label">
		<li v-for="item in items" :key="item.user.id" :class="$style.row">
			<MkA :to="userPage(item.user)" :class="$style.user">
				<MkAvatar :user="item.user" :link="false" imageOnly :class="$style.avatar"/>
				<span :class="$style.identity">
					<MkUserName :user="item.user" :class="$style.name"/>
					<MkTime :time="item.checkedInAt" :datetime="item.checkedInAt" :class="$style.time"/>
				</span>
			</MkA>
			<span v-if="selectedTab.type === 'today'" :class="$style.value" :title="i18n.ts._checkin.totalPoints"><i class="ti ti-coins" role="img" :aria-label="i18n.ts._checkin.totalPoints"></i>{{ numberFormat.format(item.checkinPoints) }}</span>
			<span v-else-if="selectedTab.type === 'consecutive'" :class="$style.value">{{ i18n.tsx._checkin.streakDaysLabel({ n: numberFormat.format(item.days) }) }}</span>
			<span v-else :class="$style.value">{{ i18n.tsx._checkin.totalDaysLabel({ n: numberFormat.format(item.days) }) }}</span>
		</li>
	</ul>
	<p v-else class="_cardEmpty" :aria-busy="items === undefined">
		<template v-if="items === null">{{ i18n.ts._checkin.loadFailed }}</template>
		<template v-else-if="items !== undefined">{{ i18n.ts._checkin.noEntries }}</template>
	</p>
	<MkA to="/community-ranking?type=checkin" class="_homeSidebarFooter" :class="$style.footer">{{ i18n.ts._checkin.ranking }}</MkA>
</section>
</template>

<script lang="ts" setup>
import { computed, onMounted, onBeforeUnmount, ref, useTemplateRef, watch } from 'vue';
import { userPage } from '@@/js/user.js';
import { versatileLang } from '@@/js/intl-const.js';
import { i18n } from '@/i18n.js';
import { useCheckinStatus } from '@/composables/use-checkin-status.js';
import { misskeyApi } from '@/utility/misskey-api.js';
import { getHomeSidebarCache, refreshHomeSidebar } from '@/utility/home-sidebar.js';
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
const rankings = computed(() => getHomeSidebarCache().value.value?.rankings);
const items = computed(() => rankings.value?.[selectedTab.value.type]);
const numberFormat = new Intl.NumberFormat(versatileLang, { maximumFractionDigits: 2 });
const rewardLoading = ref(false);
let successDialog: { dispose: () => void } | undefined;
let rewardRequest: AbortController | undefined;

function refresh() {
	if (window.document.visibilityState !== 'hidden') void refreshHomeSidebar();
}

watch([checkedInToday, () => status.value?.today], refresh);
onMounted(() => {
	refresh();
	window.addEventListener('focus', refresh);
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
	window.removeEventListener('focus', refresh);
	rewardRequest?.abort();
	successDialog?.dispose();
});
</script>

<style lang="scss" module>
.root {
	--checkin-padding: 16px;
	--checkin-rowHeight: 44px;
	margin-bottom: var(--MI-margin);
}

.reward {
	display: flex;
	align-items: center;
	justify-content: center;
	gap: 5px;
	width: 100%;
	min-height: 54px;
	padding: 12px var(--checkin-padding);
	box-sizing: border-box;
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
	&:disabled { cursor: wait; opacity: .7; }
}

.tabs {
	position: relative;
	isolation: isolate;
	display: flex;
	align-items: center;
	min-height: 43px;
	margin-inline: var(--checkin-padding);
	padding: 0;
	box-sizing: border-box;
	overflow: clip;
	border-radius: var(--MI-cardRadius);
	background-color: var(--MI-checkinAccent);
	color: var(--MI-checkinForeground);

	&::before {
		content: '';
		position: absolute;
		inset: 0;
		z-index: -1;
		pointer-events: none;
		background: color-mix(in srgb, var(--MI-checkinForeground) 32%, transparent);
		mask: url('/client-assets/checkin-grain.svg') center / cover no-repeat;
	}
}

.tab {
	flex: 1;
	min-width: 0;
	padding: 8px 0;
	font-size: 1rem;
	line-height: 1.4;
	text-align: center;

	> span { display: inline-block; padding: 4px 6px; border-radius: 999px; }
	&[aria-pressed="true"] > span { background: color-mix(in srgb, var(--MI-checkinForeground) 40%, transparent); }
	&:focus-visible { outline: 2px solid currentColor; outline-offset: -3px; }
}

.list {
	margin: 0;
	padding: 8px var(--checkin-padding) 6px;
	list-style: none;
}

.row {
	display: flex;
	align-items: center;
	gap: 10px;
	min-height: var(--checkin-rowHeight);
}

.user {
	display: flex;
	flex: 1;
	align-items: center;
	gap: 8px;
	min-width: 0;
}

.avatar {
	flex: 0 0 auto;
	width: 30px;
	height: 30px;
	border-radius: var(--MI-cardRadius);
}

.identity {
	display: flex;
	flex-direction: column;
	gap: 0;
	min-width: 0;
}

.name {
	overflow: hidden;
	font-size: 1rem;
	line-height: 1.4;
	white-space: nowrap;
	text-overflow: ellipsis;
}

.time {
	font-size: .93rem;
	line-height: 1.4;
	color: var(--MI_THEME-fgTransparentWeak);
}

.value {
	display: inline-flex;
	flex-shrink: 0;
	align-items: center;
	gap: 4px;
	font-size: 1rem;
	font-variant-numeric: tabular-nums;
	white-space: nowrap;

	> i { font-size: 1em; }
}

.footer {
	font-size: .857rem;
}

</style>

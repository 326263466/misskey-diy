<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<PageWithHeader hideHeader>
<div class="_pageBody" :class="$style.root" :aria-busy="loading || posting">
	<div v-if="error" role="alert" class="_panel _card" :class="$style.errorBanner">
		<span :class="$style.errorMessage"><i class="ti ti-alert-circle" aria-hidden="true"></i><span>{{ error }}</span></span>
		<button v-if="!posting" type="button" class="_textButton" @click="retry">{{ i18n.ts.retry }}</button>
	</div>
	<MkLoading v-if="!status && loading" page fillHeight/>
	<template v-if="status">
		<section class="_panel _card" :class="[$style.hero, { [$style.heroDone]: status.checkedInToday }]" :aria-label="i18n.ts._checkin.dailyCheckin">
			<div :class="$style.heroLeft">
				<div :class="$style.heroMeta">
					<span :class="$style.greeting">{{ greeting }}</span>
					<time :datetime="status.today" :class="$style.todayDate">{{ todayFormatted }}</time>
					<span :class="[$style.statusPill, { [$style.statusPillDone]: status.checkedInToday }]">
						<i :class="['ti', status.checkedInToday ? 'ti-circle-check-filled' : 'ti-clock']" aria-hidden="true"></i>
						{{ status.checkedInToday ? i18n.ts._checkin.todayCompleted : i18n.ts._checkin.notCheckedIn }}
					</span>
				</div>
				<dl :class="$style.metrics">
					<div :class="[$style.metric, $style.metricPrimary]">
						<dt><i class="ti ti-flame" aria-hidden="true"></i>{{ i18n.ts._checkin.consecutiveDays }}</dt>
						<dd><strong>{{ numberFormat.format(status.consecutiveDays) }}</strong></dd>
					</div>
					<div :class="$style.metric">
						<dt><i class="ti ti-sparkles" aria-hidden="true"></i>{{ i18n.ts._checkin.totalDays }}</dt>
						<dd>{{ numberFormat.format(status.totalDays) }}</dd>
					</div>
					<div :class="$style.metric">
						<dt><i class="ti ti-coins" aria-hidden="true"></i>{{ i18n.ts._checkin.points }}</dt>
						<dd data-testid="checkin-points">{{ status.points }}</dd>
					</div>
					<div :class="$style.metric">
						<dt><i class="ti ti-ticket" aria-hidden="true"></i>{{ i18n.ts._checkin.makeupCards }}</dt>
						<dd><span data-testid="checkin-makeup-cards">{{ status.makeupCards }}</span><span :class="$style.statLimit"> / {{ status.makeupCardLimit }}</span></dd>
					</div>
				</dl>
			</div>
			<div :class="$style.heroRight">
				<button ref="checkinButton" type="button" class="_button" :class="[$style.checkinButton, { [$style.checkedInButton]: status.checkedInToday }]" :disabled="loading || posting || statusStale" data-testid="checkin-submit" @click="checkIn">
					<MkLoading v-if="pendingOperation === 'checkin'" em/>
					<i v-else :class="['ti', status.checkedInToday ? 'ti-circle-check' : 'ti-calendar-check']" aria-hidden="true"></i>
					<span>{{ pendingOperation === 'checkin' ? i18n.ts._checkin.checkingIn : status.checkedInToday ? i18n.ts._checkin.checkedIn : i18n.ts._checkin.checkIn }}</span>
				</button>
				<p :class="$style.rewardCaption">
					<i class="ti ti-coins" aria-hidden="true"></i>
					<span>{{ status.checkedInToday && status.todayPoints != null ? i18n.tsx._checkin.rewardReceivedToday({ n: numberFormat.format(status.todayPoints) }) : i18n.ts._checkin.dailyReward }}</span>
				</p>
			</div>
		</section>

		<div :class="$style.workspace">
			<section class="_panel _card" :class="$style.calendarColumn" :aria-label="i18n.ts._checkin.calendar">
				<header :class="$style.calendarHeader">
					<div :class="$style.monthTitle">
						<h2 data-testid="checkin-month">{{ monthLabel }}</h2>
						<button v-if="status.month !== status.today.slice(0, 7)" type="button" class="_button" :class="$style.thisMonth" :disabled="loading || posting || statusStale" @click="load()">
							{{ i18n.ts._checkin.currentMonth }}
						</button>
					</div>
					<div :class="$style.calendarActions">
						<button ref="rulesButton" type="button" class="_button" :class="$style.rulesTrigger" :aria-label="i18n.ts._checkin.rules" @click="showRules">
							<i class="ti ti-help-circle" aria-hidden="true"></i>
							<span>{{ i18n.ts._checkin.rules }}</span>
						</button>
						<div :class="$style.monthStepper">
							<button type="button" class="_button" :class="$style.monthButton" :aria-label="i18n.ts._checkin.previousMonth" :disabled="loading || posting || status.month <= '1900-01'" @click="load(shiftCheckinMonth(status.month, -1))"><i class="ti ti-chevron-left" aria-hidden="true"></i></button>
							<button type="button" class="_button" :class="$style.monthButton" :aria-label="i18n.ts._checkin.nextMonth" :disabled="loading || posting || status.month >= '2199-12'" @click="load(shiftCheckinMonth(status.month, 1))"><i class="ti ti-chevron-right" aria-hidden="true"></i></button>
						</div>
					</div>
				</header>
				<div :class="$style.calendarLegend" :aria-label="i18n.ts._checkin.calendarStates">
					<span><i :class="$style.legendSigned" aria-hidden="true"></i>{{ i18n.ts._checkin.signed }}</span>
					<span><i :class="$style.legendMadeUp" aria-hidden="true"></i>{{ i18n.ts._checkin.madeUp }}</span>
					<span><i :class="$style.legendReward" aria-hidden="true"></i>{{ i18n.ts._checkin.calendarRewardLabel }}</span>
					<span><i :class="$style.legendUnsigned" aria-hidden="true"></i>{{ i18n.ts._checkin.notCheckedIn }}</span>
				</div>
				<div :class="$style.weekdays" aria-hidden="true">
					<div v-for="weekday in weekdays" :key="weekday" :class="$style.weekday">{{ weekday }}</div>
				</div>
				<div :class="$style.calendar" data-testid="checkin-calendar">
					<template v-for="(date, index) in dates" :key="date ?? `empty-${index}`">
						<div v-if="date" role="group" :class="[$style.day, $style[calendarState(date)], { [$style.today]: date === status.today }]" :aria-label="dayLabel(date)" :aria-current="date === status.today ? 'date' : undefined" :data-checkin-date="date" :data-day-state="calendarState(date)">
							<div :class="$style.dayTop">
								<time :datetime="date" :class="$style.dayNumber">{{ Number(date.slice(-2)) }}</time>
								<span v-if="date === status.today" :class="$style.todayTag">{{ i18n.ts._checkin.todayLabel }}</span>
								<i v-else-if="rewardDates.has(date)" class="ti ti-ticket" :class="$style.dayCornerReward" aria-hidden="true"></i>
								<i v-else-if="predictedRewardDates.has(date)" class="ti ti-gift" :class="$style.dayCornerReward" aria-hidden="true"></i>
							</div>
							<button v-if="canMakeup(date)" type="button" class="_button" :class="$style.dayAction" :aria-label="i18n.tsx._checkin.makeupDate({ date })" :disabled="loading || posting || statusStale" :data-makeup-date="date" @click.stop="makeUp(date)">{{ i18n.ts._checkin.makeup }}</button>
							<span v-else-if="rewardDates.has(date)" :aria-label="i18n.ts._checkin.calendarRewardReceived" :class="$style.cardReward" data-card-reward="received">{{ i18n.ts._checkin.calendarRewardClaimed }}</span>
							<span v-else-if="predictedRewardDates.has(date)" :aria-label="i18n.ts._checkin.calendarRewardExpected" :class="[$style.cardReward, $style.predictedReward]" data-card-reward="expected">{{ i18n.ts._checkin.calendarRewardLabel }}</span>
							<span v-else-if="date === status.today && !status.checkedInToday" :class="$style.dayHint">{{ i18n.ts._checkin.notCheckedIn }}</span>
							<span v-else-if="checkedDates.has(date) && !makeupDates.has(date)" :class="$style.dayReward" :aria-label="i18n.tsx._checkin.pointsEarned({ n: 1 })"><i class="ti ti-coins" aria-hidden="true"></i>+1</span>
							<span v-else-if="makeupDates.has(date)" :class="$style.dayStatus">{{ i18n.ts._checkin.madeUp }}</span>
						</div>
						<div v-else :class="$style.emptyDay" aria-hidden="true"></div>
					</template>
				</div>
			</section>

			<div :class="$style.sideColumn">
				<section class="_panel _card" :class="$style.rewardCard" :aria-label="i18n.ts._checkin.rewardPreview">
					<header :class="$style.sideHeader">
						<div :class="$style.sideTitleGroup">
							<i class="ti ti-gift" :class="$style.giftIcon" aria-hidden="true"></i>
							<h2>{{ i18n.ts._checkin.rewardPreview }}</h2>
						</div>
						<button ref="rewardButton" type="button" class="_button" :class="$style.sideAction" :aria-label="i18n.ts._checkin.rewardPreview" :disabled="loading || posting || statusStale" @click="showRewardPreview">
							<span>{{ i18n.ts.details }}</span><i class="ti ti-chevron-right" aria-hidden="true"></i>
						</button>
					</header>
					<div :class="$style.rewardMeter">
						<div :class="$style.rewardMeterTop">
							<span>{{ i18n.tsx._checkin.progress({ current: rewardProgressCurrent, target: status.makeupCardTarget }) }}</span>
							<strong>{{ i18n.tsx._checkin.days({ n: status.makeupCardTarget }) }}</strong>
						</div>
						<progress :class="$style.rewardProgress" :max="status.makeupCardTarget" :value="rewardProgressCurrent" :aria-label="i18n.ts._checkin.rewardPreview"></progress>
					</div>
					<p v-if="status.makeupCards >= status.makeupCardLimit" :class="$style.sideNotice">
						<i class="ti ti-info-circle" aria-hidden="true"></i>
						<span>{{ i18n.ts._checkin.rewardHoldingHint }}</span>
					</p>
					<p v-else-if="nextRewardDateLabel" :class="$style.sideDescription">{{ i18n.tsx._checkin.rewardPreviewDescription({ date: nextRewardDateLabel }) }}</p>
					<nav :class="$style.entryLinks" :aria-label="i18n.ts._checkin.dailyCheckin">
						<MkA to="/community-ranking?type=checkin" :class="$style.entryLink">
							<i class="ti ti-trophy" aria-hidden="true"></i>
							<span>{{ i18n.ts._checkin.ranking }}</span>
						</MkA>
						<MkA to="/my/benefits" :class="$style.entryLink">
							<i class="ti ti-ticket" aria-hidden="true"></i>
							<span>{{ i18n.ts._checkin._history.title }}</span>
						</MkA>
					</nav>
				</section>

				<section class="_panel _card" :class="$style.achievements" :aria-label="i18n.ts._checkin.checkinAchievements">
					<header :class="$style.header">
						<div :class="$style.headerHeading">
							<h2>{{ i18n.ts._checkin.checkinAchievements }}</h2>
							<span :class="$style.achievementCount"><b>{{ earned.size }}</b> / {{ milestones.length }}</span>
						</div>
						<MkA to="/my/achievements" class="_link" :class="$style.allAchievementsLink">{{ i18n.ts._checkin.allAchievements }} <i class="ti ti-chevron-right" aria-hidden="true"></i></MkA>
					</header>
					<div :class="$style.milestones">
						<article v-for="milestone in milestones" :key="milestone.name" :class="[$style.milestone, { [$style.streakMilestone]: milestone.metric === 'consecutiveDays', [$style.unlocked]: earned.has(milestone.name) }]">
							<MkAchievementBadge :name="milestone.name" :class="$style.medal"/>
							<div :class="$style.milestoneBody">
								<h3>{{ i18n.ts._achievements._types[`_${milestone.name}`].title }}</h3>
								<span v-if="earned.has(milestone.name)" :class="$style.unlockedMeta">{{ unlockedDateLabel(milestone.name) }}</span>
								<div v-else :class="$style.milestoneProgress">
									<progress :max="milestone.target" :value="Math.min(status[milestone.metric], milestone.target)" :aria-label="i18n.ts._achievements._types[`_${milestone.name}`].title"></progress>
									<span :class="$style.progress">{{ Math.min(status[milestone.metric], milestone.target) }}/{{ milestone.target }}</span>
								</div>
							</div>
						</article>
					</div>
				</section>
			</div>
		</div>
	</template>
</div>
</PageWithHeader>
</template>

<script lang="ts" setup>
import { computed, inject, onActivated, onDeactivated, onMounted, onUnmounted, ref, useTemplateRef, watch } from 'vue';
import type { entities } from 'misskey-js';
import { versatileLang } from '@@/js/intl-const.js';
import MkAchievementBadge from '@/components/MkAchievementBadge.vue';
import MkCheckinRewardDialog from '@/components/MkCheckinRewardDialog.vue';
import MkCheckinSuccessDialog from '@/components/MkCheckinSuccessDialog.vue';
import CheckinRulesDialog from '@/pages/checkin.rules-dialog.vue';
import { publishCheckinStatus, useCheckinStatus } from '@/composables/use-checkin-status.js';
import { misskeyApi } from '@/utility/misskey-api.js';
import { checkinCalendar, checkinDateInZone, checkinRewardForecast, shiftCheckinMonth } from '@/utility/checkin.js';
import { i18n } from '@/i18n.js';
import { ensureSignin } from '@/i.js';
import { definePage } from '@/page.js';
import { DI } from '@/di.js';
import * as os from '@/os.js';

const $i = ensureSignin();
const checkinButton = useTemplateRef<HTMLButtonElement>('checkinButton');
const rewardButton = useTemplateRef<HTMLButtonElement>('rewardButton');
const rulesButton = useTemplateRef<HTMLButtonElement>('rulesButton');
let successDialog: { dispose: () => void } | undefined;
let rulesDialog: { dispose: () => void } | undefined;
let lastReward: { date: string; points: number; cards: number } | undefined;
const status = ref<entities.ICheckinStatusResponse | null>(null);
const statusStale = ref(true);
const loading = ref(false);
const posting = ref(false);
const pendingOperation = ref<'checkin' | 'makeup' | null>(null);
const error = ref('');
const { status: sharedStatus } = useCheckinStatus({ refresh: false });
let publishing = false;
let refreshAfterLoad = false;
let pendingBroadcast = false;
let observedLocalDate = '';
let lastRequestedMonth: string | undefined;
let request = 0;
let active = true;
let timer: number | undefined;
const pageActive = inject(DI.pageActive, ref(true));
const milestones = [
	{ name: 'checkin1', target: 1, metric: 'totalDays' },
	{ name: 'checkinStreak7', target: 7, metric: 'consecutiveDays' },
	{ name: 'checkinStreak30', target: 30, metric: 'consecutiveDays' },
	{ name: 'checkinTotal30', target: 30, metric: 'totalDays' },
	{ name: 'checkinTotal100', target: 100, metric: 'totalDays' },
	{ name: 'checkinTotal365', target: 365, metric: 'totalDays' },
] as const;
const numberFormat = new Intl.NumberFormat(versatileLang, { maximumFractionDigits: 2 });
const earnedByName = computed(() => new Map(status.value?.achievements.map(achievement => [achievement.name, achievement.unlockedAt])));
const earned = computed(() => new Set(earnedByName.value.keys()));
const checkedDates = computed(() => new Set(status.value?.checkedInDates));
const makeupDates = computed(() => new Set(status.value?.makeupDates));
const rewardDates = computed(() => new Set(status.value?.rewardDates));
const predictedRewardDates = computed(() => status.value && !statusStale.value ? checkinRewardForecast(status.value) : new Set<string>());
const dates = computed(() => status.value ? checkinCalendar(status.value.month) : []);
const monthLabel = computed(() => status.value ? new Intl.DateTimeFormat(versatileLang, { year: 'numeric', month: 'long', timeZone: 'UTC' }).format(new Date(`${status.value.month}-01T00:00:00Z`)) : '');
const todayFormatted = computed(() => status.value ? new Intl.DateTimeFormat(versatileLang, { year: 'numeric', month: 'long', day: 'numeric', weekday: 'short', timeZone: 'UTC' }).format(new Date(`${status.value.today}T00:00:00Z`)) : '');
const weekdays = computed(() => Array.from({ length: 7 }, (_, day) => new Intl.DateTimeFormat(versatileLang, { weekday: 'short', timeZone: 'UTC' }).format(new Date(Date.UTC(2026, 8, 27 + day)))));
const greeting = computed(() => {
	if (!status.value) return '';
	try {
		const parts = new Intl.DateTimeFormat('en-GB', { hour: 'numeric', hour12: false, timeZone: status.value.timeZone }).formatToParts(new Date());
		const hour = Number(parts.find(part => part.type === 'hour')?.value ?? new Date().getHours()) % 24;
		return hour < 12 ? i18n.ts._checkin.morningGreeting : hour < 18 ? i18n.ts._checkin.afternoonGreeting : i18n.ts._checkin.eveningGreeting;
	} catch {
		const hour = new Date().getHours();
		return hour < 12 ? i18n.ts._checkin.morningGreeting : hour < 18 ? i18n.ts._checkin.afternoonGreeting : i18n.ts._checkin.eveningGreeting;
	}
});
const rewardProgressCurrent = computed(() => status.value ? Math.min(status.value.makeupCardProgress, status.value.makeupCardTarget) : 0);
const nextRewardDate = computed(() => {
	if (!status.value) return undefined;
	const currentMonth = status.value.today.slice(0, 7);
	const forecast = checkinRewardForecast({ ...status.value, month: currentMonth });
	return [...forecast][0] ?? [...checkinRewardForecast({ ...status.value, month: shiftCheckinMonth(currentMonth, 1) })][0];
});
const nextRewardDateLabel = computed(() => nextRewardDate.value ? new Intl.DateTimeFormat(versatileLang, { month: 'long', day: 'numeric', timeZone: 'UTC' }).format(new Date(`${nextRewardDate.value}T00:00:00Z`)) : '');

function unlockedDateLabel(name: (typeof milestones)[number]['name']): string {
	const unlockedAt = earnedByName.value.get(name);
	if (!unlockedAt || !status.value) return i18n.ts._checkin.earned;
	try {
		const formatted = new Intl.DateTimeFormat(versatileLang, { year: 'numeric', month: 'numeric', day: 'numeric', timeZone: status.value.timeZone }).format(new Date(unlockedAt));
		return i18n.tsx._checkin.unlockedOn({ date: formatted });
	} catch {
		const formatted = new Intl.DateTimeFormat(versatileLang, { year: 'numeric', month: 'numeric', day: 'numeric' }).format(new Date(unlockedAt));
		return i18n.tsx._checkin.unlockedOn({ date: formatted });
	}
}

function dayState(date: string): string {
	return makeupDates.value.has(date) ? i18n.ts._checkin.madeUp : checkedDates.value.has(date) ? i18n.ts._checkin.signed : date < status.value!.registeredDate ? i18n.ts._checkin.beforeRegistration : date > status.value!.today ? i18n.ts._checkin.future : date < status.value!.makeupEarliestDate ? i18n.ts._checkin.makeupExpired : i18n.ts._checkin.notCheckedIn;
}

function dayLabel(date: string): string {
	const label = i18n.tsx._checkin.dateState({ date, state: dayState(date) });
	const reward = rewardDates.value.has(date) ? i18n.ts._checkin.calendarRewardReceived : predictedRewardDates.value.has(date) ? i18n.ts._checkin.calendarRewardExpected : checkedDates.value.has(date) && !makeupDates.value.has(date) ? i18n.tsx._checkin.pointsEarned({ n: 1 }) : '';
	return [label, reward].filter(Boolean).join('，');
}

function calendarState(date: string): string {
	if (makeupDates.value.has(date)) return 'madeUp';
	if (checkedDates.value.has(date)) return 'completed';
	if (date < status.value!.registeredDate) return 'unavailable';
	if (date > status.value!.today) return 'future';
	if (date === status.value!.today) return 'pending';
	return canMakeup(date) ? 'missed' : 'expired';
}

function canMakeup(date: string): boolean {
	return !!status.value && date >= status.value.registeredDate && date >= status.value.makeupEarliestDate && date < status.value.today && !checkedDates.value.has(date);
}

function applyStatus(result: entities.ICheckinStatusResponse, broadcast = false) {
	status.value = result;
	statusStale.value = false;
	observedLocalDate = checkinDateInZone(new Date(), result.timeZone);
	lastRequestedMonth = result.month === result.today.slice(0, 7) ? undefined : result.month;
	publishing = true;
	try {
		publishCheckinStatus($i.id, result, { broadcast });
	} finally {
		publishing = false;
	}
}

function applyMutationStatus(result: entities.ICheckinStatusResponse, requestedAt: Date) {
	if (checkinDateInZone(requestedAt, result.timeZone) !== checkinDateInZone(new Date(), result.timeZone)) {
		refreshAfterLoad = true;
		pendingBroadcast = true;
	} else {
		const previous = status.value;
		if (previous && previous.month !== result.month) {
			// 先更新统计并打开奖励，当前月份的日历随后刷新，避免操作时自动换月。
			applyStatus({ ...result, month: previous.month, checkedInDates: previous.checkedInDates, makeupDates: previous.makeupDates, rewardDates: previous.rewardDates }, true);
			refreshAfterLoad = true;
		} else applyStatus(result, true);
	}
}

async function load(month?: string) {
	if (posting.value) return;
	const sequence = ++request;
	const requestedAt = new Date();
	lastRequestedMonth = month;
	loading.value = true;
	statusStale.value = true;
	error.value = '';
	try {
		const result = await misskeyApi('i/checkin-status', month ? { month } : {});
		if (sequence === request) {
			if (checkinDateInZone(requestedAt, result.timeZone) !== checkinDateInZone(new Date(), result.timeZone)) refreshAfterLoad = true;
			if (!refreshAfterLoad) {
				const broadcast = pendingBroadcast;
				pendingBroadcast = false;
				applyStatus(result, broadcast);
			}
		}
	} catch {
		if (sequence === request) error.value = i18n.ts._checkin.loadFailed;
	} finally {
		if (sequence === request) {
			loading.value = false;
			refreshIfNeeded();
		}
	}
}

function showSuccess(result: entities.ICheckinStatusResponse) {
	if (successDialog || !active || !pageActive.value) return;
	const reward = lastReward?.date === result.today ? lastReward : undefined;
	successDialog = os.popup(MkCheckinSuccessDialog, {
		points: reward?.points ?? result.todayPoints ?? null,
		consecutiveDays: result.consecutiveDays,
		earnedMakeupCards: reward?.cards ?? (result.rewardDates.includes(result.today) ? 1 : 0),
		returnFocusTo: checkinButton.value ?? undefined,
	}, {
		closed: () => { successDialog?.dispose(); successDialog = undefined; },
	});
}

function showRewardPreview() {
	if (successDialog || !active || !pageActive.value || !status.value || posting.value || loading.value || statusStale.value) return;
	successDialog = os.popup(MkCheckinRewardDialog, { kind: 'preview', date: nextRewardDate.value, cards: 1, returnFocusTo: rewardButton.value ?? undefined }, {
		closed: () => { successDialog?.dispose(); successDialog = undefined; },
	});
}

async function checkIn() {
	if (posting.value || loading.value || statusStale.value || !status.value) return;
	if (status.value.checkedInToday) {
		posting.value = true;
		const requestedAt = new Date();
		try {
			// 查看旧月时，今天的赠卡记录需要从当月获取。
			const result = status.value.month === status.value.today.slice(0, 7) ? status.value : await misskeyApi('i/checkin-status', {});
			if (result.checkedInToday) showSuccess(result);
			else applyMutationStatus(result, requestedAt);
		} catch {
			os.toast(i18n.ts._checkin.loadFailed, 'info');
		} finally {
			posting.value = false;
			refreshIfNeeded();
		}
		return;
	}
	posting.value = true;
	pendingOperation.value = 'checkin';
	error.value = '';
	const sequence = ++request;
	const requestedAt = new Date();
	try {
		const result = await misskeyApi('i/checkin', {});
		if (sequence !== request) return;
		applyMutationStatus(result, requestedAt);
		if (result.newlyCheckedIn) lastReward = { date: result.today, points: result.earnedPoints, cards: result.earnedMakeupCards };
		showSuccess(result);
	} catch {
		if (sequence === request) error.value = i18n.ts._checkin.checkinFailed;
	} finally {
		posting.value = false;
		pendingOperation.value = null;
		refreshIfNeeded();
	}
}

async function makeUp(date: string) {
	if (posting.value || !active || !pageActive.value || !status.value) return;
	if (loading.value || statusStale.value) {
		os.toast(i18n.ts._checkin.statusUpdating, 'info');
		return;
	}
	if (!canMakeup(date)) {
		os.toast(i18n.ts._checkin.invalidMakeupDate, 'info');
		return;
	}
	if (status.value.makeupCards < 1) {
		os.toast(i18n.ts._checkin.noMakeupCards, 'info');
		return;
	}
	posting.value = true;
	pendingOperation.value = 'makeup';
	const sequence = ++request;
	try {
		error.value = '';
		const requestedAt = new Date();
		const result = await misskeyApi('i/checkin-makeup', { date });
		if (sequence !== request) return;
		applyMutationStatus(result, requestedAt);
		if (result.newlyCheckedIn && active && pageActive.value) {
			successDialog = os.popup(MkCheckinRewardDialog, {
				kind: 'makeup', date, cards: result.earnedMakeupCards, consecutiveDays: result.consecutiveDays, returnFocusTo: checkinButton.value ?? undefined,
			}, {
				closed: () => { successDialog?.dispose(); successDialog = undefined; },
			});
		} else if (!result.newlyCheckedIn && active && pageActive.value) os.toast(i18n.ts._checkin.alreadyMadeUp, 'info');
	} catch (cause) {
		if (sequence !== request) return;
		const code = (cause as { code?: string } | null)?.code;
		if (code === 'NO_MAKEUP_CARDS') os.toast(i18n.ts._checkin.noMakeupCards, 'info');
		else error.value = code === 'INVALID_CHECKIN_DATE' ? i18n.ts._checkin.invalidMakeupDate : i18n.ts._checkin.makeupFailed;
	} finally {
		posting.value = false;
		pendingOperation.value = null;
		refreshIfNeeded();
	}
}

function retry() {
	void load(lastRequestedMonth);
}

function showRules() {
	if (rulesDialog || !status.value) return;
	rulesDialog = os.popup(CheckinRulesDialog, { timeZone: status.value.timeZone, target: status.value.makeupCardTarget, limit: status.value.makeupCardLimit, returnFocusTo: rulesButton.value ?? undefined }, {
		closed: () => { rulesDialog?.dispose(); rulesDialog = undefined; },
	});
}

watch(sharedStatus, incoming => {
	if (publishing || !incoming) return;
	// 广播只用于刷新，不能替代完整的日历数据。
	statusStale.value = true;
	if (loading.value || posting.value) refreshAfterLoad = true;
	else refresh();
}, { flush: 'sync' });

function refresh() {
	if (active && pageActive.value && window.document.visibilityState !== 'hidden' && !posting.value && !loading.value) {
		void load(lastRequestedMonth);
	}
}

function refreshIfNeeded() {
	if (!refreshAfterLoad) return;
	refreshAfterLoad = false;
	refresh();
}

watch(pageActive, value => { if (value) refresh(); });

onMounted(() => {
	void load();
	window.addEventListener('focus', refresh);
	window.addEventListener('online', refresh);
	window.document.addEventListener('visibilitychange', refresh);
	timer = window.setInterval(() => {
		if (status.value && checkinDateInZone(new Date(), status.value.timeZone) !== observedLocalDate) refresh();
	}, 30_000);
});
onActivated(() => { active = true; refresh(); });
onDeactivated(() => { active = false; });
onUnmounted(() => {
	request++;
	active = false;
	successDialog?.dispose();
	successDialog = undefined;
	rulesDialog?.dispose();
	window.clearInterval(timer);
	window.removeEventListener('focus', refresh);
	window.removeEventListener('online', refresh);
	window.document.removeEventListener('visibilitychange', refresh);
});

definePage(() => ({ title: i18n.ts._checkin.dailyCheckin, icon: 'ti ti-calendar-check' }));
</script>

<style lang="scss" module>
.root {
	--checkin-accent: var(--MI_THEME-accent);
	--checkin-muted: color-mix(in srgb, var(--MI_THEME-fg) 68%, var(--MI_THEME-panel));
	--checkin-streak: var(--MI_THEME-warn);
	--checkin-total: var(--MI_THEME-success, var(--MI_THEME-renote));
	--checkin-gold: var(--MI-rankingGold);
	display: flex;
	flex-direction: column;
	gap: var(--MI-cardGap);
	max-width: var(--MI-pageWidth);
	margin-inline: auto;
}

.errorBanner {
	display: flex;
	align-items: center;
	justify-content: space-between;
	flex-wrap: wrap;
	gap: 8px 16px;
	padding: 12px var(--MI-cardPadding);
	border: 1px solid color-mix(in srgb, var(--MI_THEME-error) 35%, transparent);
	background: color-mix(in srgb, var(--MI_THEME-error) 8%, var(--MI_THEME-panel));
	color: var(--MI_THEME-error);
	font-size: 14px;
}

.errorMessage {
	display: inline-flex;
	align-items: center;
	gap: 8px;
	min-width: 0;
}

.hero {
	display: grid;
	grid-template-columns: minmax(0, 1fr) auto;
	align-items: center;
	gap: 20px 28px;
	padding: 20px 24px;
	background: var(--MI_THEME-panel);
}

.heroDone {
	background: var(--MI_THEME-panel);
}

.heroLeft {
	display: flex;
	flex-direction: column;
	gap: 14px;
	min-width: 0;
}

.heroMeta {
	display: flex;
	align-items: center;
	flex-wrap: wrap;
	gap: 8px 12px;
}

.greeting {
	color: var(--MI_THEME-fg);
	font-size: 18px;
	font-weight: 750;
	line-height: 1.3;
}

.todayDate {
	color: var(--checkin-muted);
	font-size: 13px;
	line-height: 1.4;
}

.statusPill {
	display: inline-flex;
	align-items: center;
	gap: 4px;
	padding: 2px 9px;
	border-radius: 999px;
	background: color-mix(in srgb, var(--checkin-streak) 13%, var(--MI_THEME-panel));
	color: color-mix(in srgb, var(--checkin-streak) 82%, var(--MI_THEME-fg));
	font-size: 12px;
	font-weight: 600;
	line-height: 1.4;
}

.statusPillDone {
	background: color-mix(in srgb, var(--checkin-total) 14%, var(--MI_THEME-panel));
	color: color-mix(in srgb, var(--checkin-total) 78%, var(--MI_THEME-fg));
}

.metrics {
	display: flex;
	align-items: flex-end;
	flex-wrap: wrap;
	gap: 12px 0;
	margin: 0;
}

.metric {
	--metric-color: var(--checkin-accent);

	display: flex;
	flex-direction: column;
	gap: 3px;
	min-width: 96px;
	padding-inline: 18px;
	border-inline-start: var(--MI-divider);
}

.metric:first-child {
	--metric-color: var(--checkin-streak);
	padding-inline-start: 0;
	border-inline-start: 0;
}

.metric:nth-child(2) {
	--metric-color: var(--checkin-total);
}

.metric:nth-child(3) {
	--metric-color: var(--checkin-gold);
}

.metric dt {
	display: inline-flex;
	align-items: center;
	gap: 5px;
	color: var(--checkin-muted);
	font-size: 12px;
	line-height: 1.4;
	white-space: nowrap;
}

.metric dt > i {
	color: var(--metric-color);
	font-size: 14px;
}

.metric dd {
	margin: 0;
	color: var(--MI_THEME-fg);
	font-size: 22px;
	font-variant-numeric: tabular-nums;
	font-weight: 750;
	line-height: 1.15;
}

.metricPrimary dd strong {
	color: color-mix(in srgb, var(--checkin-streak) 72%, var(--MI_THEME-fg));
	font-size: 28px;
	font-weight: 800;
	letter-spacing: -.5px;
}

.heroRight {
	display: flex;
	flex-direction: column;
	align-items: center;
	gap: 8px;
	flex-shrink: 0;
}

.workspace {
	display: grid;
	grid-template-columns: minmax(0, 1.42fr) minmax(300px, 1fr);
	align-items: stretch;
	gap: var(--MI-cardGap);
}

.calendarColumn {
	display: flex;
	flex-direction: column;
	min-width: 0;
	padding: 18px 20px 20px;
}

.sideColumn {
	display: flex;
	flex-direction: column;
	gap: var(--MI-cardGap);
	min-width: 0;
}

.checkinButton {
	display: inline-flex;
	align-items: center;
	justify-content: center;
	gap: 8px;
	min-width: 168px;
	min-height: 46px;
	padding: 0 24px;
	box-sizing: border-box;
	border-radius: 999px;
	background: var(--checkin-accent);
	color: var(--MI_THEME-fgOnAccent);
	font-size: 15px;
	font-weight: 650;
	white-space: nowrap;
	transition: filter 140ms ease;
}

.checkinButton:hover:not(:disabled) {
	filter: brightness(1.05);
}

.checkedInButton {
	background: color-mix(in srgb, var(--checkin-total) 14%, var(--MI_THEME-panel));
	color: color-mix(in srgb, var(--checkin-total) 78%, var(--MI_THEME-fg));
}

.rewardCaption {
	display: inline-flex;
	align-items: center;
	justify-content: center;
	gap: 5px;
	margin: 0;
	color: var(--checkin-muted);
	font-size: 12px;
	line-height: 1.4;
}

.rewardCaption > i {
	color: var(--checkin-gold);
}

.statLimit {
	color: var(--checkin-muted);
	font-size: 13px;
	font-weight: 500;
}

.rewardCard {
	display: flex;
	flex-direction: column;
	gap: 11px;
	min-width: 0;
	padding: 18px 20px;
	background: var(--MI_THEME-panel);
}

.calendarHeader,
.calendarLegend,
.sideHeader,
.rewardMeterTop,
.header,
.milestoneProgress {
	display: flex;
	align-items: center;
	justify-content: space-between;
}

.calendarHeader {
	gap: 12px;
}

.calendarActions {
	display: flex;
	align-items: center;
	gap: 8px;
	flex-shrink: 0;
}

.rulesTrigger {
	display: inline-flex;
	align-items: center;
	gap: 4px;
	min-height: 30px;
	padding: 0 10px;
	border-radius: 8px;
	color: var(--checkin-muted);
	font-size: 12.5px;
	transition: background-color 140ms ease, color 140ms ease;
}

.rulesTrigger:hover {
	background: color-mix(in srgb, var(--MI_THEME-fg) 5%, var(--MI_THEME-panel));
	color: var(--MI_THEME-fg);
}

.monthTitle {
	display: flex;
	align-items: center;
	flex-wrap: wrap;
	gap: 8px 10px;
	min-width: 0;
}

.monthTitle h2 {
	margin: 0;
	color: var(--MI_THEME-fg);
	font-size: 19px;
	font-weight: 700;
	letter-spacing: -.3px;
	line-height: 1.35;
}

.thisMonth {
	display: inline-flex;
	align-items: center;
	min-height: 24px;
	padding: 2px 9px;
	border-radius: 6px;
	background: color-mix(in srgb, var(--checkin-accent) 10%, var(--MI_THEME-panel));
	color: var(--checkin-accent);
	font-size: 12px;
	font-weight: 600;
}

.monthStepper {
	display: inline-flex;
	align-items: center;
	flex-shrink: 0;
	border: var(--MI-divider);
	border-radius: 8px;
	overflow: clip;
}

.monthButton {
	display: grid;
	place-items: center;
	width: 32px;
	height: 30px;
	color: var(--checkin-muted);
	transition: background-color 140ms ease, color 140ms ease;
}

.monthButton + .monthButton {
	border-inline-start: var(--MI-divider);
}

.monthButton:hover:not(:disabled) {
	background: color-mix(in srgb, var(--MI_THEME-panelHighlight) 80%, var(--MI_THEME-panel));
	color: var(--MI_THEME-fg);
}

.calendarLegend {
	justify-content: flex-start;
	flex-wrap: wrap;
	gap: 8px 18px;
	margin: 10px 0 14px;
	color: var(--checkin-muted);
	font-size: 12px;
}

.calendarLegend span {
	display: inline-flex;
	align-items: center;
	gap: 6px;
}

.legendSigned,
.legendMadeUp,
.legendReward,
.legendUnsigned {
	width: 8px;
	height: 8px;
	box-sizing: border-box;
	border-radius: 50%;
}

.legendSigned {
	background: var(--checkin-total);
}

.legendMadeUp {
	background: var(--checkin-streak);
}

.legendReward {
	background: var(--checkin-gold);
}

.legendUnsigned {
	border: 1.5px solid currentColor;
}

.weekdays,
.calendar {
	display: grid;
	grid-template-columns: repeat(7, minmax(0, 1fr));
}

.weekdays {
	padding-bottom: 10px;
	border-bottom: var(--MI-divider);
}

.weekday {
	color: var(--checkin-muted);
	font-size: 12px;
	font-weight: 500;
	text-align: center;
}

.calendar {
	flex: 1;
	grid-auto-rows: minmax(64px, 1fr);
	gap: 6px;
	padding-top: 12px;
}

.emptyDay {
	min-height: 64px;
}

.day {
	position: relative;
	display: flex;
	flex-direction: column;
	align-items: flex-start;
	justify-content: space-between;
	width: 100%;
	min-height: 64px;
	min-width: 0;
	padding: 7px 8px;
	box-sizing: border-box;
	border: 1px solid color-mix(in srgb, var(--MI_THEME-fg) 11%, transparent);
	border-radius: 10px;
	background: color-mix(in srgb, var(--MI_THEME-fg) 3.5%, var(--MI_THEME-panel));
	color: var(--MI_THEME-fg);
	text-align: left;
	transition: border-color 140ms ease, background-color 140ms ease;
}

.dayTop {
	display: flex;
	align-items: center;
	justify-content: space-between;
	gap: 4px;
	width: 100%;
	min-width: 0;
}

.dayNumber {
	font-size: 15px;
	font-variant-numeric: tabular-nums;
	font-weight: 650;
	line-height: 1.25;
}

.todayTag {
	flex-shrink: 0;
	padding: 1px 5px;
	border-radius: 4px;
	background: color-mix(in srgb, var(--checkin-accent) 15%, var(--MI_THEME-panel));
	color: var(--checkin-accent);
	font-size: 10px;
	font-weight: 650;
	line-height: 1.3;
}

.dayCornerReward {
	flex-shrink: 0;
	color: color-mix(in srgb, var(--checkin-gold) 82%, var(--MI_THEME-fg));
	font-size: 13px;
}

.dayAction {
	align-self: stretch;
	display: inline-flex;
	align-items: center;
	justify-content: center;
	min-height: 22px;
	padding: 1px 6px;
	border-radius: 6px;
	background: color-mix(in srgb, var(--checkin-accent) 13%, var(--MI_THEME-panel));
	color: var(--checkin-accent);
	font-size: 11px;
	font-weight: 600;
	line-height: 1.3;
	transition: background-color 140ms ease, color 140ms ease;
}

.dayAction:hover:not(:disabled) {
	background: var(--checkin-accent);
	color: var(--MI_THEME-fgOnAccent);
}

.day.completed {
	border-color: color-mix(in srgb, var(--checkin-total) 38%, transparent);
	background: color-mix(in srgb, var(--checkin-total) 11%, var(--MI_THEME-panel));
	color: color-mix(in srgb, var(--checkin-total) 78%, var(--MI_THEME-fg));
}

.day.madeUp {
	border-color: color-mix(in srgb, var(--checkin-streak) 38%, transparent);
	background: color-mix(in srgb, var(--checkin-streak) 12%, var(--MI_THEME-panel));
	color: color-mix(in srgb, var(--checkin-streak) 80%, var(--MI_THEME-fg));
}

.day.missed {
	border-style: dashed;
	border-color: color-mix(in srgb, var(--checkin-accent) 48%, transparent);
	background: color-mix(in srgb, var(--checkin-accent) 5%, var(--MI_THEME-panel));
}

.day.expired {
	border-color: color-mix(in srgb, var(--MI_THEME-fg) 13%, transparent);
	background: color-mix(in srgb, var(--MI_THEME-fg) 5.5%, var(--MI_THEME-panel));
}

.day.future,
.day.unavailable {
	border-color: color-mix(in srgb, var(--MI_THEME-fg) 10%, transparent);
	background: color-mix(in srgb, var(--MI_THEME-fg) 3%, var(--MI_THEME-panel));
}

.day.future .dayNumber,
.day.unavailable .dayNumber,
.day.expired .dayNumber {
	color: color-mix(in srgb, var(--MI_THEME-fg) 72%, var(--MI_THEME-panel));
}

.day.today {
	border-color: color-mix(in srgb, var(--checkin-accent) 55%, transparent);
	background: color-mix(in srgb, var(--checkin-accent) 10%, var(--MI_THEME-panel));
	color: var(--checkin-accent);
}

.day.today.completed {
	border-color: color-mix(in srgb, var(--checkin-total) 48%, transparent);
	background: color-mix(in srgb, var(--checkin-total) 13%, var(--MI_THEME-panel));
	color: color-mix(in srgb, var(--checkin-total) 78%, var(--MI_THEME-fg));
}

.day.today.completed .todayTag {
	background: color-mix(in srgb, var(--checkin-total) 18%, var(--MI_THEME-panel));
	color: color-mix(in srgb, var(--checkin-total) 82%, var(--MI_THEME-fg));
}

.dayReward,
.cardReward,
.dayStatus,
.dayHint {
	display: inline-flex;
	align-items: center;
	justify-content: flex-start;
	gap: 3px;
	align-self: flex-start;
	max-width: 100%;
	min-height: 18px;
	margin: 0;
	box-sizing: border-box;
	color: var(--checkin-accent);
	font-size: 11px;
	line-height: 1.3;
	white-space: nowrap;
	overflow: hidden;
	text-overflow: ellipsis;
}

.dayReward {
	color: color-mix(in srgb, var(--checkin-total) 72%, var(--MI_THEME-fg));
	font-variant-numeric: tabular-nums;
	font-weight: 550;
}

.today .dayHint {
	color: var(--checkin-accent);
	font-weight: 550;
}

.dayStatus {
	color: color-mix(in srgb, var(--checkin-streak) 76%, var(--MI_THEME-fg));
}

.cardReward {
	--reward-color: color-mix(in srgb, var(--checkin-accent) 78%, var(--MI_THEME-fg));

	align-self: stretch;
	max-width: none;
	color: var(--reward-color);
	font-weight: 600;
}

.predictedReward {
	--reward-color: color-mix(in srgb, var(--checkin-gold) 82%, var(--MI_THEME-fg));
}

.sideHeader {
	gap: 10px;
}

.sideTitleGroup {
	display: flex;
	align-items: center;
	gap: 7px;
	min-width: 0;
}

.sideTitleGroup h2 {
	margin: 0;
	font-size: 15.5px;
	font-weight: 700;
	line-height: 1.35;
}

.giftIcon {
	color: var(--checkin-gold);
	font-size: 17px;
}

.sideAction {
	display: inline-flex;
	align-items: center;
	gap: 2px;
	flex-shrink: 0;
	min-height: 26px;
	padding: 2px 6px;
	border-radius: 6px;
	color: var(--checkin-muted);
	font-size: 12.5px;
	transition: color 140ms ease;
}

.sideAction:hover:not(:disabled) {
	color: var(--checkin-accent);
}

.rewardMeter {
	display: flex;
	flex-direction: column;
	gap: 8px;
}

.rewardMeterTop {
	gap: 8px;
	color: var(--checkin-muted);
	font-size: 12px;
	font-variant-numeric: tabular-nums;
}

.rewardMeterTop strong {
	color: color-mix(in srgb, var(--checkin-gold) 80%, var(--MI_THEME-fg));
	font-weight: 650;
}

.rewardProgress,
.milestoneProgress progress {
	display: block;
	width: 100%;
	height: 5px;
	border: 0;
	border-radius: 999px;
	background: color-mix(in srgb, var(--MI_THEME-fg) 8%, var(--MI_THEME-panel));
	overflow: hidden;
	appearance: none;
}

.rewardProgress {
	background: color-mix(in srgb, var(--checkin-gold) 15%, var(--MI_THEME-panel));
}

.rewardProgress::-webkit-progress-bar,
.milestoneProgress progress::-webkit-progress-bar {
	background: transparent;
}

.rewardProgress::-webkit-progress-value {
	border-radius: 999px;
	background: var(--checkin-gold);
}

.rewardProgress::-moz-progress-bar {
	border-radius: 999px;
	background: var(--checkin-gold);
}

.milestoneProgress progress::-webkit-progress-value {
	border-radius: 999px;
	background: var(--checkin-accent);
}

.milestoneProgress progress::-moz-progress-bar {
	border-radius: 999px;
	background: var(--checkin-accent);
}

.sideDescription,
.sideNotice {
	margin: 0;
	color: var(--MI_THEME-fg);
	font-size: 13px;
	line-height: 1.55;
}

.sideNotice {
	display: flex;
	align-items: flex-start;
	gap: 6px;
	color: color-mix(in srgb, var(--checkin-streak) 78%, var(--MI_THEME-fg));
}

.sideNotice > i {
	flex-shrink: 0;
	margin-top: 3px;
}

.entryLinks {
	display: grid;
	grid-template-columns: repeat(2, minmax(0, 1fr));
	gap: 8px;
	margin-top: auto;
	padding-top: 4px;
}

.entryLink {
	display: inline-flex;
	align-items: center;
	justify-content: center;
	gap: 6px;
	min-height: 36px;
	padding: 0 10px;
	border: var(--MI-divider);
	border-radius: 8px;
	background: var(--MI_THEME-panel);
	color: var(--MI_THEME-fg);
	font-size: 12.5px;
	font-weight: 550;
	white-space: nowrap;
	text-decoration: none;
	transition: background-color 140ms ease, color 140ms ease;
}

.entryLink > i {
	color: var(--checkin-muted);
	font-size: 15px;
	transition: color 140ms ease;
}

.entryLink:hover {
	background: color-mix(in srgb, var(--checkin-accent) 10%, var(--MI_THEME-panel));
	color: var(--checkin-accent);
	text-decoration: none;
}

.entryLink:hover > i {
	color: var(--checkin-accent);
}

.achievements {
	display: flex;
	flex-direction: column;
	flex: 1;
	padding: 18px 20px;
}

.header {
	flex-wrap: wrap;
	gap: 8px 12px;
	margin-bottom: 12px;
}

.headerHeading {
	display: flex;
	align-items: baseline;
	flex-wrap: wrap;
	gap: 8px;
}

.header h2 {
	margin: 0;
	font-size: 15.5px;
	font-weight: 700;
}

.achievementCount {
	color: var(--checkin-muted);
	font-size: 13px;
	font-variant-numeric: tabular-nums;
}

.achievementCount b {
	color: var(--MI_THEME-fg);
}

.allAchievementsLink {
	display: inline-flex;
	align-items: center;
	gap: 3px;
	font-size: 13px;
}

.milestones {
	display: grid;
	grid-template-columns: repeat(2, minmax(0, 1fr));
	gap: 8px;
	flex: 1;
}

.milestone {
	--milestone-color: var(--checkin-total);

	display: flex;
	align-items: center;
	gap: 10px;
	min-width: 0;
	padding: 10px 11px;
	border: var(--MI-divider);
	border-radius: 10px;
	background: var(--MI_THEME-panel);
}

.milestone.streakMilestone {
	--milestone-color: var(--checkin-streak);
}

.milestone.unlocked {
	border-color: color-mix(in srgb, var(--checkin-accent) 28%, transparent);
	background: color-mix(in srgb, var(--checkin-accent) 4%, var(--MI_THEME-panel));
}

.medal {
	flex-shrink: 0;
	width: 36px;
	height: 36px;
	filter: grayscale(.85);
	opacity: .52;
}

.unlocked .medal {
	filter: none;
	opacity: 1;
}

.milestoneBody {
	display: flex;
	flex-direction: column;
	flex: 1;
	min-width: 0;
}

.milestone h3 {
	margin: 0;
	font-size: 13px;
	font-weight: 650;
	line-height: 1.35;
	overflow: hidden;
	text-overflow: ellipsis;
	white-space: nowrap;
}

.unlockedMeta {
	color: var(--checkin-muted);
	font-size: 11px;
	line-height: 1.4;
	overflow: hidden;
	text-overflow: ellipsis;
	white-space: nowrap;
}

.milestoneProgress {
	gap: 6px;
	margin-top: 4px;
}

.milestoneProgress progress {
	flex: 1;
	min-width: 0;
	height: 4px;
	margin: 0;
	background: color-mix(in srgb, var(--milestone-color) 14%, var(--MI_THEME-panel));
}

.milestoneProgress progress::-webkit-progress-value {
	background: var(--milestone-color);
}

.milestoneProgress progress::-moz-progress-bar {
	background: var(--milestone-color);
}

.progress {
	flex-shrink: 0;
	color: var(--checkin-muted);
	font-size: 11px;
	font-variant-numeric: tabular-nums;
}

.monthButton:disabled,
.thisMonth:disabled,
.sideAction:disabled,
.checkinButton:disabled,
.dayAction:disabled {
	cursor: default;
	opacity: .45;
}

.monthButton:focus-visible,
.thisMonth:focus-visible,
.rulesTrigger:focus-visible,
.sideAction:focus-visible,
.entryLink:focus-visible,
.checkinButton:focus-visible,
.dayAction:focus-visible {
	outline: 2px solid var(--MI_THEME-focus);
	outline-offset: 2px;
}

@media (prefers-reduced-motion: reduce) {
	.monthButton,
	.rulesTrigger,
	.checkinButton,
	.entryLink,
	.sideAction,
	.dayAction {
		transition: none;
	}
}

@container (max-width: 820px) {
	.hero {
		grid-template-columns: minmax(0, 1fr);
		gap: 16px;
	}

	.heroRight {
		align-items: stretch;
	}

	.checkinButton {
		width: 100%;
	}

	.workspace {
		grid-template-columns: minmax(0, 1fr);
	}
}

@container (max-width: 560px) {
	.hero {
		padding: var(--MI-cardPadding);
	}

	.metrics {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: 10px 14px;
	}

	.metric {
		min-width: 0;
		padding-inline: 0;
		border-inline-start: 0;
	}

	.calendarColumn,
	.achievements {
		padding: var(--MI-cardPadding);
	}

	.calendar {
		grid-auto-rows: minmax(60px, auto);
		gap: 5px;
	}

	.day,
	.emptyDay {
		min-height: 60px;
	}

	.day {
		padding: 6px 5px;
	}

	.dayNumber {
		font-size: 14px;
	}

	.todayTag {
		display: none;
	}

	.dayReward,
	.cardReward,
	.dayStatus,
	.dayHint,
	.dayAction {
		font-size: 10px;
	}

	.milestones {
		grid-template-columns: minmax(0, 1fr);
	}
}

@container (max-width: 360px) {
	.calendarColumn {
		padding-inline: 10px;
	}

	.calendar {
		grid-auto-rows: minmax(56px, auto);
		gap: 4px;
	}

	.day,
	.emptyDay {
		min-height: 56px;
	}

	.weekday {
		font-size: 11px;
	}
}
</style>

<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<PageWithHeader hideHeader>
<div class="_pageBody" :class="$style.root">
	<section class="_panel _card" :class="$style.calendarColumn" :aria-label="i18n.ts._checkin.calendar" :aria-busy="loading || posting">
		<div v-if="error" role="alert" :class="$style.error">{{ error }} <button v-if="!posting" class="_textButton" @click="retry">{{ i18n.ts.retry }}</button></div>
		<div v-if="!status && loading" :class="$style.loading"><MkLoading/></div>
		<template v-if="status">
			<div :class="$style.summary">
				<dl :class="$style.stats">
					<div><dt><i class="ti ti-flame" aria-hidden="true"></i>{{ i18n.ts._checkin.consecutiveDays }}</dt><dd>{{ status.consecutiveDays }}</dd></div>
					<div><dt><i class="ti ti-sparkles" aria-hidden="true"></i>{{ i18n.ts._checkin.totalDays }}</dt><dd>{{ status.totalDays }}</dd></div>
					<div><dt><i class="ti ti-coins" aria-hidden="true"></i>{{ i18n.ts._checkin.points }}</dt><dd data-testid="checkin-points">{{ status.points }}</dd></div>
					<div><dt><i class="ti ti-ticket" aria-hidden="true"></i>{{ i18n.ts._checkin.makeupCards }}</dt><dd data-testid="checkin-makeup-cards">{{ status.makeupCards }}</dd></div>
				</dl>
				<button ref="checkinButton" type="button" class="_button" :class="[$style.checkinButton, { [$style.checkedInButton]: status.checkedInToday }]" :disabled="loading || posting || statusStale" data-testid="checkin-submit" @click="checkIn">
					<i :class="['ti', pendingOperation === 'checkin' ? 'ti-loader-2' : status.checkedInToday ? 'ti-check' : 'ti-calendar-check', { [$style.spin]: pendingOperation === 'checkin' }]" aria-hidden="true"></i>
					{{ status.checkedInToday ? i18n.ts._checkin.checkedIn : i18n.ts._checkin.checkIn }}
				</button>
			</div>
			<header :class="$style.calendarHeader">
				<div :class="$style.monthTitle">
					<h2 data-testid="checkin-month">{{ monthLabel }}</h2>
				</div>
				<div :class="$style.monthControls">
					<button ref="rewardButton" type="button" class="_button" :class="$style.rules" :aria-label="i18n.ts._checkin.rewardPreview" :disabled="loading || posting || statusStale" @click="showRewardPreview"><i class="ti ti-gift" aria-hidden="true"></i></button>
					<button ref="rulesButton" type="button" class="_button" :class="$style.rules" :aria-label="i18n.ts._checkin.rules" @click="showRules"><i class="ti ti-help-circle" aria-hidden="true"></i></button>
					<button type="button" class="_button" :class="$style.monthButton" :aria-label="i18n.ts._checkin.previousMonth" :disabled="loading || posting || status.month <= '1900-01'" @click="load(shiftCheckinMonth(status.month, -1))"><i class="ti ti-chevron-left" aria-hidden="true"></i></button>
					<button type="button" class="_button" :class="$style.monthButton" :aria-label="i18n.ts._checkin.nextMonth" :disabled="loading || posting || status.month >= '2199-12'" @click="load(shiftCheckinMonth(status.month, 1))"><i class="ti ti-chevron-right" aria-hidden="true"></i></button>
				</div>
			</header>
			<div :class="$style.calendarToolbar">
				<div :class="$style.calendarLegend" :aria-label="i18n.ts._checkin.calendarStates">
					<span><i :class="$style.legendSigned" aria-hidden="true"></i>{{ i18n.ts._checkin.signed }}</span>
					<span><i :class="$style.legendUnsigned" aria-hidden="true"></i>{{ i18n.ts._checkin.notCheckedIn }}</span>
				</div>
				<button v-if="status.month !== status.today.slice(0, 7)" type="button" class="_textButton" :class="$style.thisMonth" :disabled="loading || posting || statusStale" @click="load()">{{ i18n.ts._checkin.currentMonth }}</button>
			</div>
			<div :class="$style.weekdays" aria-hidden="true">
				<div v-for="weekday in weekdays" :key="weekday" :class="$style.weekday">{{ weekday }}</div>
			</div>
			<div :class="$style.calendar" data-testid="checkin-calendar">
				<template v-for="(date, index) in dates" :key="date ?? `empty-${index}`">
					<div v-if="date" role="group" :class="[$style.day, $style[calendarState(date)], { [$style.today]: date === status.today }]" :aria-label="dayLabel(date)" :aria-current="date === status.today ? 'date' : undefined" :data-checkin-date="date" :data-day-state="calendarState(date)">
						<time :datetime="date" :class="$style.dayNumber">{{ Number(date.slice(-2)) }}</time>
						<button v-if="canMakeup(date)" type="button" class="_button" :class="$style.dayAction" :aria-label="i18n.tsx._checkin.makeupDate({ date })" :disabled="loading || posting || statusStale" :data-makeup-date="date" @click.stop="makeUp(date)">{{ i18n.ts._checkin.makeup }}</button>
						<span v-else-if="rewardDates.has(date)" :aria-label="i18n.ts._checkin.calendarRewardReceived" :class="$style.cardReward" data-card-reward="received">{{ i18n.ts._checkin.calendarRewardClaimed }}</span>
						<span v-else-if="predictedRewardDates.has(date)" :aria-label="i18n.ts._checkin.calendarRewardExpected" :class="[$style.cardReward, $style.predictedReward]" data-card-reward="expected">{{ i18n.ts._checkin.calendarRewardLabel }}</span>
						<span v-else-if="date === status.today && !status.checkedInToday" :class="$style.dayHint">{{ i18n.ts._checkin.notCheckedIn }}</span>
						<span v-else-if="checkedDates.has(date) && !makeupDates.has(date)" :class="$style.dayReward" :aria-label="i18n.tsx._checkin.pointsEarned({ n: 1 })"><i class="ti ti-coins" aria-hidden="true"></i>+1</span>
						<span v-else-if="makeupDates.has(date)" :class="$style.dayStatus">{{ i18n.ts._checkin.madeUp }}</span>
					</div>
					<div v-else aria-hidden="true"></div>
				</template>
			</div>
		</template>
	</section>
	<section v-if="status" class="_panel _card" :class="$style.achievements">
		<header :class="$style.header"><div><h2>{{ i18n.ts._checkin.checkinAchievements }}</h2><p>{{ i18n.tsx._checkin.progress({ current: earned.size, target: milestones.length }) }}</p></div><MkA to="/my/achievements" class="_link">{{ i18n.ts._checkin.allAchievements }} <i class="ti ti-chevron-right" aria-hidden="true"></i></MkA></header>
		<div :class="$style.milestones">
			<article v-for="milestone in milestones" :key="milestone.name" :class="[$style.milestone, { [$style.streakMilestone]: milestone.metric === 'consecutiveDays', [$style.unlocked]: earned.has(milestone.name) }]">
				<MkAchievementBadge :name="milestone.name" :class="$style.medal"/>
				<div :class="$style.milestoneBody">
					<div :class="$style.milestoneHeading"><h3>{{ i18n.ts._achievements._types[`_${milestone.name}`].title }}</h3><span v-if="earned.has(milestone.name)" :class="$style.earned">{{ i18n.ts._checkin.earned }}</span></div>
					<p>{{ i18n.ts._achievements._types[`_${milestone.name}`].description }}</p>
					<template v-if="!earned.has(milestone.name)"><div :class="$style.milestoneProgress"><progress :max="milestone.target" :value="Math.min(status[milestone.metric], milestone.target)" :aria-label="i18n.ts._achievements._types[`_${milestone.name}`].title"></progress><span :class="$style.progress">{{ i18n.tsx._checkin.progress({ current: Math.min(status[milestone.metric], milestone.target), target: milestone.target }) }}</span></div></template>
				</div>
			</article>
		</div>
	</section>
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
const earned = computed(() => new Set(status.value?.achievements.map(achievement => achievement.name)));
const checkedDates = computed(() => new Set(status.value?.checkedInDates));
const makeupDates = computed(() => new Set(status.value?.makeupDates));
const rewardDates = computed(() => new Set(status.value?.rewardDates));
const predictedRewardDates = computed(() => status.value && !statusStale.value ? checkinRewardForecast(status.value) : new Set<string>());
const dates = computed(() => status.value ? checkinCalendar(status.value.month) : []);
const monthLabel = computed(() => status.value ? new Intl.DateTimeFormat(versatileLang, { year: 'numeric', month: 'long', timeZone: 'UTC' }).format(new Date(`${status.value.month}-01T00:00:00Z`)) : '');
const weekdays = computed(() => Array.from({ length: 7 }, (_, day) => new Intl.DateTimeFormat(versatileLang, { weekday: 'short', timeZone: 'UTC' }).format(new Date(Date.UTC(2026, 8, 27 + day)))));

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
		points: reward?.points ?? 1,
		consecutiveDays: result.consecutiveDays,
		earnedMakeupCards: reward?.cards ?? (result.rewardDates.includes(result.today) ? 1 : 0),
		returnFocusTo: checkinButton.value ?? undefined,
	}, {
		closed: () => { successDialog?.dispose(); successDialog = undefined; },
	});
}

function showRewardPreview() {
	if (successDialog || !active || !pageActive.value || !status.value || posting.value || loading.value || statusStale.value) return;
	const currentMonth = status.value.today.slice(0, 7);
	const forecast = checkinRewardForecast({ ...status.value, month: currentMonth });
	const date = [...forecast][0] ?? [...checkinRewardForecast({ ...status.value, month: shiftCheckinMonth(currentMonth, 1) })][0];
	successDialog = os.popup(MkCheckinRewardDialog, { kind: 'preview', date, cards: 1, returnFocusTo: rewardButton.value ?? undefined }, {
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
@use "../styles/community.scss";

.root {
	--checkin-accent: var(--MI_THEME-link, var(--MI_THEME-accent));
	--checkin-soft: color-mix(in srgb, var(--checkin-accent) 9%, var(--MI_THEME-panel));
	--checkin-muted: color-mix(in srgb, var(--MI_THEME-fg) 68%, var(--MI_THEME-panel));
	--checkin-streak: var(--MI_THEME-warn);
	--checkin-total: var(--MI_THEME-renote);
	--checkin-gold: var(--MI-rankingGold);
	max-width: var(--MI-pageWidth);
	margin-inline: auto;
}

.rules {
	display: grid;
	place-items: center;
	width: 34px;
	height: 34px;
	border-radius: var(--MI-radius);
	color: var(--checkin-muted);
}

.loading {
	display: grid;
	place-items: center;
	min-height: 360px;
}

.error {
	@include community.error;

	padding: 12px 16px;
}

.calendarColumn {
	min-width: 0;
	padding: var(--MI-cardPadding);
}

.summary {
	display: grid;
	grid-template-columns: minmax(0, 1fr) auto;
	align-items: center;
	gap: 16px;
	margin-bottom: 16px;
	padding: 12px;
	border-radius: var(--MI-radius);
	background: color-mix(in srgb, var(--checkin-accent) 4%, var(--MI_THEME-panel));
}

.checkinButton {
	display: inline-flex;
	align-items: center;
	justify-content: center;
	gap: 6px;
	height: 36px;
	box-sizing: border-box;
	border-radius: var(--MI-radius);
	font-size: 13px;
	white-space: nowrap;
	width: 124px;
	background: var(--MI_THEME-accent);
	color: var(--MI_THEME-fgOnAccent);
}

.checkedInButton {
	background: var(--MI_THEME-accentedBg);
	color: var(--MI_THEME-accent);
}

.calendarHeader,
.monthControls,
.calendarToolbar,
.calendarLegend,
.header,
.milestoneHeading,
.milestoneProgress {
	display: flex;
	align-items: center;
	justify-content: space-between;
}

.calendarHeader {
	gap: 12px;
}

.monthTitle {
	min-width: 0;
}

.monthTitle h2 {
	margin: 0;
	color: var(--MI_THEME-fg);
	font-size: 20px;
	font-weight: 650;
	letter-spacing: -.5px;
	line-height: 1.35;
}

.monthControls {
	flex-shrink: 0;
	gap: 6px;
}

.monthButton {
	display: grid;
	place-items: center;
	width: 34px;
	height: 34px;
	border: var(--MI-divider);
	border-radius: var(--MI-radius);
	color: var(--checkin-muted);
}

.calendarToolbar {
	flex-wrap: wrap;
	gap: 8px;
	min-height: 24px;
	margin-block: 6px;
}

.calendarLegend {
	justify-content: flex-start;
	flex-wrap: wrap;
	gap: 16px;
	color: var(--checkin-muted);
	font-size: 12px;
}

.calendarLegend span {
	display: inline-flex;
	align-items: center;
	gap: 6px;
}

.legendSigned,
.legendUnsigned {
	width: 7px;
	height: 7px;
	box-sizing: border-box;
	border-radius: 50%;
}

.legendSigned {
	background: var(--checkin-accent);
}

.legendUnsigned {
	border: 1px solid currentColor;
}

.thisMonth {
	font-size: 12px;
}

.weekdays,
.calendar {
	display: grid;
	grid-template-columns: repeat(7, minmax(0, 1fr));
}

.weekdays {
	padding-block: 8px;
	border-block: var(--MI-divider);
}

.weekday {
	color: var(--checkin-muted);
	font-size: 12px;
	text-align: center;
}

.calendar {
	grid-auto-rows: 72px;
	gap: 6px;
	padding-top: 6px;
}

.day {
	position: relative;
	display: flex;
	flex-direction: column;
	align-items: flex-start;
	justify-content: space-between;
	width: 100%;
	height: 72px;
	min-width: 0;
	padding: 6px 8px;
	box-sizing: border-box;
	border: var(--MI-divider);
	border-radius: var(--MI-radius);
	background: color-mix(in srgb, var(--MI_THEME-panelHighlight) 35%, var(--MI_THEME-panel));
	text-align: left;
}

.dayNumber {
	font-size: 17px;
	font-variant-numeric: tabular-nums;
	font-weight: 550;
	line-height: 24px;
}

.dayAction {
	align-self: flex-start;
	min-height: 20px;
	color: var(--MI_THEME-accent);
	font-size: 11px;
	line-height: 1.3;
}

.day.completed,
.day.madeUp {
	background: color-mix(in srgb, var(--checkin-total) 13%, var(--MI_THEME-panel));
	color: color-mix(in srgb, var(--checkin-total) 65%, var(--MI_THEME-fg));
}

.day.madeUp {
	background: color-mix(in srgb, var(--checkin-gold) 15%, var(--MI_THEME-panel));
	color: color-mix(in srgb, var(--checkin-gold) 65%, var(--MI_THEME-fg));
}

.day.future .dayNumber,
.day.unavailable .dayNumber {
	color: var(--checkin-muted);
}

.day.today {
	background: color-mix(in srgb, var(--checkin-accent) 16%, var(--MI_THEME-panel));
	color: var(--checkin-accent);
}

.dayReward,
.cardReward,
.dayStatus,
.dayHint {
	display: inline-flex;
	align-items: center;
	justify-content: center;
	gap: 3px;
	align-self: flex-start;
	max-width: 100%;
	min-height: 20px;
	margin: 0;
	box-sizing: border-box;
	color: var(--checkin-accent);
	font-size: 11px;
	line-height: 1.3;
}

.dayReward {
	color: color-mix(in srgb, var(--checkin-total) 65%, var(--MI_THEME-fg));
	font-variant-numeric: tabular-nums;
}

.today .dayReward,
.today .dayHint {
	color: var(--checkin-accent);
}

.dayStatus {
	color: var(--checkin-muted);
}

.cardReward {
	--reward-color: color-mix(in srgb, var(--checkin-accent) 78%, var(--MI_THEME-fg));

	align-self: stretch;
	justify-content: flex-start;
	max-width: none;
	color: var(--reward-color);
}

.predictedReward {
	--reward-color: color-mix(in srgb, var(--checkin-gold) 82%, var(--MI_THEME-fg));
}

.stats {
	display: grid;
	grid-template-columns: repeat(4, minmax(0, 1fr));
	gap: 8px;
	margin: 0;
}

.stats > div {
	--stat-color: var(--checkin-accent);

	display: flex;
	flex-direction: column;
	align-items: flex-start;
	gap: 4px;
	min-width: 0;
	padding: 0 12px;
	border-inline-end: var(--MI-divider);
}

.stats > div:last-child {
	border-inline-end: 0;
}

.stats > div:first-child {
	padding-inline-start: 0;
	--stat-color: var(--checkin-streak);
}

.stats > div:nth-child(2) {
	--stat-color: var(--checkin-total);
}

.stats > div:nth-child(3) {
	--stat-color: var(--checkin-gold);
}

.stats dt {
	display: inline-flex;
	align-items: center;
	justify-content: flex-start;
	gap: 4px;
	color: var(--checkin-muted);
	font-size: 12px;
	line-height: 1.5;
	white-space: nowrap;
}

.stats dt > i {
	color: color-mix(in srgb, var(--stat-color) 65%, var(--MI_THEME-fg));
}

.stats dd {
	margin: 0;
	color: color-mix(in srgb, var(--stat-color) 65%, var(--MI_THEME-fg));
	font-size: 20px;
	font-variant-numeric: tabular-nums;
	font-weight: 650;
	line-height: 1.2;
}

.milestoneProgress progress {
	display: block;
	width: 100%;
	height: 4px;
	border: 0;
	border-radius: 999px;
	background: var(--checkin-soft);
	overflow: hidden;
	appearance: none;
}

.milestoneProgress progress::-webkit-progress-bar {
	background: transparent;
}

.milestoneProgress progress::-webkit-progress-value {
	border-radius: 999px;
	background: var(--checkin-accent);
}

.milestoneProgress progress::-moz-progress-bar {
	border-radius: 999px;
	background: var(--checkin-accent);
}

.achievements {
	margin-top: var(--MI-cardGap);
	padding: var(--MI-cardPadding);
}

.header {
	flex-wrap: wrap;
	gap: 12px 20px;
	margin-bottom: 20px;
}

.header > div {
	display: flex;
	align-items: baseline;
	flex-wrap: wrap;
	gap: 8px 12px;
}

.header h2 {
	margin: 0;
	font-size: 17px;
	font-weight: 650;
}

.header p {
	margin: 0;
	color: var(--checkin-muted);
	font-size: 12px;
}

.header > a {
	font-size: 13px;
}

.milestones {
	display: grid;
	grid-template-columns: repeat(3, minmax(0, 1fr));
	gap: var(--MI-cardGap);
}

.milestone {
	--milestone-color: var(--checkin-total);

	display: flex;
	align-items: flex-start;
	gap: 12px;
	min-width: 0;
	padding: var(--MI-cardPadding);
	border-radius: var(--MI-cardRadius);
	background: color-mix(in srgb, var(--MI_THEME-panelHighlight) 65%, var(--MI_THEME-panel));
}

.milestone.streakMilestone {
	--milestone-color: var(--checkin-streak);
}

.milestone.unlocked {
	background: color-mix(in srgb, var(--checkin-gold) 8%, var(--MI_THEME-panel));
}

.medal {
	flex-shrink: 0;
	width: 44px;
	height: 44px;
	filter: grayscale(.2);
	opacity: .8;
}

.unlocked .medal {
	filter: none;
	opacity: 1;
}

.milestoneBody {
	flex: 1;
	min-width: 0;
}

.milestoneHeading {
	flex-wrap: wrap;
	gap: 4px 8px;
}

.milestone h3 {
	margin: 0;
	font-size: 14px;
	font-weight: 600;
	line-height: 1.5;
}

.milestone p {
	margin: 5px 0 10px;
	color: var(--checkin-muted);
	font-size: 12px;
	line-height: 1.65;
}

.milestoneProgress {
	gap: 8px;
}

.milestoneProgress progress {
	flex: 1;
	min-width: 0;
	margin: 0;
	background: color-mix(in srgb, var(--milestone-color) 12%, var(--MI_THEME-panel));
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

.earned {
	color: color-mix(in srgb, var(--checkin-gold) 68%, var(--MI_THEME-fg));
	font-size: 11px;
}

.monthButton:disabled,
.checkinButton:disabled,
.dayAction:disabled {
	cursor: default;
	opacity: .45;
}

.monthButton:focus-visible,
.rules:focus-visible,
.checkinButton:focus-visible,
.dayAction:focus-visible {
	outline: 2px solid var(--MI_THEME-focus);
	outline-offset: 3px;
}

.spin {
	animation: spin 1s linear infinite;
}

@keyframes spin {
	to { transform: rotate(1turn); }
}

@media (prefers-reduced-motion: reduce) {
	.monthButton,
	.spin {
		transition: none;
		animation: none;
	}
}

@container (max-width: 800px) {
	.milestones {
		grid-template-columns: repeat(2, minmax(0, 1fr));
	}
}

@container (max-width: 600px) {
	.summary {
		grid-template-columns: minmax(0, 1fr);
		gap: 12px;
	}

	.checkinButton {
		justify-self: end;
	}

	.stats > div {
		padding-inline: 6px;
	}

	.stats dt > i {
		display: none;
	}
}

@container (max-width: 480px) {
	.calendarColumn,
	.achievements {
		padding: var(--MI-cardPadding);
	}

	.monthTitle h2 {
		font-size: 18px;
	}

	.monthControls {
		gap: 5px;
	}

	.monthButton,
	.rules {
		width: 32px;
		height: 32px;
	}

	.calendar {
		grid-auto-rows: 64px;
		gap: 5px;
	}

	.day {
		height: 64px;
	}

	.day {
		padding-inline: 5px;
	}

	.cardReward {
		gap: 3px;
	}

	.dayReward,
	.cardReward,
	.dayStatus,
.dayHint,
.dayAction {
		font-size: 10px;
	}

	.stats > div {
		padding-inline: 4px;
	}

	.stats dt {
		font-size: 10px;
	}

	.stats dd {
		font-size: 17px;
	}

	.stats > div:nth-child(3) dd {
		font-size: 15px;
	}

	.milestones {
		grid-template-columns: minmax(0, 1fr);
	}
}

@container (max-width: 340px) {
	.calendarColumn {
		padding-inline: 10px;
	}

	.calendar {
		grid-auto-rows: 60px;
	}

	.day {
		height: 60px;
	}

	.weekday {
		font-size: 11px;
	}

	.stats dt {
		font-size: 10px;
	}
}
</style>

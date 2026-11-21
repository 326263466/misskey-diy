<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<PageWithHeader contentCard :hideHeader="!navigationNarrow">
	<div :class="$style.root">
		<section :class="[$style.section, $style.account]" :aria-labelledby="`${id}-account`">
			<MkAvatar :user="profile" :class="$style.avatar"/>
			<div :class="$style.identity">
				<h2 :id="`${id}-account`">{{ profile.name || profile.username }}</h2>
				<p :class="$style.username">@{{ profile.username }}</p>
				<p v-if="account.createdAt" :class="$style.registered">{{ i18n.ts.registeredDate }} <time :datetime="account.createdAt">{{ new Date(account.createdAt).toLocaleDateString() }}</time></p>
			</div>
			<MkA :to="profilePath" :class="$style.profileLink">{{ i18n.ts.profilePage }} <i class="ti ti-arrow-up-right" aria-hidden="true"></i></MkA>
		</section>
		<section :class="$style.section" :aria-labelledby="`${id}-overview`" :aria-busy="loading">
			<div :class="$style.heading">
				<h2 :id="`${id}-overview`">{{ i18n.ts._myCenter.dataOverview }}</h2>
				<MkButton small :disabled="loading" :wait="loading" @click="refresh">{{ i18n.ts.reload }}</MkButton>
			</div>
			<dl :class="$style.metrics">
				<div v-for="metric in metrics" :key="metric.label" class="_panel" :class="$style.metric">
					<dt>{{ metric.label }}</dt>
					<dd>{{ formatNumber(metric.value) }}</dd>
				</div>
			</dl>
		</section>
		<section class="_panel _panelPadding" :class="$style.chartCard" :aria-labelledby="`${id}-wallet`" :aria-busy="loading">
			<div :class="$style.heading">
				<h2 :id="`${id}-wallet`">{{ i18n.ts._wallet.title }} · {{ i18n.ts._wallet.flowTrend }}</h2>
				<p :class="$style.period">{{ i18n.ts._wallet._ranges[30] }} · {{ i18n.ts.perDay }} (UTC)</p>
			</div>
			<div :class="$style.chart">
				<MkEChart v-if="walletOption" :option="walletOption" :ariaLabel="walletSummary"/>
				<p v-else :class="$style.chartState" role="status">{{ loading ? i18n.ts.loading : i18n.ts.unavailable }}</p>
			</div>
		</section>
		<div v-if="loadFailed" role="status" :class="$style.errorNotice"><p>{{ i18n.ts._myCenter.overviewLoadFailed }}</p><MkButton small :disabled="loading" @click="refresh">{{ i18n.ts.retry }}</MkButton></div>
		<section :class="$style.section" :aria-labelledby="`${id}-activity`">
			<h2 :id="`${id}-activity`">{{ i18n.ts._myCenter.myActivity }}</h2>
			<UserActivity :user="account" :showPv="false" :refreshKey="refreshKey" :class="$style.activity"/>
		</section>
	</div>
</PageWithHeader>
</template>

<script lang="ts" setup>
import { computed, inject, onActivated, onBeforeUnmount, onDeactivated, ref, useId, watch } from 'vue';
import type { entities } from 'misskey-js';
import { userPage } from '@@/js/user.js';
import MkA from '@/components/global/MkA.vue';
import MkAvatar from '@/components/global/MkAvatar.vue';
import MkButton from '@/components/MkButton.vue';
import MkEChart from '@/components/MkEChart.vue';
import UserActivity from '@/pages/user/activity.vue';
import { useUserProfile } from '@/composables/use-user-profile.js';
import { DI } from '@/di.js';
import { ensureSignin } from '@/i.js';
import { i18n } from '@/i18n.js';
import { definePage } from '@/page.js';
import { chartColors, chartGrid, echarts } from '@/utility/echarts.js';
import type { EChartsCoreOption } from '@/utility/echarts.js';
import { formatChartDate } from '@/utility/chart-date.js';
import { dateOnly } from '@/filters/date.js';
import { misskeyApi } from '@/utility/misskey-api.js';

const account = ensureSignin();
const profile = useUserProfile(account);
const profilePath = computed(() => userPage(profile.value));
const id = useId();
const userCounts = ref<entities.UsersShowPartialBulkResponse[number] | null>(null);
const articleStats = ref<entities.ArticlesStatsResponse | null>(null);
const walletStats = ref<entities.IWalletStatsResponse | null>(null);
const loading = ref(false);
const refreshKey = ref(0);
const pageActive = inject(DI.pageActive, ref(true));
const navigationNarrow = inject('pageNavigationNarrow', ref(false));
let active = true;
let generation = 0;
let controller: AbortController | null = null;
const loadFailed = computed(() => !loading.value && (!userCounts.value || !articleStats.value || !walletStats.value));

const metrics = computed(() => [
	{ label: i18n.ts.notesCount, value: userCounts.value?.notesCount },
	{ label: i18n.ts._myCenter.publicArticles, value: articleStats.value?.articlesCount },
	{ label: i18n.ts._myCenter.articleViews, value: articleStats.value?.articleViewsCount },
	{ label: i18n.ts.followersCount, value: userCounts.value?.followersCount },
]);

const walletSummary = computed(() => walletStats.value ? i18n.tsx._wallet.flowSummary({
	days: walletStats.value.days.length,
	income: formatNumber(walletStats.value.income),
	expense: formatNumber(walletStats.value.expense),
}) : undefined);

const walletOption = computed<EChartsCoreOption | null>(() => {
	const stats = walletStats.value;
	if (!stats) return null;
	const colors = chartColors.value;
	// 使用接口返回的自然日和顺序，积分收支不与帖子数量共用坐标轴。
	return {
		grid: { ...chartGrid, top: 8, bottom: 32 },
		legend: { type: 'scroll', bottom: 0 },
		tooltip: {
			trigger: 'axis', axisPointer: { type: 'shadow' },
			formatter: (params: { dataIndex: number; marker: string; seriesName: string; value: number }[]) => {
				const day = stats.days[params[0]?.dataIndex ?? 0];
				const rows = params.map(item => `<div style="display:flex;gap:16px;justify-content:space-between"><span>${item.marker}${echarts.format.encodeHTML(item.seriesName)}</span><b>${formatNumber(item.value)}</b></div>`);
				return `<div style="margin-bottom:4px;opacity:.7">${day ? dateOnly(new Date(`${day.date}T00:00:00`)) : ''}</div>${rows.join('')}`;
			},
		},
		xAxis: { type: 'category', data: stats.days.map(day => formatChartDate(new Date(`${day.date}T00:00:00`).getTime())), axisLabel: { hideOverlap: true } },
		yAxis: { type: 'value', min: 0 },
		series: [
			{ type: 'bar', name: i18n.ts._wallet.income, data: stats.days.map(day => day.income), barMaxWidth: 14, itemStyle: { color: colors.accent, borderRadius: [2, 2, 0, 0] } },
			{ type: 'bar', name: i18n.ts._wallet.expense, data: stats.days.map(day => day.expense), barMaxWidth: 14, itemStyle: { color: colors.series(1), borderRadius: [2, 2, 0, 0] } },
		],
	};
});

function isCount(value: unknown): value is number {
	return typeof value === 'number' && Number.isFinite(value) && value >= 0;
}

function formatNumber(value: number | undefined): string {
	return isCount(value) ? value.toLocaleString(undefined, { maximumFractionDigits: 2 }) : '—';
}

async function refresh() {
	if (!active || !pageActive.value || loading.value) return;
	const request = ++generation;
	controller?.abort();
	controller = new AbortController();
	const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(20_000)]);
	loading.value = true;
	refreshKey.value++;
	// 各项独立加载，单个接口失败不隐藏其他已取得的真实数据。
	const [counts, articles, flows] = await Promise.allSettled([
		misskeyApi('users/show-partial-bulk', { userIds: [account.id] }, undefined, signal),
		misskeyApi('articles/stats', { userId: account.id }, undefined, signal),
		misskeyApi('i/wallet/stats', { days: 30, timezoneOffset: 0 }, undefined, signal),
	]);
	if (!active || !pageActive.value || request !== generation) return;

	const countsValue = counts.status === 'fulfilled' && Array.isArray(counts.value) ? counts.value.find(user => user.id === account.id) : null;
	const articlesValue = articles.status === 'fulfilled' ? articles.value : null;
	const statsValue = flows.status === 'fulfilled' ? flows.value : null;
	userCounts.value = countsValue && isCount(countsValue.notesCount) && isCount(countsValue.followersCount) ? countsValue : null;
	articleStats.value = articlesValue && isCount(articlesValue.articlesCount) && isCount(articlesValue.articleViewsCount) ? articlesValue : null;
	walletStats.value = statsValue && isCount(statsValue.income) && isCount(statsValue.expense) && Array.isArray(statsValue.days) && statsValue.days.length > 0 && statsValue.days.every(day => typeof day.date === 'string' && Number.isFinite(Date.parse(`${day.date}T00:00:00Z`)) && isCount(day.income) && isCount(day.expense)) ? statsValue : null;
	loading.value = false;
}

function invalidate() {
	generation++;
	controller?.abort();
	loading.value = false;
}

function deactivate() {
	active = false;
	invalidate();
}

watch(pageActive, value => { if (value) void refresh(); else invalidate(); });
onActivated(() => {
	const wasInactive = !active;
	active = true;
	if (wasInactive) void refresh();
});
onDeactivated(deactivate);
onBeforeUnmount(deactivate);
void refresh();

definePage(() => ({ title: i18n.ts.home, icon: 'ti ti-home' }));
</script>

<style lang="scss" module>
.root { display: grid; gap: var(--MI-pageGap); min-width: 0; container-type: inline-size; }
.root h2, .root p { margin: 0; }
.root h2 { color: var(--MI_THEME-fgHighlighted); font-size: .95em; font-weight: 600; line-height: 1.5; }
.section + .section { padding-top: var(--MI-pageGap); border-top: var(--MI-divider); }
.account { display: flex; align-items: center; gap: var(--MI-margin); }
.avatar { flex-shrink: 0; width: 56px; height: 56px; }
.identity { flex: 1; display: grid; gap: 4px; min-width: 0; overflow-wrap: anywhere; }
.identity h2 { font-size: 1.15em; }
.username, .registered { color: var(--MI_THEME-fgTransparentWeak); font-size: .85em; line-height: 1.5; }
.profileLink { flex-shrink: 0; color: var(--MI_THEME-accent); font-size: .85em; }
.metrics { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: var(--MI-cardGap); margin: var(--MI-margin) 0 0; }
.metric { min-width: 0; padding: var(--MI-cardPadding); background: var(--MI_THEME-panelHighlight); }
.root dt { color: var(--MI_THEME-fgTransparentWeak); font-size: .85em; line-height: 1.5; }
.root dd { margin: 6px 0 0; font-variant-numeric: tabular-nums; overflow-wrap: anywhere; }
.metrics dd { color: var(--MI_THEME-fgHighlighted); font-size: 1.5em; line-height: 1.4; font-weight: 600; }
.heading { display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: var(--MI-marginHalf); }
.period { color: var(--MI_THEME-fgTransparentWeak); font-size: .85em; }
.chartCard { min-width: 0; background: var(--MI_THEME-panelHighlight); }
.chart { height: 260px; margin-top: var(--MI-marginHalf); }
.chartState { display: grid; height: 100%; place-items: center; color: var(--MI_THEME-fgTransparentWeak); font-size: .85em; }
.root .activity { padding-bottom: 0; margin-top: var(--MI-marginHalf); }
.errorNotice { display: flex; align-items: center; flex-wrap: wrap; gap: var(--MI-marginHalf); padding: 12px var(--MI-cardPadding); border-radius: var(--MI-cardRadius); background: var(--MI_THEME-infoWarnBg); color: var(--MI_THEME-infoWarnFg); font-size: .85em; }
.root a:focus-visible { outline: 2px solid var(--MI_THEME-focus); outline-offset: 3px; }

@container (max-width: 600px) {
	.metrics { grid-template-columns: repeat(2, minmax(0, 1fr)); }
}

@container (max-width: 400px) {
	.account { display: grid; grid-template-columns: 48px minmax(0, 1fr); }
	.avatar { width: 48px; height: 48px; }
	.profileLink { grid-column: 2; justify-self: start; }
}
</style>

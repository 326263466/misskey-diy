<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<div :class="$style.root">
	<div :class="$style.toolbar">
		<div :class="$style.ranges" role="group" :aria-label="i18n.ts.statistics">
			<button v-for="item in metrics" :key="item.key" type="button" class="_button" :class="$style.range" :aria-pressed="metric === item.key" @click="metric = item.key">{{ item.label }}</button>
		</div>
		<div :class="$style.ranges" role="group" :aria-label="i18n.ts.filter">
			<button v-for="days in dayRanges" :key="days" type="button" class="_button" :class="$style.range" :aria-pressed="visibleDays === days" @click="visibleDays = days">{{ i18n.tsx.recentNDays({ n: days }) }}</button>
		</div>
	</div>
	<MkError v-if="failed && seriesData == null" @retry="load"/>
	<MkLoading v-else-if="seriesData == null"/>
	<div v-else :class="$style.chart">
		<p v-if="failed" role="alert" :class="$style.error">{{ i18n.ts._dashboard.refreshFailed }}</p>
		<MkEChart :option="option" :ariaLabel="activeMetricLabel"/>
	</div>
</div>
</template>

<script lang="ts" setup>
import { computed, onBeforeUnmount, ref, shallowRef, watch } from 'vue';
import MkEChart from '@/components/MkEChart.vue';
import { misskeyApiGet } from '@/utility/misskey-api.js';
import { areaGradient, chartGrid, recentDays, useChartColors } from '@/utility/echarts.js';
import { formatChartDate } from '@/utility/chart-date.js';
import bytes from '@/filters/bytes.js';
import { i18n } from '@/i18n.js';

type MetricKey = 'notes' | 'users' | 'storage' | 'federation';
type MetricPayload =
	| { kind: 'notes'; normal: number[]; reply: number[]; renote: number[] }
	| { kind: 'users'; inc: number[]; dec: number[] }
	| { kind: 'storage'; incSize: number[] }
	| { kind: 'federation'; inbox: number[]; delivered: number[]; failed: number[] };

const chartLimit = 30;
const dayRanges = [7, chartLimit];
const props = defineProps<{ refreshKey?: number; federationEnabled?: boolean }>();
const chartColors = useChartColors();
const metric = ref<MetricKey>('notes');
const visibleDays = ref(30);
const cache = shallowRef<Partial<Record<MetricKey, MetricPayload>>>({});
const dates = shallowRef<string[]>([]);
const failed = ref(false);
let controller: AbortController | null = null;

const metrics = computed(() => [
	{ key: 'notes' as const, label: i18n.ts.notes },
	{ key: 'users' as const, label: i18n.ts.users },
	{ key: 'storage' as const, label: i18n.ts.drive },
	...(props.federationEnabled ? [{ key: 'federation' as const, label: i18n.ts.federation }] : []),
]);
const activeMetricLabel = computed(() => metrics.value.find(item => item.key === metric.value)?.label ?? i18n.ts.notes);
const seriesData = computed(() => cache.value[metric.value] ?? null);

function sliceRecent(list: number[]) {
	return list.slice(0, visibleDays.value).reverse();
}

const option = computed(() => {
	const colors = chartColors.value;
	const data = seriesData.value;
	const xLabels = dates.value.slice(-visibleDays.value);
	if (!data) return {};
	if (data.kind === 'notes') {
		return {
			grid: { ...chartGrid, top: 34 },
			legend: { top: 0, right: 0, itemWidth: 10, itemHeight: 10 },
			tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' } },
			xAxis: { type: 'category', data: xLabels, axisLabel: { hideOverlap: true } },
			yAxis: { type: 'value', minInterval: 1, splitNumber: 4, splitLine: { lineStyle: { type: 'solid' } } },
			series: [
				{ type: 'bar', stack: 'notes', name: i18n.ts._chartSeries.notesNormal, data: sliceRecent(data.normal), barMaxWidth: 18, itemStyle: { color: colors.accent } },
				{ type: 'bar', stack: 'notes', name: i18n.ts.replies, data: sliceRecent(data.reply), barMaxWidth: 18, itemStyle: { color: colors.secondary } },
				{ type: 'bar', stack: 'notes', name: i18n.ts.renotes, data: sliceRecent(data.renote), barMaxWidth: 18, itemStyle: { color: colors.palette[2], borderRadius: [3, 3, 0, 0] } },
			],
		};
	}
	if (data.kind === 'users') {
		return {
			grid: { ...chartGrid, top: 34 },
			legend: { top: 0, right: 0, itemWidth: 10, itemHeight: 10 },
			tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' } },
			xAxis: { type: 'category', data: xLabels, axisLabel: { hideOverlap: true } },
			yAxis: { type: 'value', minInterval: 1, splitNumber: 4, splitLine: { lineStyle: { type: 'solid' } } },
			series: [
				{ type: 'bar', stack: 'users', name: i18n.ts._chartSeries.localInc, data: sliceRecent(data.inc), barMaxWidth: 18, itemStyle: { color: colors.accent, borderRadius: [3, 3, 0, 0] } },
				{ type: 'bar', stack: 'users', name: i18n.ts._chartSeries.localDec, data: sliceRecent(data.dec).map(v => -v), barMaxWidth: 18, itemStyle: { color: colors.error, borderRadius: [0, 0, 3, 3] } },
			],
		};
	}
	if (data.kind === 'storage') {
		return {
			grid: { ...chartGrid, top: 24 },
			tooltip: { trigger: 'axis', valueFormatter: (v: unknown) => bytes(Number(v), 1) },
			xAxis: { type: 'category', boundaryGap: false, data: xLabels, axisLabel: { hideOverlap: true } },
			yAxis: { type: 'value', splitNumber: 4, axisLabel: { formatter: (v: number) => bytes(v, 0) }, splitLine: { lineStyle: { type: 'solid' } } },
			series: [{
				type: 'line',
				smooth: 0.3,
				showSymbol: false,
				name: i18n.ts._chartSeries.localInc,
				data: sliceRecent(data.incSize),
				lineStyle: { width: 2, color: colors.accent },
				itemStyle: { color: colors.accent },
				areaStyle: { color: areaGradient(colors.accent, 0.22) },
			}],
		};
	}
	return {
		grid: { ...chartGrid, top: 34 },
		legend: { top: 0, right: 0, itemWidth: 12, itemHeight: 8 },
		tooltip: { trigger: 'axis' },
		xAxis: { type: 'category', boundaryGap: false, data: xLabels, axisLabel: { hideOverlap: true } },
		yAxis: { type: 'value', minInterval: 1, splitNumber: 4, splitLine: { lineStyle: { type: 'solid' } } },
		series: [
			{ type: 'line', smooth: 0.3, showSymbol: false, name: i18n.ts._dashboard.apIn, data: sliceRecent(data.inbox), lineStyle: { width: 2, color: colors.accent }, itemStyle: { color: colors.accent } },
			{ type: 'line', smooth: 0.3, showSymbol: false, name: i18n.ts._dashboard.apOutSucceeded, data: sliceRecent(data.delivered), lineStyle: { width: 2, color: colors.secondary }, itemStyle: { color: colors.secondary } },
			{ type: 'line', smooth: 0.3, showSymbol: false, name: i18n.ts._dashboard.apOutFailed, data: sliceRecent(data.failed), lineStyle: { width: 2, type: 'dashed', color: colors.error }, itemStyle: { color: colors.error } },
		],
	};
});

async function load(force = false) {
	const target = metric.value;
	if (!force && cache.value[target] != null) return;
	controller?.abort();
	const current = new AbortController();
	controller = current;
	const now = new Date();
	const offset = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()) - 1;
	const days = recentDays(chartLimit, new Date(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())).map(date => formatChartDate(date.getTime()));
	const signal = AbortSignal.any([current.signal, AbortSignal.timeout(20_000)]);
	try {
		let payload: MetricPayload;
		if (target === 'notes') {
			const raw = await misskeyApiGet('charts/notes', { limit: chartLimit, span: 'day', offset }, signal);
			payload = { kind: 'notes', normal: raw.local.diffs.normal, reply: raw.local.diffs.reply, renote: raw.local.diffs.renote };
		} else if (target === 'users') {
			const raw = await misskeyApiGet('charts/users', { limit: chartLimit, span: 'day', offset }, signal);
			payload = { kind: 'users', inc: raw.local.inc, dec: raw.local.dec };
		} else if (target === 'storage') {
			const raw = await misskeyApiGet('charts/drive', { limit: chartLimit, span: 'day', offset }, signal);
			payload = { kind: 'storage', incSize: raw.local.incSize };
		} else {
			const raw = await misskeyApiGet('charts/ap-request', { limit: chartLimit, span: 'day', offset }, signal);
			payload = { kind: 'federation', inbox: raw.inboxReceived, delivered: raw.deliverSucceeded, failed: raw.deliverFailed };
		}
		if (current.signal.aborted) return;
		cache.value = { ...cache.value, [target]: payload };
		dates.value = days;
		failed.value = false;
	} catch {
		if (!current.signal.aborted) failed.value = true;
	}
}

watch(() => props.refreshKey, () => {
	cache.value = {};
	void load(true);
}, { immediate: true });
watch(metric, () => { void load(false); });
onBeforeUnmount(() => controller?.abort());
</script>

<style lang="scss" module>
.root {
	display: flex;
	flex: 1;
	flex-direction: column;
	gap: 8px;
	min-width: 0;
}

.toolbar {
	display: flex;
	flex-wrap: wrap;
	align-items: center;
	justify-content: space-between;
	gap: 8px;
}

.ranges {
	display: inline-flex;
	flex-wrap: wrap;
	gap: 2px;
	max-width: 100%;
	padding: 2px;
	border: var(--MI-divider);
	border-radius: var(--MI-radius);
	background: var(--MI_THEME-bg);
}

.range {
	flex: 1 1 auto;
	min-height: 28px;
	padding: 3px 10px;
	border-radius: max(2px, calc(var(--MI-radius) - 2px));
	color: var(--MI_THEME-fgTransparentWeak);
	font-size: .85em;
	font-weight: 600;

	&:hover { color: var(--MI_THEME-fgHighlighted); }
	&[aria-pressed="true"] {
		background: var(--MI_THEME-panel);
		box-shadow: inset 0 0 0 var(--MI-dividerWidth) var(--MI-dividerColor);
		color: color-mix(in srgb, var(--MI_THEME-accent) 60%, var(--MI_THEME-fgHighlighted));
	}
	&:focus-visible { outline: 2px solid var(--MI_THEME-accent); outline-offset: -2px; }
}

.chart {
	height: 320px;
}

.error {
	margin: 0 0 6px;
	color: var(--MI_THEME-error);
	font-size: .85em;
}
</style>

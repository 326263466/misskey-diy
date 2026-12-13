<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<div :class="$style.root">
	<MkError v-if="failed && raw == null" @retry="load"/>
	<MkLoading v-else-if="raw == null"/>
	<template v-else>
		<p v-if="failed" role="alert" :class="$style.error">{{ i18n.ts._dashboard.refreshFailed }}</p>
		<div :class="$style.toolbar">
			<ul :class="$style.keys">
				<li><span aria-hidden="true" :class="$style.key" :style="{ color: chartColors.accent }"></span>{{ i18n.ts._dashboard.read }}</li>
				<li><span aria-hidden="true" :class="[$style.key, $style.dashed]" :style="{ color: chartColors.secondary }"></span>{{ i18n.ts._dashboard.write }}</li>
			</ul>
			<div :class="$style.ranges" role="group" :aria-label="i18n.ts.filter">
				<button v-for="days in dayRanges" :key="days" type="button" class="_button" :class="$style.range" :aria-pressed="visibleDays === days" @click="visibleDays = days">{{ i18n.tsx.recentNDays({ n: days }) }}</button>
			</div>
		</div>
		<div :class="$style.chart">
			<MkEChart :option="option" :ariaLabel="i18n.ts._charts.activeUsers"/>
		</div>
	</template>
</div>
</template>

<script lang="ts" setup>
import { computed, onBeforeUnmount, ref, shallowRef, watch } from 'vue';
import MkEChart from '@/components/MkEChart.vue';
import { misskeyApi } from '@/utility/misskey-api.js';
import { areaGradient, chartGrid, recentDays, useChartColors } from '@/utility/echarts.js';
import { formatChartDate } from '@/utility/chart-date.js';
import { i18n } from '@/i18n.js';

const chartLimit = 30;
const dayRanges = [7, chartLimit];
const props = defineProps<{ refreshKey?: number }>();
const chartColors = useChartColors();
const visibleDays = defineModel<number>('days', { default: 30 });
const raw = shallowRef<{ read: number[]; write: number[] } | null>(null);
const dates = shallowRef<string[]>([]);
const failed = ref(false);
let controller: AbortController | null = null;

const option = computed(() => {
	const colors = chartColors.value;
	// 接口按天倒序返回，图表从早到晚画。
	const line = (name: string, values: number[], color: string, stroke: 'solid' | 'dashed') => ({
		type: 'line', name, smooth: 0.3, data: values.slice(0, visibleDays.value).reverse(),
		showSymbol: false, symbolSize: 6,
		lineStyle: { width: 2, type: stroke, color }, itemStyle: { color },
		areaStyle: stroke === 'solid' ? { color: areaGradient(color, 0.2) } : undefined,
	});
	return {
		grid: chartGrid,
		tooltip: { trigger: 'axis', valueFormatter: (value: unknown) => i18n.tsx._dashboard.peopleCount({ n: Number(value) }) },
		xAxis: { type: 'category', boundaryGap: false, data: dates.value.slice(-visibleDays.value), axisLabel: { hideOverlap: true } },
		yAxis: { type: 'value', minInterval: 1, splitNumber: 4, splitLine: { lineStyle: { type: 'solid' } } },
		series: raw.value == null ? [] : [
			line(i18n.ts._dashboard.read, raw.value.read, colors.accent, 'solid'),
			line(i18n.ts._dashboard.write, raw.value.write, colors.secondary, 'dashed'),
		],
	};
});

async function load() {
	controller?.abort();
	const current = new AbortController();
	controller = current;
	const now = new Date();
	const offset = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()) - 1;
	// 日期基准固定在请求发起时；跨 UTC 午夜也不会把数据配到下一天。
	const days = recentDays(chartLimit, new Date(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())).map(date => formatChartDate(date.getTime()));
	try {
		const result = await misskeyApi('charts/active-users', { limit: chartLimit, span: 'day', offset }, undefined, AbortSignal.any([current.signal, AbortSignal.timeout(20_000)]));
		if (current.signal.aborted) return;
		raw.value = result;
		dates.value = days;
		failed.value = false;
	} catch {
		if (!current.signal.aborted) failed.value = true;
	}
}

watch(() => props.refreshKey, () => { void load(); }, { immediate: true });
onBeforeUnmount(() => controller?.abort());
</script>

<style lang="scss" module>
.root {
	display: flex;
	flex: 1;
	flex-direction: column;
	gap: 8px;
	min-width: 0;
	min-height: 210px;
}

.toolbar {
	display: flex;
	flex-wrap: wrap;
	align-items: center;
	justify-content: space-between;
	gap: 8px 16px;
}

.keys {
	display: flex;
	flex-wrap: wrap;
	gap: 6px 16px;
	margin: 0;
	padding: 0;
	list-style: none;
	color: var(--MI_THEME-fgTransparentWeak);
	font-size: 0.875em;

	> li {
		display: flex;
		align-items: center;
		gap: 6px;
	}
}

.key {
	width: 18px;
	border-block-start: 3px solid currentColor;

	&.dashed { border-block-start-style: dashed; }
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
	min-height: 30px;
	padding: 4px 10px;
	border-radius: max(2px, calc(var(--MI-radius) - 2px));
	color: var(--MI_THEME-fgTransparentWeak);
	font-size: .875em;
	font-weight: 600;
	overflow-wrap: anywhere;

	&:hover { color: var(--MI_THEME-fgHighlighted); }
	&[aria-pressed="true"] {
		background: var(--MI_THEME-panel);
		box-shadow: inset 0 0 0 var(--MI-dividerWidth) var(--MI-dividerColor);
		color: color-mix(in srgb, var(--MI_THEME-accent) 60%, var(--MI_THEME-fgHighlighted));
	}
	&:focus-visible { outline: 2px solid var(--MI_THEME-accent); outline-offset: -2px; }
}

.error { margin: 0; color: var(--MI_THEME-error); font-size: .8em; }

// 高度预先固定，图表绘制前后不改变布局。
.chart {
	height: 320px;
}
</style>

<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<div :class="$style.root">
	<MkError v-if="failed && raw == null" @retry="load"/>
	<MkLoading v-else-if="raw == null"/>
	<div v-else :class="$style.chart">
		<MkEChart :option="option" :ariaLabel="i18n.ts._dashboard.read"/>
	</div>
</div>
</template>

<script lang="ts" setup>
import { computed, onMounted, onUnmounted, ref, shallowRef } from 'vue';
import MkEChart from '@/components/MkEChart.vue';
import { misskeyApi } from '@/utility/misskey-api.js';
import { chartColors, chartGrid, recentDays } from '@/utility/echarts.js';
import { formatChartDate } from '@/utility/chart-date.js';
import { dateOnly } from '@/filters/date.js';
import number from '@/filters/number.js';
import { i18n } from '@/i18n.js';

// 访客看到的是最近一个月每天的活跃人数，数据少时柱状比折线更直观。
const chartLimit = 30;
const raw = shallowRef<number[] | null>(null);
const days = shallowRef<Date[]>([]);
const failed = ref(false);
let disposed = false;
let controller: AbortController | null = null;

const option = computed(() => {
	const c = chartColors.value;
	return {
		grid: { ...chartGrid, top: 8 },
		tooltip: {
			trigger: 'axis', axisPointer: { type: 'shadow' },
			formatter: (params: { dataIndex: number; marker: string; seriesName: string; value: number }[]) => {
				const item = params[0];
				if (item == null) return '';
				return `<div style="margin-bottom:4px;opacity:.7">${dateOnly(days.value[item.dataIndex])}</div>${item.marker}${item.seriesName}: <b>${number(item.value)}</b>`;
			},
		},
		xAxis: { type: 'category', data: days.value.map(day => formatChartDate(day.getTime())), axisLabel: { hideOverlap: true } },
		yAxis: { type: 'value', minInterval: 1 },
		series: [{
			type: 'bar', name: i18n.ts._dashboard.read, data: (raw.value ?? []).slice(0, chartLimit).reverse(),
			barMaxWidth: 12, itemStyle: { color: c.accent, borderRadius: [3, 3, 0, 0] },
		}],
	};
});

async function load() {
	controller?.abort();
	const current = new AbortController();
	controller = current;
	const now = new Date();
	const offset = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()) - 1;
	// 接口按 UTC 日分桶，重建同名本地日历日期，并随成功取得的数据一起更新。
	const dates = recentDays(chartLimit, new Date(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
	failed.value = false;
	try {
		const result = await misskeyApi('charts/active-users', { limit: chartLimit, span: 'day', offset }, undefined, AbortSignal.any([current.signal, AbortSignal.timeout(20_000)]));
		if (disposed || current.signal.aborted) return;
		raw.value = result.read;
		days.value = dates;
	} catch {
		if (!disposed && !current.signal.aborted) failed.value = true;
	}
}

onMounted(() => { void load(); });

onUnmounted(() => {
	disposed = true;
	controller?.abort();
});
</script>

<style lang="scss" module>
.root {
	padding: 20px;
}

// 高度按比例预留，加载前后不改变布局。
.chart {
	aspect-ratio: 2.5;
}
</style>

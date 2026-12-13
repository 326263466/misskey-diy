<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<div :class="$style.root">
	<MkEChart v-if="cohorts != null" :option="option" :ariaLabel="i18n.ts._dashboard.retentionRate"/>
</div>
</template>

<script lang="ts" setup>
import { computed, onMounted, onUnmounted, shallowRef } from 'vue';
import { dateOnlyFormat } from '@@/js/intl-const.js';
import MkEChart from '@/components/MkEChart.vue';
import { misskeyApi } from '@/utility/misskey-api.js';
import { chartGrid, useChartColors } from '@/utility/echarts.js';
import { i18n } from '@/i18n.js';

type Cohort = { date: number; label: string; rates: (number | null)[] };

const cohorts = shallowRef<Cohort[] | null>(null);
const chartColors = useChartColors();
let disposed = false;
const dateFormat = new Intl.DateTimeFormat(dateOnlyFormat.resolvedOptions().locale, { year: 'numeric', month: 'numeric', day: 'numeric', timeZone: 'UTC' });

const toDate = (ymd: string) => {
	const [y, m, d] = ymd.split('-').map(x => parseInt(x, 10));
	return Date.UTC(y, m - 1, d);
};

// 每条线是一批注册日的用户：越新的批次颜色越深，便于比较留存是否在改善。
const option = computed(() => {
	const c = chartColors.value;
	const list = cohorts.value ?? [];
	const days = Math.max(0, ...list.map(item => item.rates.length));
	return {
		grid: { ...chartGrid, top: 24, bottom: 24 },
		tooltip: {
			trigger: 'axis',
			formatter: (params: { dataIndex: number; seriesIndex: number; marker: string; seriesName: string; value: number | null }[]) => {
				const rows = params.flatMap(item => {
					if (item.value == null) return [];
					const date = dateFormat.format(list[item.seriesIndex].date + item.dataIndex * 86400000);
					return [`<div style="display:flex;gap:16px;justify-content:space-between"><span>${item.marker}${item.seriesName} · ${date}</span><b>${Math.round(item.value)}%</b></div>`];
				});
				return `<div style="margin-bottom:4px;opacity:.7">${i18n.tsx._dashboard.nDaysLater({ n: params[0]?.dataIndex ?? 0 })}</div>${rows.join('')}`;
			},
		},
		xAxis: {
			type: 'category', boundaryGap: false, data: Array.from({ length: days }, (_, index) => index),
			name: i18n.ts._dashboard.daysLater, nameLocation: 'middle', nameGap: 24, nameTextStyle: { color: c.weak, fontSize: 11 },
		},
		yAxis: {
			type: 'value', min: 0, max: 100,
			name: i18n.ts._dashboard.retentionRateAxis, nameTextStyle: { color: c.weak, fontSize: 11, align: 'left' },
			axisLabel: { formatter: (value: number) => `${value}%` },
		},
		series: list.map((item, index) => {
			const color = c.fade(c.accent, Math.max(0.15, 1 - index / Math.max(1, list.length)));
			return {
				type: 'line', name: item.label, data: item.rates,
				connectNulls: false, showSymbol: true, showAllSymbol: true, symbolSize: 6,
				lineStyle: { width: 2, color }, itemStyle: { color },
				emphasis: { focus: 'series' },
			};
		}),
	};
});

onMounted(async () => {
	const raw = await misskeyApi('retention', {});
	if (disposed) return;
	cohorts.value = raw.map(record => {
		const date = toDate(record.dateKey);
		const retained = Object.entries(record.data)
			.map(([key, count]) => ({ day: (toDate(key) - date) / 86400000, count }))
			.filter(item => Number.isInteger(item.day) && item.day > 0);
		// 缺失日期保留空值，不能将漏跑的统计当作 0% 或压缩成前一天。
		const rates = Array<number | null>(Math.max(0, ...retained.map(item => item.day)) + 1).fill(null);
		if (record.users > 0) {
			rates[0] = 100;
			for (const item of retained) rates[item.day] = (item.count / record.users) * 100;
		}
		return { date, label: dateFormat.format(date), rates };
	});
});

onUnmounted(() => {
	disposed = true;
});
</script>

<style lang="scss" module>
// 高度按比例预留，加载前后不改变布局。
.root {
	aspect-ratio: 2.5;
	min-height: 200px;
}
</style>

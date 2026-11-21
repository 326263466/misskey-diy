<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<div class="_panel" :class="$style.root" :aria-busy="loading || (series == null && !failed)">
	<!-- 高度按 3:1 预留，加载前后不改变布局。 -->
	<div :class="$style.chart">
		<div v-if="series == null" :class="$style.state" role="status">
			<template v-if="failed"><p>{{ i18n.ts.unavailable }}</p><MkButton small :disabled="loading" @click="emit('retry')">{{ i18n.ts.retry }}</MkButton></template>
			<MkLoading v-else/>
		</div>
		<MkEChart v-else :option="option" :ariaLabel="series.map(item => item.name).join('，')"/>
	</div>
	<div v-if="failed && series != null" role="alert" :class="$style.refreshError"><span>{{ i18n.ts._dashboard.refreshFailed }}</span><MkButton small :disabled="loading" @click="emit('retry')">{{ i18n.ts.retry }}</MkButton></div>
</div>
</template>

<script lang="ts" setup>
import { computed } from 'vue';
import MkButton from '@/components/MkButton.vue';
import MkEChart from '@/components/MkEChart.vue';
import { chartColors, chartGrid, recentDays } from '@/utility/echarts.js';
import { formatChartDate } from '@/utility/chart-date.js';
import { dateOnly } from '@/filters/date.js';
import number from '@/filters/number.js';
import { i18n } from '@/i18n.js';

export type ActivityBarSeries = {
	name: string;
	/** 接口返回的原始数组，最新的在前。 */
	data: number[];
	/** 分类配色序号，0 为主题色。 */
	color: number;
	type?: 'bar' | 'line';
	/** 同组的柱子叠在一起。 */
	stack?: string;
	/** 同一颜色的次要部分（如远程、未登录）用浅色显示。 */
	light?: boolean;
};

const props = withDefaults(defineProps<{
	series: ActivityBarSeries[] | null;
	days: number;
	asOf?: Date;
	loading?: boolean;
	failed?: boolean;
}>(), {
	asOf: () => new Date(),
	loading: false,
	failed: false,
});

const emit = defineEmits<{
	(ev: 'retry'): void;
}>();

const dates = computed(() => {
	// 日期基准与成功取得的数据一起更新，刷新失败时继续显示原来的日期。
	const now = props.asOf;
	return recentDays(props.days, new Date(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
});

// 只有同一指标的互斥组成才堆叠；独立事件用分组柱，存量用折线。
const option = computed(() => {
	const c = chartColors.value;
	const list = props.series ?? [];
	const last = new Map(list.filter(item => item.stack != null).map(item => [item.stack, item.name]));
	return {
		grid: { ...chartGrid, top: 8, bottom: 32 },
		legend: { type: 'scroll', bottom: 0 },
		tooltip: {
			trigger: 'axis', axisPointer: { type: list.every(item => item.type === 'line') ? 'line' : 'shadow' },
			formatter: (params: { dataIndex: number; marker: string; seriesName: string; value: number }[]) => {
				const day = dates.value[params[0]?.dataIndex ?? 0];
				const rows = params.map(item => `<div style="display:flex;gap:16px;justify-content:space-between"><span>${item.marker}${item.seriesName}</span><b>${number(item.value)}</b></div>`);
				return `<div style="margin-bottom:4px;opacity:.7">${day ? dateOnly(day) : ''}</div>${rows.join('')}`;
			},
		},
		xAxis: { type: 'category', data: dates.value.map(day => formatChartDate(day.getTime())), boundaryGap: list.some(item => item.type !== 'line'), axisLabel: { hideOverlap: true } },
		yAxis: { type: 'value', minInterval: 1 },
		series: list.map(item => {
			const base = item.color === 0 ? c.accent : c.series(item.color);
			const color = item.light ? c.fade(base, 0.45) : base;
			return {
				type: item.type ?? 'bar', name: item.name, stack: item.stack,
				data: item.data.slice(0, props.days).reverse(),
				emphasis: { focus: 'series' },
				...(item.type === 'line' ? { step: 'end', showSymbol: false, lineStyle: { width: 2, color } } : { barMaxWidth: 14 }),
				// 只给每组最上面一段加圆角。
				itemStyle: { color, borderRadius: item.stack == null || last.get(item.stack) === item.name ? [2, 2, 0, 0] : 0 },
			};
		}),
	};
});
</script>

<style lang="scss" module>
.root {
	padding: 8px;
}

.chart {
	position: relative;
	aspect-ratio: 3 / 1;
	min-height: 200px;
}

.state {
	position: absolute;
	inset: 0;
	display: grid;
	place-content: center;
	justify-items: center;
	gap: var(--MI-margin);
	color: var(--MI_THEME-fgTransparentWeak);
}

.state p { margin: 0; }
.refreshError { display: flex; align-items: center; justify-content: center; flex-wrap: wrap; gap: var(--MI-marginHalf); color: var(--MI_THEME-error); font-size: .85em; }
</style>

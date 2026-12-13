<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<div ref="rootEl">
	<MkLoading v-if="rows == null"/>
	<div v-else :class="$style.canvas" :style="{ height: `${rows.length * 26 + 40}px` }">
		<MkEChart :option="option" :ariaLabel="i18n.ts._dashboard.retentionRate"/>
	</div>
</div>
</template>

<script lang="ts" setup>
import { computed, onMounted, onUnmounted, ref, shallowRef, useTemplateRef } from 'vue';
import { dateOnlyFormat } from '@@/js/intl-const.js';
import MkEChart from '@/components/MkEChart.vue';
import { misskeyApi } from '@/utility/misskey-api.js';
import { useChartColors } from '@/utility/echarts.js';
import { i18n } from '@/i18n.js';

type Row = { date: number; users: number; retained: { date: number; day: number; count: number }[] };

const rootEl = useTemplateRef('rootEl');
const chartColors = useChartColors();
const rows = shallowRef<Row[] | null>(null);
const maxDays = ref(7);
let disposed = false;
const locale = dateOnlyFormat.resolvedOptions().locale;
const dateFormat = new Intl.DateTimeFormat(locale, { year: 'numeric', month: 'numeric', day: 'numeric', timeZone: 'UTC' });
const dayFormat = new Intl.DateTimeFormat(locale, { month: 'numeric', day: 'numeric', timeZone: 'UTC' });
const toDate = (ymd: string) => {
	const [y, m, d] = ymd.split('-').map(x => parseInt(x, 10));
	return Date.UTC(y, m - 1, d);
};

// 每行是一批注册日的用户，第 n 列是注册后第 n 天仍活跃的比例；格子越深留存越高。
const option = computed(() => {
	const c = chartColors.value;
	const list = rows.value ?? [];
	const data = list.flatMap((row, y) => row.users > 0 ? row.retained
		.filter(item => item.day <= maxDays.value)
		.map(item => ({ value: [item.day - 1, y, item.count / row.users], count: item.count, row, day: item.day, date: item.date })) : []);
	return {
		grid: { left: 4, right: 4, top: 24, bottom: 4, outerBoundsMode: 'same', outerBoundsContain: 'axisLabel' },
		tooltip: {
			trigger: 'item',
			formatter: ({ data: d }: { data: (typeof data)[number] }) => {
				const rate = `${Math.round(d.value[2] * 100)}%`;
				return `${dateFormat.format(d.date)}<br>${i18n.tsx._dashboard.nDaysLater({ n: d.day })}<br>${i18n.ts._dashboard.retained}: <b>${d.count}</b> (${rate})`;
			},
		},
		xAxis: {
			type: 'category', position: 'top', name: i18n.ts._dashboard.daysLater, nameLocation: 'middle', nameGap: 20,
			nameTextStyle: { color: c.weak, fontSize: 11 },
			data: Array.from({ length: maxDays.value }, (_, index) => index + 1),
			axisLine: { show: false }, axisTick: { show: false }, splitLine: { show: false },
			axisLabel: { color: c.weak, fontSize: 11 },
		},
		yAxis: {
			type: 'category', inverse: true, data: list.map(row => dayFormat.format(row.date)),
			axisLine: { show: false }, axisTick: { show: false }, splitLine: { show: false },
			axisLabel: { color: c.weak, fontSize: 11 },
		},
		visualMap: {
			show: false, type: 'continuous', dimension: 2, min: 0, max: 1,
			inRange: { color: [c.fade(c.accent, 0.08), c.accent] },
		},
		series: [{
			type: 'heatmap', data,
			itemStyle: { borderColor: c.panel, borderWidth: 3, borderRadius: 4 },
			emphasis: { itemStyle: { borderColor: c.fg, borderWidth: 1 } },
		}],
	};
});

onMounted(async () => {
	const width = rootEl.value?.offsetWidth ?? 0;
	maxDays.value = width > 600 ? 10 : width < 400 ? 5 : 7;
	const raw = await misskeyApi('retention', {});
	if (disposed) return;
	rows.value = raw.slice(0, maxDays.value + 1).map(record => {
		const date = toDate(record.dateKey);
		const retained = Object.entries(record.data)
			.map(([key, count]) => ({ date: toDate(key), day: (toDate(key) - date) / 86400000, count }))
			.filter(item => Number.isInteger(item.day) && item.day > 0)
			.sort((a, b) => a.day - b.day);
		return { date, users: record.users, retained };
	});
});

onUnmounted(() => {
	disposed = true;
});
</script>

<style lang="scss" module>
.canvas {
	min-width: 0;
}
</style>

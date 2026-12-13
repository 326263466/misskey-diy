<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<div :class="$style.root">
	<MkError v-if="failed && items == null" @retry="load"/>
	<MkLoading v-else-if="items == null"/>
	<div v-else-if="total > 0" :class="$style.body">
		<div :class="$style.donut">
			<MkEChart :option="option" :ariaLabel="i18n.ts._dashboard.contentDistribution"/>
			<div :class="$style.center">
				<strong><XNumber :value="total"/></strong>
				<span>{{ i18n.ts._dashboard.last30Days }}</span>
			</div>
		</div>
		<dl :class="$style.legend">
			<div v-for="item in items" :key="item.key">
				<dt><span :style="{ background: item.color }"></span>{{ item.name }}</dt>
				<dd>
					<strong>{{ number(item.value) }}</strong>
					<span>{{ percentFormat.format(item.value / total) }}</span>
				</dd>
			</div>
		</dl>
	</div>
	<div v-else :class="$style.empty">{{ i18n.ts.nothing }}</div>
</div>
</template>

<script lang="ts" setup>
import { computed, onBeforeUnmount, ref, shallowRef, watch } from 'vue';
import { numberFormat } from '@@/js/intl-const.js';
import MkEChart from '@/components/MkEChart.vue';
import XNumber from './overview.number.vue';
import { misskeyApiGet } from '@/utility/misskey-api.js';
import { useChartColors } from '@/utility/echarts.js';
import number from '@/filters/number.js';
import { i18n } from '@/i18n.js';

const props = defineProps<{ refreshKey?: number }>();
const chartColors = useChartColors();
const rawTotals = shallowRef<{ normal: number; reply: number; renote: number; withFile: number } | null>(null);
const failed = ref(false);
let controller: AbortController | null = null;

const percentFormat = new Intl.NumberFormat(numberFormat.resolvedOptions().locale, { style: 'percent', maximumFractionDigits: 1 });

const items = computed(() => {
	if (rawTotals.value == null) return null;
	const colors = chartColors.value;
	return [
		{ key: 'normal', name: i18n.ts._chartSeries.notesNormal, value: rawTotals.value.normal, color: colors.accent },
		{ key: 'reply', name: i18n.ts.replies, value: rawTotals.value.reply, color: colors.secondary },
		{ key: 'renote', name: i18n.ts.renotes, value: rawTotals.value.renote, color: colors.palette[2] },
		{ key: 'withFile', name: i18n.ts._chartSeries.notesWithFile, value: rawTotals.value.withFile, color: colors.palette[3] },
	];
});

const total = computed(() => (items.value ?? []).reduce((acc, item) => acc + item.value, 0));

const option = computed(() => ({
	tooltip: { trigger: 'item', formatter: '{b}<br/>{c} ({d}%)' },
	series: [{
		type: 'pie',
		radius: ['62%', '82%'],
		center: ['50%', '50%'],
		padAngle: 2,
		itemStyle: { borderRadius: 4 },
		label: { show: false },
		emphasis: { scale: true, scaleSize: 4 },
		data: (items.value ?? []).map(item => ({ name: item.name, value: item.value, itemStyle: { color: item.color } })),
	}],
}));

function sumList(list: number[] | undefined) {
	return (list ?? []).reduce((acc, val) => acc + val, 0);
}

async function load() {
	controller?.abort();
	const current = new AbortController();
	controller = current;
	const now = new Date();
	const offset = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()) - 1;
	try {
		const raw = await misskeyApiGet('charts/notes', { limit: 30, span: 'day', offset }, AbortSignal.any([current.signal, AbortSignal.timeout(20_000)]));
		if (current.signal.aborted) return;
		rawTotals.value = {
			normal: sumList(raw.local.diffs.normal),
			reply: sumList(raw.local.diffs.reply),
			renote: sumList(raw.local.diffs.renote),
			withFile: sumList(raw.local.diffs.withFile),
		};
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
	min-height: 220px;
	display: flex;
	flex-direction: column;
	justify-content: center;
}

.body {
	display: flex;
	align-items: center;
	gap: 24px;
	min-width: 0;
}

.donut {
	position: relative;
	flex: 0 0 210px;
	width: 210px;
	height: 210px;
}

.center {
	position: absolute;
	inset: 0;
	display: flex;
	flex-direction: column;
	align-items: center;
	justify-content: center;
	gap: 4px;
	pointer-events: none;
	text-align: center;

	> strong {
		color: var(--MI_THEME-fgHighlighted);
		font-size: 1.75em;
		font-weight: 700;
		line-height: 1.2;
	}

	> span {
		color: var(--MI_THEME-fgTransparentWeak);
		font-size: .85em;
	}
}

.legend {
	display: flex;
	flex: 1;
	flex-direction: column;
	gap: 14px;
	min-width: 0;
	margin: 0;

	> div {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 12px;
		font-size: .92em;
	}

	dt {
		display: flex;
		align-items: center;
		gap: 8px;
		min-width: 0;
		color: var(--MI_THEME-fg);

		> span {
			flex: none;
			width: 8px;
			height: 8px;
			border-radius: 50%;
		}
	}

	dd {
		display: flex;
		align-items: baseline;
		gap: 10px;
		margin: 0;
		font-variant-numeric: tabular-nums;

		> strong {
			color: var(--MI_THEME-fgHighlighted);
			font-weight: 600;
		}

		> span {
			min-width: 44px;
			text-align: end;
			color: var(--MI_THEME-fgTransparentWeak);
			font-size: .9em;
		}
	}
}

.empty {
	display: grid;
	place-items: center;
	min-height: 200px;
	color: var(--MI_THEME-fgTransparentWeak);
	font-size: .9em;
}

@container (max-width: 440px) {
	.body { flex-direction: column; }
}
</style>

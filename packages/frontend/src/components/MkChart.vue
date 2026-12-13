<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<div :class="$style.root">
	<!-- 错误提示按内容撑开高度，图表加载前后仍按比例预留空间。 -->
	<MkError v-if="failed && chartData == null" @retry="fetchAndRender"/>
	<div v-else :class="$style.chart" :style="{ aspectRatio: String(aspectRatio ?? 2.5) }">
		<MkEChart :option="option" :ariaLabel="ariaLabel"/>
	</div>
	<div v-if="failed && chartData != null" role="alert" :class="$style.error"><span>{{ i18n.ts._dashboard.refreshFailed }}</span><MkButton small :disabled="fetching" @click="fetchAndRender">{{ i18n.ts.retry }}</MkButton></div>
	<div v-if="fetching" :class="$style.fetching">
		<MkLoading/>
	</div>
</div>
</template>

<script lang="ts">
export type ChartSrc =
	| 'federation'
	| 'ap-request'
	| 'users'
	| 'users-total'
	| 'active-users'
	| 'notes'
	| 'local-notes'
	| 'remote-notes'
	| 'notes-total'
	| 'drive'
	| 'drive-files'
	| 'instance-requests'
	| 'instance-users'
	| 'instance-users-total'
	| 'instance-notes'
	| 'instance-notes-total'
	| 'instance-ff'
	| 'instance-ff-total'
	| 'instance-drive-usage'
	| 'instance-drive-files'
	| 'instance-drive-files-total'
	| 'per-user-notes'
	| 'per-user-pv'
	| 'per-user-following'
	| 'per-user-followers'
	| 'per-user-drive';
</script>

<script lang="ts" setup>
import { computed, onMounted, onUnmounted, ref, shallowRef, watch } from 'vue';
import * as Misskey from 'misskey-js';
import { dateOnlyFormat } from '@@/js/intl-const.js';
import MkButton from '@/components/MkButton.vue';
import MkEChart from '@/components/MkEChart.vue';
import { misskeyApiGet } from '@/utility/misskey-api.js';
import { areaGradient, chartGrid, echarts, useChartColors } from '@/utility/echarts.js';
import bytes from '@/filters/bytes.js';
import number from '@/filters/number.js';
import { i18n } from '@/i18n.js';

const chartColors = useChartColors();

const props = withDefaults(defineProps<{
	src: ChartSrc;
	args?: {
		host?: string;
		user?: Misskey.entities.UserLite;
		withoutAll?: boolean;
	};
	limit?: number;
	span: 'hour' | 'day';
	detailed?: boolean;
	stacked?: boolean;
	bar?: boolean;
	aspectRatio?: number | null;
	nowForChromatic?: number;
}>(), {
	args: undefined,
	limit: 90,
	detailed: false,
	stacked: false,
	bar: false,
	aspectRatio: null,

	/**
	 * @desc Overwrites current date to fix background lines of chart.
	 * @ignore Only used for Chromatic. Don't use this for production.
	 * @see https://github.com/misskey-dev/misskey/pull/13830#issuecomment-2155886151
	 */
	nowForChromatic: undefined,
});

/** 颜色用主题语义：数字是分类配色序号（0 为主题色），其余对应成功、警告、错误等状态色。 */
type SeriesColor = number | 'warn' | 'error' | 'muted';

type ChartData = {
	series: {
		name: string;
		/** line 只画线，用于合计、净值等参考线；area 带填充，用于构成部分。 */
		type: 'line' | 'area';
		color?: SeriesColor;
		dashed?: boolean;
		hidden?: boolean;
		/** 接口返回的原始顺序：最新的在前。 */
		data: number[];
	}[];
	bytes?: boolean;
};

type ChartQuery = { limit: number; span: 'hour' | 'day'; offset: number };

const sum = (...arr: number[][]) => arr.reduce((r, a) => r.map((b, i) => a[i] + b));
const negate = (arr: number[]) => arr.map((x) => -x);
// 各数据源直接沿用接口数组，渲染时再统一配上日期。
const values = (arr: number[]) => arr;

// 数据与请求时的日期基准一起更新，跨日切换或失败时不重新标记旧数据。
const chartData = shallowRef<(ChartData & { asOf: Date; span: 'hour' | 'day'; limit: number }) | null>(null);
const fetching = ref(true);
const failed = ref(false);
let request = 0;
let disposed = false;
let controller: AbortController | null = null;

const locale = dateOnlyFormat.resolvedOptions().locale;
const shortDate = new Intl.DateTimeFormat(locale, { month: 'numeric', day: 'numeric', timeZone: 'UTC' });
const fullDate = new Intl.DateTimeFormat(locale, { year: 'numeric', month: 'numeric', day: 'numeric', timeZone: 'UTC' });
const fullTime = new Intl.DateTimeFormat(locale, { year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric', timeZone: 'UTC' });

const getDate = (ago: number) => {
	const now = chartData.value?.asOf ?? new Date();
	const y = now.getUTCFullYear();
	const m = now.getUTCMonth();
	const d = now.getUTCDate();
	const h = now.getUTCHours();

	return new Date((chartData.value?.span ?? props.span) === 'day' ? Date.UTC(y, m, d - ago) : Date.UTC(y, m, d, h - ago));
};

const ariaLabel = computed(() => chartData.value?.series.map(x => x.name).join('，') ?? '');

const formatValue = (value: number) => chartData.value?.bytes ? bytes(value * 1000, 1) : number(value);

// 按天看时横轴标日期；按小时看时零点标日期，其余标整点。
function axisLabel(value: number) {
	const time = new Date(value);
	if ((chartData.value?.span ?? props.span) === 'day' || time.getUTCHours() === 0) return shortDate.format(value);
	return `${time.getUTCHours()}:00`;
}

const option = computed(() => {
	const c = chartColors.value;
	const data = chartData.value;
	const colorOf = (color: SeriesColor | undefined, index: number) => {
		if (color === 'warn' || color === 'error') return c[color];
		if (color === 'muted') return c.weak;
		const n = color ?? index;
		return n === 0 ? c.accent : c.series(n);
	};
	const series = (data?.series ?? []).map((x, index) => {
		const color = colorOf(x.color, index);
		// 接口数据从新到旧，画图时从旧到新。
		const points = x.data.slice(0, data?.limit ?? props.limit).map((value, ago) => [getDate(ago).getTime(), value]).reverse();
		const stack = props.stacked && x.type === 'area' ? 'total' : undefined;
		if (props.bar) {
			return {
				type: 'bar', name: x.name, data: points, stack,
				barMaxWidth: 12, itemStyle: { color, borderRadius: stack ? 0 : [2, 2, 0, 0] },
				emphasis: { focus: 'series' },
			};
		}
		return {
			type: 'line', name: x.name, data: points, stack,
			showSymbol: false, symbolSize: 6,
			lineStyle: { width: 2, color, type: x.dashed ? 'dashed' : 'solid' }, itemStyle: { color },
			// 多条面积叠在一起时降低填充，避免互相遮住。
			areaStyle: x.type === 'area' ? { color: areaGradient(color, (data?.series.length ?? 0) > 3 ? 0.15 : 0.25) } : undefined,
		};
	});
	return {
		useUTC: true,
		// 详细模式底部留出图例位置。
		grid: { ...chartGrid, left: props.detailed ? 4 : 0, right: props.detailed ? 12 : 0, top: 8, bottom: props.detailed ? 32 : 0 },
		legend: props.detailed ? {
			type: 'scroll', bottom: 0,
			selected: Object.fromEntries((data?.series ?? []).map(x => [x.name, !x.hidden])),
		} : { show: false },
		tooltip: {
			trigger: 'axis',
			axisPointer: { type: props.bar ? 'shadow' : 'line' },
			formatter: (params: { axisValue: number; marker: string; seriesName: string; value: [number, number] }[]) => {
				const time = params[0]?.axisValue;
				const title = time == null ? '' : `${(data?.span ?? props.span) === 'day' ? fullDate.format(time) : fullTime.format(time)} (UTC)`;
				const rows = params.map(item => `<div style="display:flex;gap:16px;justify-content:space-between"><span>${item.marker}${echarts.format.encodeHTML(item.seriesName)}</span><b>${formatValue(item.value[1])}</b></div>`);
				return `<div style="margin-bottom:4px;opacity:.7">${title}</div>${rows.join('')}`;
			},
		},
		// 详细模式支持滚轮缩放、拖动平移，替代原来的缩放插件。
		dataZoom: props.detailed ? [{ type: 'inside', filterMode: 'none' }] : [],
		xAxis: {
			type: 'time',
			axisLabel: { show: props.detailed, hideOverlap: true, formatter: axisLabel },
			axisLine: { show: props.detailed },
			splitLine: { show: false },
		},
		yAxis: {
			type: 'value',
			minInterval: data?.bytes ? undefined : 1,
			axisLabel: { show: props.detailed, formatter: formatValue },
			splitLine: { show: props.detailed },
		},
		series,
	};
});
const fetchFederationChart = async (query: ChartQuery, signal: AbortSignal): Promise<ChartData | null> => {
	const raw = await misskeyApiGet('charts/federation', query, signal);
	return {
		series: [{
			name: i18n.ts._chartSeries.federationReceived,
			type: 'area',
			data: values(raw.inboxInstances),
			color: 0,
		}, {
			name: i18n.ts._chartSeries.federationDelivered,
			type: 'area',
			data: values(raw.deliveredInstances),
			color: 1,
		}, {
			name: i18n.ts._chartSeries.federationStalled,
			type: 'area',
			data: values(raw.stalled),
			color: 'error',
		}, {
			name: i18n.ts._chartSeries.federationPubActive,
			type: 'line',
			data: values(raw.pubActive),
			color: 2,
		}, {
			name: i18n.ts._chartSeries.federationSubActive,
			type: 'line',
			data: values(raw.subActive),
			color: 3,
		}, {
			name: i18n.ts._chartSeries.federationPubSub,
			type: 'line',
			data: values(raw.pubsub),
			dashed: true,
			color: 5,
		}, {
			name: i18n.ts._chartSeries.federationPub,
			type: 'line',
			data: values(raw.pub),
			dashed: true,
			color: 2,
		}, {
			name: i18n.ts._chartSeries.federationSub,
			type: 'line',
			data: values(raw.sub),
			dashed: true,
			color: 3,
		}],
	};
};

const fetchApRequestChart = async (query: ChartQuery, signal: AbortSignal): Promise<ChartData | null> => {
	const raw = await misskeyApiGet('charts/ap-request', query, signal);
	return {
		series: [{
			name: i18n.ts._dashboard.apIn,
			type: 'area',
			color: 0,
			data: values(raw.inboxReceived),
		}, {
			name: i18n.ts._dashboard.apOutSucceeded,
			type: 'area',
			color: 1,
			data: values(raw.deliverSucceeded),
		}, {
			name: i18n.ts._dashboard.apOutFailed,
			type: 'area',
			color: 'error',
			data: values(raw.deliverFailed),
		}],
	};
};

const fetchNotesChart = async (type: 'local' | 'remote' | 'combined', query: ChartQuery, signal: AbortSignal): Promise<ChartData | null> => {
	const raw = await misskeyApiGet('charts/notes', query, signal);
	return {
		series: [{
			name: i18n.ts.all,
			type: 'line',
			data: values(type === 'combined'
				? sum(raw.local.inc, negate(raw.local.dec), raw.remote.inc, negate(raw.remote.dec))
				: sum(raw[type].inc, negate(raw[type].dec)),
			),
			color: 'muted',
		}, {
			name: i18n.ts.renotes,
			type: 'area',
			data: values(type === 'combined'
				? sum(raw.local.diffs.renote, raw.remote.diffs.renote)
				: raw[type].diffs.renote,
			),
			color: 1,
		}, {
			name: i18n.ts.replies,
			type: 'area',
			data: values(type === 'combined'
				? sum(raw.local.diffs.reply, raw.remote.diffs.reply)
				: raw[type].diffs.reply,
			),
			color: 'warn',
		}, {
			name: i18n.ts._chartSeries.notesNormal,
			type: 'area',
			data: values(type === 'combined'
				? sum(raw.local.diffs.normal, raw.remote.diffs.normal)
				: raw[type].diffs.normal,
			),
			color: 0,
		}, {
			name: i18n.ts._chartSeries.notesWithFile,
			type: 'area',
			data: values(type === 'combined'
				? sum(raw.local.diffs.withFile, raw.remote.diffs.withFile)
				: raw[type].diffs.withFile,
			),
			color: 2,
		}],
	};
};

const fetchNotesTotalChart = async (query: ChartQuery, signal: AbortSignal): Promise<ChartData | null> => {
	const raw = await misskeyApiGet('charts/notes', query, signal);
	return {
		series: [{
			name: i18n.ts._chartSeries.combined,
			type: 'line',
			data: values(sum(raw.local.total, raw.remote.total)),
		}, {
			name: i18n.ts.local,
			type: 'area',
			data: values(raw.local.total),
		}, {
			name: i18n.ts.remote,
			type: 'area',
			data: values(raw.remote.total),
		}],
	};
};

const fetchUsersChart = async (total: boolean, query: ChartQuery, signal: AbortSignal): Promise<ChartData | null> => {
	const raw = await misskeyApiGet('charts/users', query, signal);
	return {
		series: [{
			name: i18n.ts._chartSeries.combined,
			type: 'line',
			data: values(total
				? sum(raw.local.total, raw.remote.total)
				: sum(raw.local.inc, negate(raw.local.dec), raw.remote.inc, negate(raw.remote.dec)),
			),
		}, {
			name: i18n.ts.local,
			type: 'area',
			data: values(total
				? raw.local.total
				: sum(raw.local.inc, negate(raw.local.dec)),
			),
		}, {
			name: i18n.ts.remote,
			type: 'area',
			data: values(total
				? raw.remote.total
				: sum(raw.remote.inc, negate(raw.remote.dec)),
			),
		}],
	};
};

const fetchActiveUsersChart = async (query: ChartQuery, signal: AbortSignal): Promise<ChartData | null> => {
	const raw = await misskeyApiGet('charts/active-users', query, signal);
	return {
		series: [{
			name: i18n.ts._chartSeries.activeReadWrite,
			type: 'area',
			data: values(raw.readWrite),
		}, {
			name: i18n.ts._dashboard.write,
			type: 'area',
			data: values(raw.write),
		}, {
			name: i18n.ts._dashboard.read,
			type: 'area',
			data: values(raw.read),
		}, {
			name: i18n.ts._chartSeries.activeRegisteredWithinWeek,
			type: 'area',
			data: values(raw.registeredWithinWeek),
		}, {
			name: i18n.ts._chartSeries.activeRegisteredWithinMonth,
			type: 'area',
			data: values(raw.registeredWithinMonth),
		}, {
			name: i18n.ts._chartSeries.activeRegisteredWithinYear,
			type: 'area',
			data: values(raw.registeredWithinYear),
		}, {
			name: i18n.ts._chartSeries.activeRegisteredOutsideWeek,
			type: 'area',
			data: values(raw.registeredOutsideWeek),
		}, {
			name: i18n.ts._chartSeries.activeRegisteredOutsideMonth,
			type: 'area',
			data: values(raw.registeredOutsideMonth),
		}, {
			name: i18n.ts._chartSeries.activeRegisteredOutsideYear,
			type: 'area',
			data: values(raw.registeredOutsideYear),
		}],
	};
};

const fetchDriveChart = async (query: ChartQuery, signal: AbortSignal): Promise<ChartData | null> => {
	const raw = await misskeyApiGet('charts/drive', query, signal);
	return {
		bytes: true,
		series: [{
			name: i18n.ts.all,
			type: 'line',
			dashed: true,
			data: values(
				sum(
					raw.local.incSize,
					negate(raw.local.decSize),
					raw.remote.incSize,
					negate(raw.remote.decSize),
				),
			),
		}, {
			name: i18n.ts._chartSeries.localInc,
			type: 'area',
			data: values(raw.local.incSize),
		}, {
			name: i18n.ts._chartSeries.localDec,
			type: 'area',
			data: values(negate(raw.local.decSize)),
		}, {
			name: i18n.ts._chartSeries.remoteInc,
			type: 'area',
			data: values(raw.remote.incSize),
		}, {
			name: i18n.ts._chartSeries.remoteDec,
			type: 'area',
			data: values(negate(raw.remote.decSize)),
		}],
	};
};

const fetchDriveFilesChart = async (query: ChartQuery, signal: AbortSignal): Promise<ChartData | null> => {
	const raw = await misskeyApiGet('charts/drive', query, signal);
	return {
		series: [{
			name: i18n.ts.all,
			type: 'line',
			dashed: true,
			data: values(
				sum(
					raw.local.incCount,
					negate(raw.local.decCount),
					raw.remote.incCount,
					negate(raw.remote.decCount),
				),
			),
		}, {
			name: i18n.ts._chartSeries.localInc,
			type: 'area',
			data: values(raw.local.incCount),
		}, {
			name: i18n.ts._chartSeries.localDec,
			type: 'area',
			data: values(negate(raw.local.decCount)),
		}, {
			name: i18n.ts._chartSeries.remoteInc,
			type: 'area',
			data: values(raw.remote.incCount),
		}, {
			name: i18n.ts._chartSeries.remoteDec,
			type: 'area',
			data: values(negate(raw.remote.decCount)),
		}],
	};
};

const fetchInstanceRequestsChart = async (query: ChartQuery, signal: AbortSignal): Promise<ChartData | null> => {
	const host = props.args?.host;
	if (host == null) return { series: [] };

	const raw = await misskeyApiGet('charts/instance', { host, ...query }, signal);
	return {
		series: [{
			name: i18n.ts._dashboard.apIn,
			type: 'area',
			color: 0,
			data: values(raw.requests.received),
		}, {
			name: i18n.ts._dashboard.apOutSucceeded,
			type: 'area',
			color: 1,
			data: values(raw.requests.succeeded),
		}, {
			name: i18n.ts._dashboard.apOutFailed,
			type: 'area',
			color: 'error',
			data: values(raw.requests.failed),
		}],
	};
};

const fetchInstanceUsersChart = async (total: boolean, query: ChartQuery, signal: AbortSignal): Promise<ChartData | null> => {
	const host = props.args?.host;
	if (host == null) return { series: [] };

	const raw = await misskeyApiGet('charts/instance', { host, ...query }, signal);
	return {
		series: [{
			name: i18n.ts.users,
			type: 'area',
			color: 0,
			data: values(total
				? raw.users.total
				: sum(raw.users.inc, negate(raw.users.dec)),
			),
		}],
	};
};

const fetchInstanceNotesChart = async (total: boolean, query: ChartQuery, signal: AbortSignal): Promise<ChartData | null> => {
	const host = props.args?.host;
	if (host == null) return { series: [] };

	const raw = await misskeyApiGet('charts/instance', { host, ...query }, signal);
	return {
		series: [{
			name: i18n.ts.notes,
			type: 'area',
			color: 0,
			data: values(total
				? raw.notes.total
				: sum(raw.notes.inc, negate(raw.notes.dec)),
			),
		}],
	};
};

const fetchInstanceFfChart = async (total: boolean, query: ChartQuery, signal: AbortSignal): Promise<ChartData | null> => {
	const host = props.args?.host;
	if (host == null) return { series: [] };

	const raw = await misskeyApiGet('charts/instance', { host, ...query }, signal);
	return {
		series: [{
			name: i18n.ts.instanceFollowing,
			type: 'area',
			color: 0,
			data: values(total
				? raw.following.total
				: sum(raw.following.inc, negate(raw.following.dec)),
			),
		}, {
			name: i18n.ts.instanceFollowers,
			type: 'area',
			color: 1,
			data: values(total
				? raw.followers.total
				: sum(raw.followers.inc, negate(raw.followers.dec)),
			),
		}],
	};
};

const fetchInstanceDriveUsageChart = async (query: ChartQuery, signal: AbortSignal): Promise<ChartData | null> => {
	const host = props.args?.host;
	if (host == null) return { series: [] };

	const raw = await misskeyApiGet('charts/instance', { host, ...query }, signal);
	return {
		bytes: true,
		series: [{
			name: i18n.ts._instanceCharts.cacheSize,
			type: 'area',
			color: 0,
			data: values(sum(raw.drive.incUsage, negate(raw.drive.decUsage))),
		}],
	};
};

const fetchInstanceDriveFilesChart = async (total: boolean, query: ChartQuery, signal: AbortSignal): Promise<ChartData | null> => {
	const host = props.args?.host;
	if (host == null) return { series: [] };

	const raw = await misskeyApiGet('charts/instance', { host, ...query }, signal);
	return {
		series: [{
			name: i18n.ts._chartSeries.driveFiles,
			type: 'area',
			color: 0,
			data: values(total
				? raw.drive.totalFiles
				: sum(raw.drive.incFiles, negate(raw.drive.decFiles)),
			),
		}],
	};
};

const fetchPerUserNotesChart = async (query: ChartQuery, signal: AbortSignal): Promise<ChartData | null> => {
	const userId = props.args?.user?.id;
	if (userId == null) return { series: [] };

	const raw = await misskeyApiGet('charts/user/notes', { userId, ...query }, signal);
	const all: ChartData['series'] = props.args?.withoutAll ? [] : [{
		name: i18n.ts.all,
		type: 'line',
		data: values(sum(raw.inc, negate(raw.dec))),
		color: 'muted',
	}];
	return {
		series: [...all, {
			name: i18n.ts._chartSeries.notesWithFile,
			type: 'area',
			data: values(raw.diffs.withFile),
			color: 2,
		}, {
			name: i18n.ts.renotes,
			type: 'area',
			data: values(raw.diffs.renote),
			color: 1,
		}, {
			name: i18n.ts.replies,
			type: 'area',
			data: values(raw.diffs.reply),
			color: 'warn',
		}, {
			name: i18n.ts._chartSeries.notesNormal,
			type: 'area',
			data: values(raw.diffs.normal),
			color: 0,
		}],
	};
};

const fetchPerUserPvChart = async (query: ChartQuery, signal: AbortSignal): Promise<ChartData | null> => {
	const userId = props.args?.user?.id;
	if (userId == null) return { series: [] };

	const raw = await misskeyApiGet('charts/user/pv', { userId, ...query }, signal);
	return {
		series: [{
			name: i18n.ts._chartSeries.uniquePvUser,
			type: 'area',
			data: values(raw.upv.user),
			color: 2,
		}, {
			name: i18n.ts._chartSeries.pvUser,
			type: 'area',
			data: values(raw.pv.user),
			color: 1,
		}, {
			name: i18n.ts._chartSeries.uniquePvVisitor,
			type: 'area',
			data: values(raw.upv.visitor),
			color: 'warn',
		}, {
			name: i18n.ts._chartSeries.pvVisitor,
			type: 'area',
			data: values(raw.pv.visitor),
			color: 0,
		}],
	};
};

const fetchPerUserFollowingChart = async (query: ChartQuery, signal: AbortSignal): Promise<ChartData | null> => {
	const userId = props.args?.user?.id;
	if (userId == null) return { series: [] };

	const raw = await misskeyApiGet('charts/user/following', { userId, ...query }, signal);
	return {
		series: [{
			name: i18n.ts.local,
			type: 'area',
			data: values(raw.local.followings.total),
		}, {
			name: i18n.ts.remote,
			type: 'area',
			data: values(raw.remote.followings.total),
		}],
	};
};

const fetchPerUserFollowersChart = async (query: ChartQuery, signal: AbortSignal): Promise<ChartData | null> => {
	const userId = props.args?.user?.id;
	if (userId == null) return { series: [] };

	const raw = await misskeyApiGet('charts/user/following', { userId, ...query }, signal);
	return {
		series: [{
			name: i18n.ts.local,
			type: 'area',
			data: values(raw.local.followers.total),
		}, {
			name: i18n.ts.remote,
			type: 'area',
			data: values(raw.remote.followers.total),
		}],
	};
};

const fetchPerUserDriveChart = async (query: ChartQuery, signal: AbortSignal): Promise<ChartData | null> => {
	const userId = props.args?.user?.id;
	if (userId == null) return { series: [] };

	const raw = await misskeyApiGet('charts/user/drive', { userId, ...query }, signal);
	return {
		bytes: true,
		series: [{
			name: i18n.ts._chartSeries.inc,
			type: 'area',
			data: values(raw.incSize),
		}, {
			name: i18n.ts._chartSeries.dec,
			type: 'area',
			data: values(negate(raw.decSize)),
		}],
	};
};

async function fetchData(query: ChartQuery, signal: AbortSignal): Promise<ChartData | null> {
	switch (props.src) {
		case 'federation': return fetchFederationChart(query, signal);
		case 'ap-request': return fetchApRequestChart(query, signal);
		case 'users': return fetchUsersChart(false, query, signal);
		case 'users-total': return fetchUsersChart(true, query, signal);
		case 'active-users': return fetchActiveUsersChart(query, signal);
		case 'notes': return fetchNotesChart('combined', query, signal);
		case 'local-notes': return fetchNotesChart('local', query, signal);
		case 'remote-notes': return fetchNotesChart('remote', query, signal);
		case 'notes-total': return fetchNotesTotalChart(query, signal);
		case 'drive': return fetchDriveChart(query, signal);
		case 'drive-files': return fetchDriveFilesChart(query, signal);
		case 'instance-requests': return fetchInstanceRequestsChart(query, signal);
		case 'instance-users': return fetchInstanceUsersChart(false, query, signal);
		case 'instance-users-total': return fetchInstanceUsersChart(true, query, signal);
		case 'instance-notes': return fetchInstanceNotesChart(false, query, signal);
		case 'instance-notes-total': return fetchInstanceNotesChart(true, query, signal);
		case 'instance-ff': return fetchInstanceFfChart(false, query, signal);
		case 'instance-ff-total': return fetchInstanceFfChart(true, query, signal);
		case 'instance-drive-usage': return fetchInstanceDriveUsageChart(query, signal);
		case 'instance-drive-files': return fetchInstanceDriveFilesChart(false, query, signal);
		case 'instance-drive-files-total': return fetchInstanceDriveFilesChart(true, query, signal);

		case 'per-user-notes': return fetchPerUserNotesChart(query, signal);
		case 'per-user-pv': return fetchPerUserPvChart(query, signal);
		case 'per-user-following': return fetchPerUserFollowingChart(query, signal);
		case 'per-user-followers': return fetchPerUserFollowersChart(query, signal);
		case 'per-user-drive': return fetchPerUserDriveChart(query, signal);

		default: return null;
	}
}

async function fetchAndRender() {
	const current = ++request;
	controller?.abort();
	controller = new AbortController();
	const asOf = new Date(props.nowForChromatic ?? Date.now());
	const span = props.span;
	const limit = props.limit;
	// 接口取游标的下一桶；桶起点前 1ms 同时锁定首尾日期。
	const offset = Date.UTC(asOf.getUTCFullYear(), asOf.getUTCMonth(), asOf.getUTCDate(), span === 'hour' ? asOf.getUTCHours() : 0) - 1;
	fetching.value = true;
	failed.value = false;
	try {
		const result = await fetchData({ limit, span, offset }, AbortSignal.any([controller.signal, AbortSignal.timeout(20_000)]));
		if (disposed || current !== request) return;
		chartData.value = result ? { ...result, asOf, span, limit } : null;
	} catch {
		if (!disposed && current === request) failed.value = true;
	} finally {
		if (!disposed && current === request) fetching.value = false;
	}
}

watch(() => [props.src, props.span, props.limit, props.args?.host, props.args?.user?.id, props.args?.withoutAll, props.nowForChromatic], () => { void fetchAndRender(); });

onMounted(() => {
	void fetchAndRender();
});

onUnmounted(() => {
	disposed = true;
	request++;
	controller?.abort();
});
</script>

<style lang="scss" module>
.root {
	position: relative;
}

.chart {
	width: 100%;
	min-height: 0;
}

.error {
	display: flex;
	align-items: center;
	justify-content: center;
	flex-wrap: wrap;
	gap: var(--MI-marginHalf);
	color: var(--MI_THEME-error);
	font-size: .85em;
}

.fetching {
	position: absolute;
	top: 0;
	left: 0;
	width: 100%;
	height: 100%;
	-webkit-backdrop-filter: var(--MI-blur, blur(12px));
	backdrop-filter: var(--MI-blur, blur(12px));
	display: flex;
	justify-content: center;
	align-items: center;
	cursor: wait;
}
</style>

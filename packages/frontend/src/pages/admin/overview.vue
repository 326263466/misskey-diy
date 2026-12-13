<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<PageWithHeader hideHeader :class="$style.page">
	<div :class="$style.root">
		<div v-if="configAlerts.length > 0" :class="$style.alertBanner" role="status">
			<i class="ti ti-alert-triangle" :class="$style.alertIcon" aria-hidden="true"></i>
			<div :class="$style.alertItems">
				<div v-for="alert in configAlerts" :key="alert.key" :class="$style.alertItem">
					<span>{{ alert.text }}</span>
					<MkA :to="alert.to" :class="$style.alertLink">{{ i18n.ts.configure }}</MkA>
				</div>
			</div>
		</div>
		<p v-if="hasError" role="alert" :class="$style.error">{{ i18n.ts._dashboard.refreshFailed }} <button type="button" class="_button _link" :disabled="refreshing" @click="refresh">{{ i18n.ts.retry }}</button></p>
		<XStats :class="$style.heroStats" :stats="summary" :onlineCount="online" :failed="failed.summary" :onlineFailed="failed.online"/>

		<section :class="$style.panel" :aria-labelledby="`${id}-charts`">
			<header :class="[$style.panelHeader, $style.chartHeader]">
				<div :id="`${id}-charts`" :class="$style.chartTabs" role="tablist" :aria-label="i18n.ts._adminMenu.charts">
					<button type="button" role="tab" class="_button" :class="[$style.chartTab, { [$style.chartTabActive]: activeChart === 'activity' }]" :aria-selected="activeChart === 'activity'" @click="activeChart = 'activity'">{{ i18n.ts._dashboard.activityTrend }}</button>
					<button type="button" role="tab" class="_button" :class="[$style.chartTab, { [$style.chartTabActive]: activeChart === 'growth' }]" :aria-selected="activeChart === 'growth'" @click="activeChart = 'growth'">{{ i18n.ts._adminMenu.charts }}</button>
				</div>
				<span v-if="activeChart === 'activity'">{{ activityDays === 30 ? i18n.ts._dashboard.last30Days : i18n.tsx.recentNDays({ n: activityDays }) }}</span>
			</header>
			<div :class="[$style.panelBody, $style.salesGrid]">
				<div :class="$style.salesChart">
					<XActiveUsers v-if="activeChart === 'activity'" v-model:days="activityDays" :refreshKey="refreshKey"/>
					<XGrowthChart v-else :refreshKey="refreshKey" :federationEnabled="federationEnabled"/>
				</div>
				<div :class="$style.salesRank">
					<template v-if="activeChart === 'activity'">
						<h3 :class="$style.rankTitle">{{ i18n.ts.popularUsers }}</h3>
						<ul v-if="topUsers && topUsers.length > 0" :class="$style.rankList">
							<li v-for="(user, index) in topUsers" :key="user.id">
								<MkA :to="`/admin/user/${user.id}`" :class="$style.rankLink" behavior="window">
									<span :class="[$style.rankIndex, { [$style.rankTop]: index < 3 }]">{{ index + 1 }}</span>
									<span :class="$style.rankName">{{ user.name || `@${user.username}` }}</span>
									<span :class="$style.rankValue">{{ number(user.followersCount) }}</span>
								</MkA>
							</li>
						</ul>
						<p v-else :class="$style.muted">{{ topUsers == null ? i18n.ts.loading : i18n.ts.nothing }}</p>
					</template>
					<template v-else>
						<h3 :class="$style.rankTitle">{{ i18n.ts.popularTags }}</h3>
						<ul v-if="topTags && topTags.length > 0" :class="$style.rankList">
							<li v-for="(tag, index) in topTags" :key="tag.tag">
								<MkA :to="`/tags/${encodeURIComponent(tag.tag)}`" :class="$style.rankLink">
									<span :class="[$style.rankIndex, { [$style.rankTop]: index < 3 }]">{{ index + 1 }}</span>
									<span :class="$style.rankName">#{{ tag.tag }}</span>
									<span :class="$style.rankValue">{{ number(tag.totalUsersCount) }}</span>
								</MkA>
							</li>
						</ul>
						<p v-else :class="$style.muted">{{ topTags == null ? i18n.ts.loading : i18n.ts.nothing }}</p>
					</template>
				</div>
			</div>
		</section>

		<div :class="[$style.columns, $style.analysisColumns]">
			<section :class="$style.panel" :aria-labelledby="`${id}-content-mix`">
				<header :class="[$style.panelHeader, $style.chartHeader]">
					<div :id="`${id}-content-mix`" :class="$style.chartTabs" role="tablist" :aria-label="i18n.ts._dashboard.contentDistribution">
						<button type="button" role="tab" class="_button" :class="[$style.chartTab, { [$style.chartTabActive]: activeAnalysis === 'mix' }]" :aria-selected="activeAnalysis === 'mix'" @click="activeAnalysis = 'mix'">{{ i18n.ts._dashboard.contentDistribution }}</button>
						<button type="button" role="tab" class="_button" :class="[$style.chartTab, { [$style.chartTabActive]: activeAnalysis === 'retention' }]" :aria-selected="activeAnalysis === 'retention'" @click="activeAnalysis = 'retention'">{{ i18n.ts._dashboard.retentionRate }}</button>
					</div>
					<span v-if="activeAnalysis === 'mix'">{{ i18n.ts._dashboard.last30Days }}</span>
				</header>
				<div :class="$style.panelBody">
					<XContentMix v-if="activeAnalysis === 'mix'" :refreshKey="refreshKey"/>
					<MkRetentionLineChart v-else :class="$style.retentionChart"/>
				</div>
			</section>

			<div :class="$style.sideStack">
				<section :class="$style.panel" :aria-labelledby="`${id}-pending`">
					<header :class="$style.panelHeader"><h2 :id="`${id}-pending`">{{ i18n.ts._dashboard.pendingWork }}</h2></header>
					<div :class="$style.pending">
						<MkA to="/admin/abuses" :class="$style.pendingItem">
							<i :class="ABUSE_REPORT_ICON" aria-hidden="true"></i><span>{{ i18n.ts._dashboard.pendingReports }}</span><strong :class="{ [$style.attention]: (summary?.pendingReportsCount ?? 0) > 0 }"><XNumber v-if="summary" :value="summary.pendingReportsCount"/><template v-else>—</template></strong><i class="ti ti-chevron-right" aria-hidden="true"></i>
						</MkA>
						<MkA to="/feedback" :class="$style.pendingItem">
							<i class="ti ti-message-report" aria-hidden="true"></i><span>{{ i18n.ts._dashboard.pendingFeedback }}<small>{{ i18n.ts._dashboard.pendingFeedbackHint }}</small></span><strong :class="{ [$style.attention]: (summary?.pendingFeedbackCount ?? 0) > 0 }"><XNumber v-if="summary" :value="summary.pendingFeedbackCount"/><template v-else>—</template></strong><i class="ti ti-chevron-right" aria-hidden="true"></i>
						</MkA>
					</div>
				</section>

				<section :class="$style.panel" :aria-labelledby="`${id}-runtime`">
					<header :class="$style.panelHeader"><h2 :id="`${id}-runtime`">{{ i18n.ts._dashboard.runtime }}</h2><i class="ti ti-server" aria-hidden="true"></i></header>
					<div :class="$style.panelBody">
						<div v-if="server" :class="$style.resources">
							<div :class="$style.resourceItem">
								<div>
									<span>{{ i18n.ts._dashboard.workerMemory }}</span>
									<span>{{ bytes(server.mem.rss, 1) }} / {{ bytes(server.mem.limit ?? server.mem.total, 1) }} ({{ memoryPercent }}%)</span>
								</div>
								<div :class="$style.meterTrack" role="progressbar" :aria-valuenow="memoryPercent" aria-valuemin="0" aria-valuemax="100" :aria-label="i18n.ts._dashboard.workerMemory">
									<div :class="[$style.meterFill, $style[meterLevel(memoryPercent)]]" :style="{ width: `${memoryPercent}%` }"></div>
								</div>
							</div>
							<div v-if="server.fs && server.fs.total > 0" :class="$style.resourceItem">
								<div>
									<span>{{ i18n.ts._dashboard.storageFilesystem }}</span>
									<span>{{ i18n.tsx._dashboard.storageUsed({ used: bytes(server.fs.used, 1), total: bytes(server.fs.total, 1) }) }} ({{ diskPercent }}%)</span>
								</div>
								<div :class="$style.meterTrack" role="progressbar" :aria-valuenow="diskPercent" aria-valuemin="0" aria-valuemax="100" :aria-label="i18n.ts._dashboard.storageFilesystem">
									<div :class="[$style.meterFill, $style[meterLevel(diskPercent)]]" :style="{ width: `${diskPercent}%` }"></div>
								</div>
							</div>
						</div>
						<p v-else :class="$style.muted">{{ failed.server ? i18n.ts.unavailable : i18n.ts.loading }}</p>
					</div>
				</section>
			</div>
		</div>

		<section :class="$style.panel" :aria-labelledby="`${id}-queues`">
			<header :class="$style.panelHeader"><h2 :id="`${id}-queues`">{{ i18n.ts._dashboard.backgroundJobs }}</h2><MkA to="/admin/job-queue" class="_link">{{ i18n.ts.details }} <i class="ti ti-chevron-right" aria-hidden="true"></i></MkA></header>
			<div v-if="queues == null" :class="$style.loading"><span v-if="failed.queues">{{ i18n.ts.unavailable }}</span><MkLoading v-else/></div>
			<MkAdminTable v-else :class="$style.tableContainer" :tableClass="$style.table" :columns="tableColumns">
				<tr v-for="queue in visibleQueues" :key="queue.name">
					<th scope="row">{{ i18n.ts._queue._types[queue.name] }}</th>
					<td><MkStatusTag :type="queue.isPaused ? 'warning' : 'success'">{{ queue.isPaused ? i18n.ts._dashboard.paused : i18n.ts.enabled }}</MkStatusTag></td>
					<td class="_adminTableNumber" :class="{ [$style.attention]: queue.counts.failed > 0 }">{{ number(queue.counts.failed) }}</td>
					<td class="_adminTableNumber">{{ number(queue.counts.active) }}</td>
					<td class="_adminTableNumber">{{ number(queue.counts.waiting) }}</td>
					<td class="_adminTableNumber">{{ number(queue.counts.delayed) }}</td>
				</tr>
			</MkAdminTable>
			<p :class="$style.footnote">{{ i18n.ts._dashboard.queueHint }}</p>
		</section>

	</div>
</PageWithHeader>
</template>

<script lang="ts" setup>
import MkStatusTag from '@/components/MkStatusTag.vue';
import MkAdminTable from '@/components/MkAdminTable.vue';
import { computed, onBeforeUnmount, ref, shallowRef, useId } from 'vue';
import type { entities } from 'misskey-js';
import { useInterval } from '@@/js/use-interval.js';
import { timeZone } from '@@/js/intl-const.js';
import XActiveUsers from './overview.active-users.vue';
import XGrowthChart from './overview.growth-chart.vue';
import XContentMix from './overview.content-mix.vue';
import XStats from './overview.stats.vue';
import XNumber from './overview.number.vue';
import MkRetentionLineChart from '@/components/MkRetentionLineChart.vue';
import { misskeyApi, misskeyApiGet } from '@/utility/misskey-api.js';
import { i18n } from '@/i18n.js';
import { definePage } from '@/page.js';
import { instance } from '@/instance.js';
import number from '@/filters/number.js';
import bytes from '@/filters/bytes.js';
import { iAmAdmin } from '@/i.js';
import { ABUSE_REPORT_ICON } from '@/utility/abuse-report.js';

const tableColumns = [
	{ label: i18n.ts._adminTable.queue },
	{ label: i18n.ts.state },
	{ label: i18n.ts._queue.failed, labelClassName: '_adminTableNumber' },
	{ label: i18n.ts._queue.active, labelClassName: '_adminTableNumber' },
	{ label: i18n.ts._queue.waiting, labelClassName: '_adminTableNumber' },
	{ label: i18n.ts._queue.delayed, labelClassName: '_adminTableNumber' },
];

const id = useId();
const activeChart = ref<'activity' | 'growth'>('activity');
const activeAnalysis = ref<'mix' | 'retention'>('mix');
const activityDays = ref(30);
const isEmpty = (x: string | null) => x == null || x === '';
const configAlerts = computed(() => {
	if (!iAmAdmin) return [];
	const list: { key: string; text: string; to: string }[] = [];
	if (isEmpty(instance.maintainerName) || isEmpty(instance.maintainerEmail)) list.push({ key: 'maintainer', text: i18n.ts.noMaintainerInformationWarning, to: '/admin/settings' });
	if (isEmpty(instance.inquiryUrl)) list.push({ key: 'inquiry', text: i18n.ts.noInquiryUrlWarning, to: '/admin/settings' });
	if (!instance.disableRegistration && !instance.enableHcaptcha && !instance.enableRecaptcha && !instance.enableTurnstile && !instance.enableMcaptcha) list.push({ key: 'bot', text: i18n.ts.noBotProtectionWarning, to: '/admin/security' });
	if (!instance.enableEmail) list.push({ key: 'email', text: i18n.ts.noEmailServerWarning, to: '/admin/email-settings' });
	return list;
});
const memoryPercent = computed(() => {
	if (!server.value) return 0;
	const total = server.value.mem.limit ?? server.value.mem.total;
	return total > 0 ? Math.min(100, Math.round((server.value.mem.rss / total) * 100)) : 0;
});
const diskPercent = computed(() => {
	if (!server.value?.fs || server.value.fs.total <= 0) return 0;
	return Math.min(100, Math.round((server.value.fs.used / server.value.fs.total) * 100));
});

function meterLevel(percent: number) {
	if (percent >= 85) return 'meterDanger';
	if (percent >= 70) return 'meterWarn';
	return 'meterNormal';
}

const summary = shallowRef<entities.AdminOverviewResponse | null>(null);
const online = ref<number | null>(null);
const server = shallowRef<entities.AdminServerInfoResponse | null>(null);
const topUsers = shallowRef<entities.UserDetailed[] | null>(null);
const topTags = shallowRef<entities.HashtagsTrendResponse | null>(null);
type Queue = Pick<entities.AdminQueueQueuesResponse[number], 'name' | 'counts' | 'isPaused'>;
const queues = shallowRef<Queue[] | null>(null);
const failed = ref({ summary: false, online: false, queues: false, server: false });
const hasError = computed(() => Object.values(failed.value).some(Boolean));
const refreshing = ref(false);
const refreshKey = ref(0);
let controller: AbortController | null = null;

const federation = computed(() => summary.value?.settings.federation ?? instance.federation);
const federationEnabled = computed(() => federation.value === 'all' || federation.value === 'specified');
const visibleQueues = computed(() => (queues.value ?? []).filter(queue => {
	// 已关闭的功能通常不展示；仍有积压或失败任务时保留入口，避免隐藏待处理工作。
	const hasWork = ['active', 'waiting', 'delayed', 'failed', 'paused'].some(key => queue.counts[key] > 0);
	if (hasWork || queue.isPaused) return true;
	if (queue.name === 'deliver' || queue.name === 'inbox') return federationEnabled.value;
	if (queue.name === 'objectStorage') return summary.value?.settings.objectStorageEnabled === true;
	if (queue.name === 'userWebhookDeliver' || queue.name === 'systemWebhookDeliver') return false;
	return true;
}));

async function refresh() {
	if (refreshing.value) return;
	refreshing.value = true;
	if (controller != null) refreshKey.value++;
	const current = new AbortController();
	controller = current;
	const signal = AbortSignal.any([current.signal, AbortSignal.timeout(20_000)]);
	const load = async <T,>(key: keyof typeof failed.value, request: Promise<T>, apply: (result: T) => void) => {
		try {
			const result = await request;
			if (current.signal.aborted) return;
			apply(result);
			failed.value[key] = false;
		} catch {
			if (!current.signal.aborted) failed.value[key] = true;
		}
	};
	// 各块独立显示，服务器信息较慢时不阻塞顶部统计、在线人数或队列。
	await Promise.all([
		load('summary', misskeyApi('admin/overview', { timeZone }, undefined, signal), result => { summary.value = result; }),
		load('online', misskeyApi('get-online-users-count', {}, undefined, signal), result => { online.value = result.count; }),
		load('queues', misskeyApi('admin/queue/queues', {}, undefined, signal), result => { queues.value = result.map(({ name, counts, isPaused }) => ({ name, counts, isPaused })); }),
		load('server', misskeyApi('admin/server-info', {}, undefined, signal), result => { server.value = result; }),
		misskeyApi('admin/show-users', { origin: 'local', state: 'available', sort: '-follower', pageSize: 7 }, undefined, signal).then(result => {
			if (!current.signal.aborted) topUsers.value = result.items;
		}).catch(() => {
			if (!current.signal.aborted && topUsers.value == null) topUsers.value = [];
		}),
		misskeyApiGet('hashtags/trend', {}, signal).then(result => {
			if (!current.signal.aborted) topTags.value = result.slice(0, 7);
		}).catch(() => {
			if (!current.signal.aborted && topTags.value == null) topTags.value = [];
		}),
	]);
	if (current.signal.aborted) return;
	refreshing.value = false;
}

useInterval(() => { void refresh(); }, 60_000, { immediate: true, afterMounted: true });
onBeforeUnmount(() => controller?.abort());

definePage(() => ({ title: i18n.ts._adminMenu._groups.dashboard, icon: 'ti ti-dashboard' }));
</script>

<style lang="scss" module>
.page {
	--MI-pageContentPadding: 0px;
	--MI-pageHeaderRadius: 0px;
	--MI-pageScrollReach: var(--admin-contentInset);
}

.root { display: flex; flex-direction: column; gap: var(--MI-cardGap); min-width: 0; container-type: inline-size; }
.alertBanner {
	display: flex;
	align-items: flex-start;
	gap: 10px;
	padding: 10px 14px;
	border-radius: var(--MI-cardRadius);
	background: var(--MI_THEME-infoWarnBg);
	color: var(--MI_THEME-infoWarnFg);
	font-size: .9rem;
	line-height: 1.5;
}
.alertIcon {
	flex: none;
	margin-top: 2px;
	font-size: 1.15em;
}
.alertItems {
	display: flex;
	flex-wrap: wrap;
	gap: 6px 18px;
	min-width: 0;
}
.alertItem {
	display: inline-flex;
	align-items: center;
	gap: 6px;
}
.alertLink {
	font-weight: 600;
	color: var(--MI_THEME-accent);
	white-space: nowrap;

	&:hover { text-decoration: underline; }
}
.heroStats { position: relative; z-index: 1; }
.columns { display: grid; align-items: stretch; gap: var(--MI-cardGap); }
.analysisColumns { grid-template-columns: repeat(2, minmax(0, 1fr)); align-items: stretch; }
.sideStack { display: flex; flex-direction: column; gap: var(--MI-cardGap); min-width: 0; }
.salesGrid {
	display: grid;
	grid-template-columns: minmax(0, 2fr) minmax(240px, 1fr);
	gap: 24px;
	align-items: start;
}
.salesChart { min-width: 0; }
.salesRank {
	min-width: 0;
	padding-inline-start: 20px;
	border-inline-start: var(--MI-divider);
}
.rankTitle {
	margin: 4px 0 14px;
	color: var(--MI_THEME-fgHighlighted);
	font-size: .95rem;
	font-weight: 600;
}
.rankList {
	display: flex;
	flex-direction: column;
	gap: 6px;
	margin: 0;
	padding: 0;
	list-style: none;
}
.rankLink {
	display: flex;
	align-items: center;
	gap: 10px;
	min-height: 36px;
	padding: 4px 8px;
	border-radius: var(--MI-radius);
	color: var(--MI_THEME-fg);
	font-size: .92rem;

	&:hover {
		background: var(--MI_THEME-buttonHoverBg);
		color: var(--MI_THEME-accent);
		text-decoration: none;
	}
}
.rankIndex {
	display: inline-grid;
	flex: none;
	place-items: center;
	width: 22px;
	height: 22px;
	border-radius: 50%;
	background: var(--MI_THEME-buttonHoverBg);
	color: var(--MI_THEME-fgTransparent);
	font-size: .8em;
	font-weight: 600;
	font-variant-numeric: tabular-nums;
}
.rankTop {
	background: var(--MI_THEME-accent);
	color: var(--MI-buttonPrimaryFg);
}
.rankName {
	flex: 1;
	min-width: 0;
	overflow: hidden;
	text-overflow: ellipsis;
	white-space: nowrap;
}
.rankValue {
	flex: none;
	color: var(--MI_THEME-fgTransparentWeak);
	font-variant-numeric: tabular-nums;
}
.panel { min-width: 0; overflow: clip; border-radius: var(--MI-cardRadius); background: var(--MI_THEME-panel); }
.panelHeader { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px 12px; min-height: 48px; box-sizing: border-box; padding: 12px var(--MI-cardPadding); }
.chartHeader { border-bottom: var(--MI-divider); padding-block: 0; }
.chartTabs { display: flex; align-items: center; gap: 20px; }
.chartTab {
	position: relative;
	display: inline-flex;
	align-items: center;
	height: 48px;
	padding: 0 2px;
	color: var(--MI_THEME-fgTransparent);
	font-size: 1rem;
	font-weight: 500;

	&:hover { color: var(--MI_THEME-fgHighlighted); }
	&:focus-visible { outline: 2px solid var(--MI_THEME-focus); outline-offset: -2px; }
}
.chartTabActive {
	color: var(--MI_THEME-accent);
	font-weight: 600;

	&::after {
		content: '';
		position: absolute;
		inset-inline: 0;
		bottom: 0;
		height: 2px;
		background: var(--MI_THEME-accent);
	}
}
.panelHeader h2 { margin: 0; color: var(--MI_THEME-fgHighlighted); font-size: 1.05em; font-weight: 600; }
.panelHeader > :not(h2) { color: var(--MI_THEME-fgTransparentWeak); font-size: .875em; }
.panelHeader > a:hover { color: var(--MI_THEME-accent); }
.panelBody { min-width: 0; padding: 12px var(--MI-cardPadding) var(--MI-cardPadding); }
.pending { padding: 0 var(--MI-cardPadding); }
.pendingItem { display: flex; align-items: center; gap: 10px; min-height: 56px; color: var(--MI_THEME-fg); font-size: .95em; }
.pendingItem + .pendingItem { border-top: var(--MI-divider); }
.pendingItem > i { color: var(--MI_THEME-fgTransparentWeak); }
.pendingItem > span { flex: 1; }
.pendingItem small { display: block; margin-top: 4px; color: var(--MI_THEME-fgTransparentWeak); font-size: .9em; }
.pendingItem strong { font-size: 1.35em; font-weight: 600; font-variant-numeric: tabular-nums; }
.pendingItem:hover { color: var(--MI_THEME-accent); text-decoration: none; }
.pendingItem:focus-visible { outline: 2px solid var(--MI_THEME-focus); outline-offset: 2px; }
.resources { display: flex; flex-direction: column; gap: 14px; font-size: .9em; }
.resourceItem > div { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 8px; color: var(--MI_THEME-fgTransparentWeak); font-variant-numeric: tabular-nums; }
.meterTrack {
	height: 8px;
	margin-top: 8px;
	border-radius: 999px;
	background: var(--MI_THEME-buttonHoverBg);
	overflow: hidden;
}
.meterFill {
	height: 100%;
	border-radius: 999px;
	transition: width 0.35s ease;
}
.meterNormal { background: var(--MI_THEME-accent); }
.meterWarn { background: var(--MI_THEME-warn); }
.meterDanger { background: var(--MI_THEME-error); }
.retentionChart { height: 220px; }
.tableContainer { overflow-x: auto; padding-top: 4px; }
.table { width: 100%; font-size: .9em; font-variant-numeric: tabular-nums; }
.table > :is(thead, tbody) > tr > :is(th, td) { padding: 12px 14px; white-space: nowrap; }
.table thead { background: var(--MI_THEME-panelHighlight); color: var(--MI_THEME-fgTransparentWeak); }
.table th { font-weight: 500; }
.table th:first-child { text-align: start; padding-inline-start: 20px; }
.table tbody tr:hover { background: var(--MI_THEME-buttonHoverBg); }
.table tbody tr:last-child > * { border-bottom: none; }

.attention, .error { color: var(--MI_THEME-error); }
.error { margin: 0; font-size: .85em; }
.footnote { margin: 0; padding: var(--MI-cardPadding); border-top: var(--MI-divider); color: var(--MI_THEME-fgTransparentWeak); font-size: .85em; line-height: 1.6; }
.muted { color: var(--MI_THEME-fgTransparentWeak); font-size: .85em; }
.loading { display: grid; place-items: center; min-height: 210px; color: var(--MI_THEME-fgTransparentWeak); }

@container (max-width: 1040px) {
	.salesGrid, .analysisColumns { grid-template-columns: minmax(0, 1fr); }
	.salesRank {
		padding-inline-start: 0;
		padding-top: 16px;
		border-inline-start: none;
		border-top: var(--MI-divider);
	}
}

@container (max-width: 760px) {
	.columns { grid-template-columns: minmax(0, 1fr); }
	.shortcuts { grid-template-columns: repeat(4, minmax(0, 1fr)); }
	.hero { min-height: 108px; }
}

@container (max-width: 460px) {
	.hero { gap: 12px; align-items: flex-start; }
	.panelHeader { padding-inline: var(--MI-cardPadding); }
	.panelBody { padding-inline: var(--MI-cardPadding); }
	.shortcuts { padding-inline: var(--MI-cardPadding); }
	.shortcut { font-size: .9em; }
}

</style>

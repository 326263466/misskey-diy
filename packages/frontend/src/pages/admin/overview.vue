<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<PageWithHeader hideHeader :class="$style.page">
	<div :class="$style.root">
		<header :class="$style.hero">
			<div :class="$style.heroCopy">
				<h1>{{ i18n.tsx.welcomeBackWithName({ name: $i?.name || $i?.username || i18n.ts.controlPanel }) }}</h1>
				<p>{{ i18n.tsx._dashboard.welcome({ name: instance.name || i18n.ts.controlPanel }) }}</p>
			</div>
			<div :class="$style.heroVisual" aria-hidden="true">
				<div :class="$style.heroPlatform"></div>
				<div :class="[$style.heroTile, $style.heroTileMain]"><span :class="$style.heroWindowBar"><span></span><span></span><span></span></span><i class="ti ti-chart-histogram"></i></div>
				<div :class="[$style.heroTile, $style.heroTileUsers]"><i class="ti ti-users"></i></div>
				<div :class="[$style.heroTile, $style.heroTileShield]"><i class="ti ti-shield-check"></i></div>
				<div :class="[$style.heroTile, $style.heroTileServer]"><i class="ti ti-server"></i></div>
			</div>
		</header>
		<p v-if="hasError" role="alert" :class="$style.error">{{ i18n.ts._dashboard.refreshFailed }} <button type="button" class="_button _link" :disabled="refreshing" @click="refresh">{{ i18n.ts.retry }}</button></p>
		<XStats :class="$style.heroStats" :stats="summary" :onlineCount="online" :failed="failed.summary" :onlineFailed="failed.online"/>

		<section :class="[$style.panel, $style.shortcutsPanel]" :aria-labelledby="`${id}-shortcuts`">
			<header :class="$style.panelHeader"><h2 :id="`${id}-shortcuts`">{{ i18n.ts.quickAction }}</h2></header>
			<div :class="$style.shortcuts"><MkA v-for="item in shortcuts" :key="item.to" :to="item.to" :class="$style.shortcut"><span :class="$style.shortcutIcon"><i :class="item.icon" aria-hidden="true"></i></span><span>{{ item.label }}</span></MkA></div>
		</section>

		<div :class="[$style.columns, $style.overviewColumns]">
			<section :class="$style.panel" :aria-labelledby="`${id}-activity`">
				<header :class="$style.panelHeader"><h2 :id="`${id}-activity`">{{ i18n.ts._dashboard.activityTrend }}</h2><span>{{ i18n.ts._dashboard.last30Days }}</span></header>
				<div :class="[$style.panelBody, $style.trend]"><XActiveUsers :refreshKey="refreshKey"/></div>
			</section>

			<section :class="$style.panel" :aria-labelledby="`${id}-distribution`">
				<header :class="$style.panelHeader"><h2 :id="`${id}-distribution`">{{ i18n.ts._dashboard.contentDistribution }}</h2></header>
				<div v-if="summary && contentTotal > 0" :class="$style.distribution">
					<div :class="$style.donut"><MkEChart :option="distributionOption" :ariaLabel="i18n.ts._dashboard.contentDistribution"/><div :class="$style.donutValue"><strong>{{ number(contentTotal) }}</strong><span>{{ i18n.ts._dashboard.totalContent }}</span></div></div>
					<dl :class="$style.legend"><div v-for="item in contentDistribution" :key="item.name"><dt><span :style="{ background: item.color }"></span>{{ item.name }}</dt><dd><strong>{{ number(item.value) }}</strong><span>{{ percentFormat.format(item.value / contentTotal) }}</span></dd></div></dl>
				</div>
				<div v-else :class="$style.loading"><MkLoading v-if="!summary && !failed.summary"/><span v-else>{{ failed.summary && !summary ? i18n.ts.unavailable : i18n.ts.nothing }}</span></div>
			</section>

			<section :class="$style.panel" :aria-labelledby="`${id}-pending`">
				<header :class="$style.panelHeader"><h2 :id="`${id}-pending`">{{ i18n.ts._dashboard.pendingWork }}</h2></header>
				<div :class="$style.pending">
					<MkA to="/admin/abuses" :class="$style.pendingItem">
						<i :class="ABUSE_REPORT_ICON" aria-hidden="true"></i><span>{{ i18n.ts._dashboard.pendingReports }}</span><strong :class="{ [$style.attention]: (summary?.pendingReportsCount ?? 0) > 0 }">{{ summary ? number(summary.pendingReportsCount) : '—' }}</strong><i class="ti ti-chevron-right" aria-hidden="true"></i>
					</MkA>
					<MkA to="/feedback" :class="$style.pendingItem">
						<i class="ti ti-message-report" aria-hidden="true"></i><span>{{ i18n.ts._dashboard.pendingFeedback }}<small>{{ i18n.ts._dashboard.pendingFeedbackHint }}</small></span><strong :class="{ [$style.attention]: (summary?.pendingFeedbackCount ?? 0) > 0 }">{{ summary ? number(summary.pendingFeedbackCount) : '—' }}</strong><i class="ti ti-chevron-right" aria-hidden="true"></i>
					</MkA>
				</div>
				<div :class="$style.configuration">
					<h3>{{ i18n.ts._dashboard.siteConfiguration }}</h3>
					<dl v-if="summary" :class="$style.settings">
						<div><dt>{{ i18n.ts.registration }}</dt><dd>{{ summary.settings.registrationOpen ? i18n.ts._dashboard.openRegistration : i18n.ts._dashboard.invitationOnly }}</dd></div>
						<div><dt>{{ i18n.ts._dashboard.captcha }}</dt><dd>{{ summary.settings.captchaEnabled ? i18n.ts.enabled : i18n.ts.disabled }}</dd></div>
						<div><dt>{{ i18n.ts.emailServer }}</dt><dd>{{ summary.settings.emailEnabled ? i18n.ts.enabled : i18n.ts.disabled }}</dd></div>
						<div><dt>{{ i18n.ts.disk }}</dt><dd>{{ summary.settings.objectStorageEnabled ? i18n.ts.objectStorage : i18n.ts._dashboard.localStorage }}</dd></div>
						<div><dt>{{ i18n.ts.federation }}</dt><dd>{{ federationLabel }}</dd></div>
					</dl>
					<p v-else :class="$style.muted">{{ failed.summary ? i18n.ts.unavailable : i18n.ts.loading }}</p>
				</div>
			</section>
		</div>

		<section :class="$style.panel" :aria-labelledby="`${id}-calendar`">
			<header :class="$style.panelHeader"><h2 :id="`${id}-calendar`">{{ i18n.ts._dashboard.publishingCalendar }}</h2><span>{{ i18n.ts._dashboard.dailyNotes }}</span></header>
			<div :class="$style.panelBody"><MkHeatmap src="notes" :refreshKey="refreshKey"/></div>
		</section>

		<div :class="$style.columns">
			<section :class="$style.panel" :aria-labelledby="`${id}-queues`">
				<header :class="$style.panelHeader"><h2 :id="`${id}-queues`">{{ i18n.ts._dashboard.backgroundJobs }}</h2><MkA to="/admin/job-queue" class="_link">{{ i18n.ts.details }} <i class="ti ti-chevron-right" aria-hidden="true"></i></MkA></header>
				<div v-if="queues == null" :class="$style.loading"><span v-if="failed.queues">{{ i18n.ts.unavailable }}</span><MkLoading v-else/></div>
				<div v-else :class="$style.tableContainer">
					<table class="_adminTable" :class="$style.table">
						<thead>
							<tr>
								<th scope="col">{{ i18n.ts._adminTable.queue }}</th>
								<th scope="col">{{ i18n.ts.state }}</th>
								<th scope="col" class="_adminTableNumber">{{ i18n.ts._queue.failed }}</th>
								<th scope="col" class="_adminTableNumber">{{ i18n.ts._queue.active }}</th>
								<th scope="col" class="_adminTableNumber">{{ i18n.ts._queue.waiting }}</th>
								<th scope="col" class="_adminTableNumber">{{ i18n.ts._queue.delayed }}</th>
							</tr>
						</thead>
						<tbody>
							<tr v-for="queue in visibleQueues" :key="queue.name">
								<th scope="row">{{ i18n.ts._queue._types[queue.name] }}</th>
								<td><span :class="[$style.badge, { [$style.paused]: queue.isPaused }]">{{ queue.isPaused ? i18n.ts._dashboard.paused : i18n.ts.enabled }}</span></td>
								<td class="_adminTableNumber" :class="{ [$style.attention]: queue.counts.failed > 0 }">{{ number(queue.counts.failed) }}</td>
								<td class="_adminTableNumber">{{ number(queue.counts.active) }}</td>
								<td class="_adminTableNumber">{{ number(queue.counts.waiting) }}</td>
								<td class="_adminTableNumber">{{ number(queue.counts.delayed) }}</td>
							</tr>
						</tbody>
					</table>
				</div>
				<p :class="$style.footnote">{{ i18n.ts._dashboard.queueHint }}</p>
			</section>

			<section :class="$style.panel" :aria-labelledby="`${id}-runtime`">
				<header :class="$style.panelHeader"><h2 :id="`${id}-runtime`">{{ i18n.ts._dashboard.runtime }}</h2><i class="ti ti-server" aria-hidden="true"></i></header>
				<div :class="$style.panelBody">
					<dl v-if="server" :class="$style.runtime">
						<div><dt>{{ i18n.ts.version }}</dt><dd>{{ server.version }}</dd></div>
						<div><dt>{{ i18n.ts._dashboard.operatingSystem }}</dt><dd>{{ server.os }}</dd></div>
						<div><dt>Node.js</dt><dd>{{ server.node }}</dd></div>
						<div><dt>PostgreSQL</dt><dd>{{ server.psql }}</dd></div>
						<div><dt>Redis</dt><dd>{{ server.redis ?? i18n.ts.unavailable }}</dd></div>
						<div><dt>{{ i18n.ts._dashboard.processor }}</dt><dd>{{ i18n.tsx._dashboard.cpuCores({ n: server.cpu.cores }) }}<small v-if="server.cpu.model">{{ server.cpu.model }}</small><small>{{ i18n.tsx._dashboard.cpuAvailable({ n: server.cpu.available }) }}</small></dd></div>
						<div><dt>{{ i18n.ts._dashboard.memoryTotal }}</dt><dd>{{ bytes(server.mem.total, 1) }}<small v-if="server.mem.limit != null">{{ i18n.tsx._dashboard.memoryLimit({ n: bytes(server.mem.limit, 1) }) }}</small></dd></div>
						<div><dt>{{ i18n.ts._dashboard.workerMemory }}</dt><dd>{{ bytes(server.mem.rss, 1) }}</dd></div>
					</dl>
					<div v-if="server && server.fs && server.fs.total > 0" :class="$style.storage">
						<div><span>{{ i18n.ts._dashboard.storageFilesystem }}</span><span>{{ i18n.tsx._dashboard.storageUsed({ used: bytes(server.fs.used, 1), total: bytes(server.fs.total, 1) }) }}</span></div>
						<progress :value="server.fs.used" :max="server.fs.total" :aria-label="i18n.ts._dashboard.storageFilesystem"></progress>
						<p>{{ i18n.ts._dashboard.storageFilesystemHint }}</p>
					</div>
					<p v-if="server == null" :class="$style.muted">{{ failed.server ? i18n.ts.unavailable : i18n.ts.loading }}</p>
				</div>
			</section>
		</div>

		<section v-if="federationEnabled" :class="$style.panel" :aria-labelledby="`${id}-federation`">
			<header :class="$style.panelHeader"><h2 :id="`${id}-federation`">{{ i18n.ts._dashboard.remoteInstances }}</h2><MkA to="/admin/federation" class="_link">{{ i18n.ts.details }} <i class="ti ti-chevron-right" aria-hidden="true"></i></MkA></header>
			<div :class="$style.panelBody"><XInstances :refreshKey="refreshKey"/></div>
		</section>

		<div v-if="noMaintainerInformation || noInquiryUrl || noBotProtection || noEmailServer" class="_gaps_s">
			<MkInfo v-if="noMaintainerInformation" warn>{{ i18n.ts.noMaintainerInformationWarning }} <MkA to="/admin/settings" class="_link">{{ i18n.ts.configure }}</MkA></MkInfo>
			<MkInfo v-if="noInquiryUrl" warn>{{ i18n.ts.noInquiryUrlWarning }} <MkA to="/admin/settings" class="_link">{{ i18n.ts.configure }}</MkA></MkInfo>
			<MkInfo v-if="noBotProtection" warn>{{ i18n.ts.noBotProtectionWarning }} <MkA to="/admin/security" class="_link">{{ i18n.ts.configure }}</MkA></MkInfo>
			<MkInfo v-if="noEmailServer" warn>{{ i18n.ts.noEmailServerWarning }} <MkA to="/admin/email-settings" class="_link">{{ i18n.ts.configure }}</MkA></MkInfo>
		</div>
	</div>
</PageWithHeader>
</template>

<script lang="ts" setup>
import { computed, onBeforeUnmount, ref, shallowRef, useId } from 'vue';
import type { entities } from 'misskey-js';
import { useInterval } from '@@/js/use-interval.js';
import { numberFormat, timeZone } from '@@/js/intl-const.js';
import XActiveUsers from './overview.active-users.vue';
import XStats from './overview.stats.vue';
import XInstances from './overview.instances.vue';
import MkHeatmap from '@/components/MkHeatmap.vue';
import MkEChart from '@/components/MkEChart.vue';
import MkInfo from '@/components/MkInfo.vue';
import { misskeyApi } from '@/utility/misskey-api.js';
import { i18n } from '@/i18n.js';
import { navigationIcons } from '@/navigation-icons.js';
import { definePage } from '@/page.js';
import { instance } from '@/instance.js';
import number from '@/filters/number.js';
import bytes from '@/filters/bytes.js';
import { $i, iAmAdmin } from '@/i.js';
import { chartColors } from '@/utility/echarts.js';
import { ABUSE_REPORT_ICON } from '@/utility/abuse-report.js';

const id = useId();
const isEmpty = (x: string | null) => x == null || x === '';
const noMaintainerInformation = computed(() => isEmpty(instance.maintainerName) || isEmpty(instance.maintainerEmail));
const noInquiryUrl = computed(() => isEmpty(instance.inquiryUrl));
const noBotProtection = computed(() => !instance.disableRegistration && !instance.enableHcaptcha && !instance.enableRecaptcha && !instance.enableTurnstile && !instance.enableMcaptcha);
const noEmailServer = computed(() => !instance.enableEmail);
const summary = shallowRef<entities.AdminOverviewResponse | null>(null);
const online = ref<number | null>(null);
const server = shallowRef<entities.AdminServerInfoResponse | null>(null);
type Queue = Pick<entities.AdminQueueQueuesResponse[number], 'name' | 'counts' | 'isPaused'>;
const queues = shallowRef<Queue[] | null>(null);
const failed = ref({ summary: false, online: false, queues: false, server: false });
const hasError = computed(() => Object.values(failed.value).some(Boolean));
const refreshing = ref(false);
const refreshKey = ref(0);
let controller: AbortController | null = null;

const percentFormat = new Intl.NumberFormat(numberFormat.resolvedOptions().locale, { style: 'percent', maximumFractionDigits: 1 });
const shortcuts = computed(() => [
	{ to: '/admin/users', icon: 'ti ti-users', label: i18n.ts._adminMenu.users },
	{ to: '/admin/abuses', icon: ABUSE_REPORT_ICON, label: i18n.ts.abuseReports },
	{ to: '/admin/files', icon: navigationIcons.drive, label: i18n.ts._adminMenu.files },
	{ to: '/admin/announcements', icon: 'ti ti-speakerphone', label: i18n.ts._adminMenu.announcements },
	{ to: '/admin/emojis', icon: 'ti ti-mood-smile', label: i18n.ts._adminMenu.emojis },
	{ to: '/admin/invites', icon: 'ti ti-user-plus', label: i18n.ts.invitationCode },
	{ to: '/admin/job-queue', icon: 'ti ti-clock-play', label: i18n.ts.jobQueue },
	...(iAmAdmin ? [{ to: '/admin/settings', icon: 'ti ti-settings', label: i18n.ts._dashboard.siteConfiguration }] : []),
]);
const contentDistribution = computed(() => [
	{ name: i18n.ts._dashboard.localNotes, value: summary.value?.notesCount ?? 0, color: chartColors.value.accent },
	{ name: i18n.ts._dashboard.publicArticles, value: summary.value?.articlesCount ?? 0, color: chartColors.value.series(5) },
]);
const contentTotal = computed(() => contentDistribution.value.reduce((total, item) => total + item.value, 0));
const distributionOption = computed(() => ({
	tooltip: { trigger: 'item', formatter: '{b}<br/>{c} ({d}%)' },
	series: [{
		type: 'pie', radius: ['66%', '82%'], center: ['50%', '50%'],
		label: { show: false }, emphasis: { scale: false },
		data: contentDistribution.value.map(item => ({ name: item.name, value: item.value, itemStyle: { color: item.color } })),
	}],
}));

const federation = computed(() => summary.value?.settings.federation ?? instance.federation);
const federationEnabled = computed(() => federation.value === 'all' || federation.value === 'specified');
const federationLabel = computed(() => federation.value === 'all' ? i18n.ts._dashboard.federationAll : federation.value === 'specified' ? i18n.ts._dashboard.federationSpecified : i18n.ts._dashboard.federationOff);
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
	]);
	if (current.signal.aborted) return;
	refreshing.value = false;
}

useInterval(() => { void refresh(); }, 60_000, { immediate: true, afterMounted: true });
onBeforeUnmount(() => controller?.abort());

definePage(() => ({ title: i18n.ts.dashboard, icon: 'ti ti-dashboard' }));
</script>

<style lang="scss" module>
.page {
	--MI-pageContentPadding: 0px;
	--MI-pageHeaderRadius: 0px;
	--MI-pageScrollReach: var(--admin-contentInset);
}

.root { display: flex; flex-direction: column; gap: var(--MI-cardGap); min-width: 0; container-type: inline-size; }
.hero { position: relative; display: flex; align-items: center; gap: 20px; min-height: 124px; padding: 12px 8px 24px; box-sizing: border-box; }
.heroCopy { position: relative; z-index: 1; flex: 1; min-width: 0; max-width: calc(100% - 380px); }
.heroCopy h1 { margin: 0; color: var(--MI_THEME-fgHighlighted); font-size: clamp(1.65em, 2.3cqi, 2.15em); font-weight: 600; line-height: 1.35; overflow-wrap: anywhere; }
.heroCopy p { margin: 8px 0 0; color: var(--MI_THEME-fgTransparent); font-size: 1em; line-height: 1.5; }
// 欢迎插画延伸到统计卡后方，文字和卡片仍按正常文档流排布。
.heroVisual { position: absolute; right: 24px; bottom: -64px; width: 340px; height: 180px; pointer-events: none; }
.heroPlatform { position: absolute; inset: 98px 0 0; border: 12px solid color-mix(in srgb, var(--MI_THEME-accent) 12%, var(--MI_THEME-panel)); border-radius: 50%; background: color-mix(in srgb, var(--MI_THEME-accent) 5%, var(--MI_THEME-panel)); transform: rotate(-8deg); }
.heroTile { position: absolute; display: grid; place-items: center; border: 1px solid color-mix(in srgb, var(--MI_THEME-accent) 12%, var(--MI_THEME-panel)); border-radius: 8px; background: linear-gradient(145deg, var(--MI_THEME-panel), color-mix(in srgb, var(--MI_THEME-accent) 10%, var(--MI_THEME-panel))); color: var(--MI_THEME-accent); }
.heroTileMain { left: 78px; top: 12px; width: 160px; height: 116px; padding-top: 12px; box-sizing: border-box; transform: perspective(480px) rotateY(-16deg) rotateX(8deg) rotate(-5deg); font-size: 4em; }
.heroWindowBar { position: absolute; inset: 10px 12px auto; display: flex; gap: 4px; }
.heroWindowBar > span { width: 4px; height: 4px; border-radius: 50%; background: color-mix(in srgb, var(--MI_THEME-accent) 35%, var(--MI_THEME-panel)); }
.heroTileUsers { left: 16px; bottom: 40px; width: 54px; height: 52px; transform: rotate(-10deg); font-size: 2.1em; }
.heroTileShield { right: 14px; top: 4px; width: 54px; height: 56px; transform: rotate(8deg); font-size: 2.2em; color: color-mix(in srgb, var(--MI_THEME-accent) 45%, var(--MI_THEME-success)); }
.heroTileServer { right: 14px; bottom: 26px; width: 68px; height: 48px; transform: rotate(-6deg); font-size: 2.2em; }
.heroStats { position: relative; z-index: 1; }
.columns { display: grid; grid-template-columns: minmax(0, 1.6fr) minmax(0, 1fr); align-items: stretch; gap: var(--MI-cardGap); }
.overviewColumns { grid-template-columns: minmax(0, 1.15fr) minmax(0, 1fr) minmax(0, 1.05fr); }
.overviewColumns > .panel { display: flex; flex-direction: column; }
.panel { min-width: 0; overflow: clip; background: var(--MI_THEME-panel); border-radius: var(--MI-cardRadius); }
.panelHeader { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px 12px; min-height: 48px; box-sizing: border-box; padding: 12px var(--MI-cardPadding); }
.panelHeader h2 { margin: 0; color: var(--MI_THEME-fgHighlighted); font-size: 1.05em; font-weight: 600; }
.panelHeader > :not(h2) { color: var(--MI_THEME-fgTransparentWeak); font-size: .875em; }
.panelHeader > a:hover { color: var(--MI_THEME-accent); }
.panelBody { min-width: 0; padding: 4px var(--MI-cardPadding) var(--MI-cardPadding); }
.trend { height: 248px; box-sizing: border-box; display: flex; }
.shortcutsPanel .panelHeader { min-height: 40px; padding-bottom: 6px; }
.shortcuts { display: grid; grid-template-columns: repeat(8, minmax(0, 1fr)); gap: 8px; padding: 0 var(--MI-cardPadding) var(--MI-cardPadding); }
.shortcut { display: flex; flex-direction: column; align-items: center; gap: 8px; min-width: 0; padding: 6px 4px; border-radius: 6px; color: var(--MI_THEME-fg); text-align: center; font-size: .95em; line-height: 1.5; }
.shortcutIcon { display: grid; place-items: center; width: 42px; height: 42px; border-radius: 8px; background: color-mix(in srgb, var(--MI_THEME-accent) 7%, var(--MI_THEME-panel)); color: var(--MI_THEME-accent); font-size: 1.85em; }
.shortcut:nth-child(3n) .shortcutIcon { color: color-mix(in srgb, var(--MI_THEME-accent) 45%, var(--MI_THEME-success)); background: color-mix(in srgb, var(--MI_THEME-success) 7%, var(--MI_THEME-panel)); }
.shortcut:hover { background: var(--MI_THEME-buttonHoverBg); text-decoration: none; }
.shortcut:focus-visible { outline: 2px solid var(--MI_THEME-focus); outline-offset: 2px; }
.distribution { display: flex; flex: 1; align-items: center; gap: 16px; padding: 8px var(--MI-cardPadding) var(--MI-cardPadding); }
.donut { position: relative; flex: 0 1 50%; max-width: 184px; height: 184px; min-width: 0; }
.donutValue { position: absolute; inset: 0; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 4px; pointer-events: none; }
.donutValue > strong { max-width: 60%; color: var(--MI_THEME-fgHighlighted); font-size: 1.9em; font-weight: 600; font-variant-numeric: tabular-nums; overflow-wrap: anywhere; text-align: center; }
.donutValue > span { color: var(--MI_THEME-fgTransparentWeak); font-size: .85em; }
.legend { display: flex; flex: 1; flex-direction: column; gap: 20px; min-width: 0; margin: 0; font-size: .9em; }
.legend > div { display: flex; flex-direction: column; gap: 6px; }
.legend dt { display: flex; align-items: center; gap: 6px; color: var(--MI_THEME-fgTransparentWeak); }
.legend dt > span { flex: 0 0 auto; width: 8px; height: 8px; border-radius: 2px; }
.legend dd { display: flex; flex-wrap: wrap; align-items: baseline; gap: 4px 10px; margin: 0 0 0 14px; font-variant-numeric: tabular-nums; }
.legend dd > strong { color: var(--MI_THEME-fgHighlighted); font-size: 1.4em; font-weight: 600; }
.legend dd > span { color: var(--MI_THEME-fgTransparentWeak); font-size: .95em; }
.pending { padding: 0 var(--MI-cardPadding); }
.pendingItem { display: flex; align-items: center; gap: 10px; min-height: 56px; color: var(--MI_THEME-fg); font-size: .95em; }
.pendingItem + .pendingItem { border-top: var(--MI-divider); }
.pendingItem > i { color: var(--MI_THEME-fgTransparentWeak); }
.pendingItem > span { flex: 1; }
.pendingItem small { display: block; margin-top: 4px; color: var(--MI_THEME-fgTransparentWeak); font-size: .9em; }
.pendingItem strong { font-size: 1.35em; font-weight: 600; font-variant-numeric: tabular-nums; }
.pendingItem:hover { color: var(--MI_THEME-accent); text-decoration: none; }
.pendingItem:focus-visible { outline: 2px solid var(--MI_THEME-focus); outline-offset: 2px; }
.configuration { margin-top: 8px; padding: 12px var(--MI-cardPadding) var(--MI-cardPadding); border-top: var(--MI-divider); }
.configuration h3 { margin: 0 0 10px; font-size: .95em; font-weight: 600; }
.settings, .runtime { display: flex; flex-direction: column; gap: 10px; margin: 0; font-size: .9em; }
.settings > div, .runtime > div { display: flex; justify-content: space-between; align-items: baseline; gap: 16px; }
.settings { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px 18px; }
.settings > div { flex-wrap: wrap; gap: 4px 8px; }
.settings > div:last-child { grid-column: 1 / -1; }
.settings dt, .runtime dt { flex-shrink: 0; color: var(--MI_THEME-fgTransparentWeak); }
.settings dd, .runtime dd { margin: 0; min-width: 0; text-align: end; overflow-wrap: anywhere; }
.runtime small { display: block; margin-top: 4px; color: var(--MI_THEME-fgTransparentWeak); font-size: .9em; line-height: 1.5; }
.runtime > div + div { padding-top: 10px; border-top: var(--MI-divider); }
.storage { margin-top: 20px; font-size: .9em; }
.storage > div { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 8px; color: var(--MI_THEME-fgTransparentWeak); }
.storage > p { margin: 8px 0 0; color: var(--MI_THEME-fgTransparentWeak); line-height: 1.6; }
.storage progress { margin-top: 10px; }
.tableContainer { overflow-x: auto; padding-top: 4px; }
.table { width: 100%; font-size: .9em; font-variant-numeric: tabular-nums; }
.table > :is(thead, tbody) > tr > :is(th, td) { padding: 12px 14px; white-space: nowrap; }
.table thead { background: var(--MI_THEME-panelHighlight); color: var(--MI_THEME-fgTransparentWeak); }
.table th { font-weight: 500; }
.table th:first-child { text-align: start; padding-inline-start: 20px; }
.table tbody tr:hover { background: var(--MI_THEME-buttonHoverBg); }
.table tbody tr:last-child > * { border-bottom: none; }
.badge { padding: 3px 6px; border-radius: 3px; color: var(--MI_THEME-success); background: color-mix(in srgb, var(--MI_THEME-success) 8%, transparent); font-size: .9em; }
.paused { color: var(--MI_THEME-warn); background: color-mix(in srgb, var(--MI_THEME-warn) 8%, transparent); }
.attention, .error { color: var(--MI_THEME-error); }
.error { margin: 0; font-size: .85em; }
.footnote { margin: 0; padding: var(--MI-cardPadding); border-top: var(--MI-divider); color: var(--MI_THEME-fgTransparentWeak); font-size: .85em; line-height: 1.6; }
.muted { color: var(--MI_THEME-fgTransparentWeak); font-size: .85em; }
.loading { display: grid; place-items: center; min-height: 210px; color: var(--MI_THEME-fgTransparentWeak); }

@container (max-width: 1040px) {
	.overviewColumns { grid-template-columns: repeat(2, minmax(0, 1fr)); }
	.overviewColumns > :first-child { grid-column: 1 / -1; }
	.heroCopy { max-width: none; }
	.heroVisual { display: none; }
}

@container (max-width: 760px) {
	.columns { grid-template-columns: minmax(0, 1fr); }
	.shortcuts { grid-template-columns: repeat(4, minmax(0, 1fr)); }
	.hero { min-height: 108px; }
	.distribution { min-height: 210px; }
}

@container (max-width: 460px) {
	.hero { gap: 12px; align-items: flex-start; }
	.panelHeader { padding-inline: var(--MI-cardPadding); }
	.panelBody { padding-inline: var(--MI-cardPadding); }
	.shortcuts { padding-inline: var(--MI-cardPadding); }
	.shortcut { font-size: .9em; }
}

</style>

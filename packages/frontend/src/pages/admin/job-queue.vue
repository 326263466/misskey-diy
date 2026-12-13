<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<PageWithHeader v-model:tab="tab" contentCard :tabs="headerTabs">
	<div class="_pageBody" :class="$style.content">
		<div v-if="tab === '-'" class="_gaps">
			<MkLoading v-if="queuesFetching"/>
			<MkError v-else-if="queuesError" @retry="fetchQueues"/>
			<MkAdminTable v-else :columns="tableColumns">
				<tr v-for="q in queueInfos" :key="q.name">
					<td class="_adminTableMain"><button type="button" class="_button _textButton" @click="tab = q.name">{{ i18n.ts._queue._types[q.name] }}</button></td>
					<td><span class="_adminTableStatus" :style="{ '--admin-statusColor': q.isPaused ? 'var(--MI_THEME-warn)' : 'var(--MI_THEME-success)' }">{{ q.isPaused ? i18n.ts._dashboard.paused : i18n.ts.enabled }}</span></td>
					<td class="_adminTableNumber" :class="{ [$style.success]: q.metrics.completed.meta.count > 0 }">{{ number(q.metrics.completed.meta.count) }}</td>
					<td class="_adminTableNumber" :class="{ [$style.error]: q.counts.failed > 0 }">{{ number(q.counts.failed) }}</td>
					<td class="_adminTableNumber" :class="{ [$style.active]: q.counts.active > 0 }">{{ number(q.counts.active) }}</td>
					<td class="_adminTableNumber">{{ number(q.counts.waiting) }}</td>
					<td class="_adminTableNumber" :class="{ [$style.warning]: q.counts.delayed > 0 }">{{ number(q.counts.delayed) }}</td>
					<td class="_adminTableActions">
						<button v-if="q.isPaused" type="button" class="_button _textButton" :disabled="!canOperateQueue" @click="resumeQueue(q.name)">{{ i18n.ts._queue.resumeQueue }}</button>
						<button v-else type="button" class="_button _textButton" :disabled="!canOperateQueue" @click="pauseQueue(q.name)">{{ i18n.ts._queue.pauseQueue }}</button>
					</td>
				</tr>
			</MkAdminTable>
		</div>
		<div v-else class="_gaps">
			<MkError v-if="queueStatsError && !queueInfo" @retry="fetchCurrentQueue"/>
			<MkLoading v-else-if="!queueInfo"/>
			<template v-else>
				<p v-if="queueStatsError" role="alert" :class="$style.error">{{ i18n.ts._queue.queueRefreshFailed }}</p>
				<section :class="$style.overviewPanel" class="_gaps">
					<div :class="$style.sectionHeader">
						<div :class="$style.sectionTitleGroup">
							<h2 :class="$style.sectionTitle">{{ i18n.tsx._queue.overviewOf({ name: i18n.ts._queue._types[tab] }) }}</h2>
							<span :class="$style.queueMeta">{{ queueInfo.qualifiedName }} · #{{ queueInfo.db.processId }}:{{ queueInfo.db.port }}</span>
						</div>
						<div class="_buttons">
							<MkButton small :disabled="!canOperateQueue" :wait="queueAction === 'promote'" @click="promoteAllJobs"><i class="ti ti-player-track-next" aria-hidden="true"></i> {{ i18n.ts._queue.promoteAllJobs }}</MkButton>
							<MkButton v-if="queueInfo.isPaused" small :disabled="!canOperateQueue" :wait="queueAction === 'resume'" @click="resumeQueue(tab)"><i class="ti ti-player-play" aria-hidden="true"></i> {{ i18n.ts._queue.resumeQueue }}</MkButton>
							<MkButton v-else small danger :disabled="!canOperateQueue" :wait="queueAction === 'pause'" @click="pauseQueue(tab)"><i class="ti ti-player-pause" aria-hidden="true"></i> {{ i18n.ts._queue.pauseQueue }}</MkButton>
							<MkButton small danger :disabled="!canOperateQueue || searchQuery.trim() !== ''" :wait="queueAction === 'clear'" @click="clearQueue"><i class="ti ti-trash" aria-hidden="true"></i> {{ i18n.ts._queue.emptyQueue }}</MkButton>
						</div>
					</div>

					<div class="_gaps">
						<XChart :dataSet="{ completed: queueInfo.metrics.completed.data, failed: queueInfo.metrics.failed.data }" :aspectRatio="5"/>
						<div :class="$style.statsGrid">
							<MkKeyValue>
								<template #key>{{ i18n.ts._queue.active }}</template>
								<template #value>{{ kmg(queueInfo.counts.active, 2) }}</template>
							</MkKeyValue>
							<MkKeyValue>
								<template #key>{{ i18n.ts._queue.delayed }}</template>
								<template #value>{{ kmg(queueInfo.counts.delayed, 2) }}</template>
							</MkKeyValue>
							<MkKeyValue>
								<template #key>{{ i18n.ts._queue.waiting }}</template>
								<template #value>{{ kmg(queueInfo.counts.waiting, 2) }}</template>
							</MkKeyValue>
							<MkKeyValue>
								<template #key>{{ i18n.ts._queue.clientsConnected }}</template>
								<template #value>{{ queueInfo.db.clients.connected }}</template>
							</MkKeyValue>
							<MkKeyValue>
								<template #key>{{ i18n.ts._queue.clientsBlocked }}</template>
								<template #value>{{ queueInfo.db.clients.blocked }}</template>
							</MkKeyValue>
							<MkKeyValue>
								<template #key>{{ i18n.ts._queue.memoryPeak }}</template>
								<template #value>{{ bytes(queueInfo.db.memory.peak, 1) }}</template>
							</MkKeyValue>
							<MkKeyValue>
								<template #key>{{ i18n.ts._queue.memoryTotal }}</template>
								<template #value>{{ bytes(queueInfo.db.memory.total, 1) }}</template>
							</MkKeyValue>
							<MkKeyValue>
								<template #key>{{ i18n.ts._queue.memoryUsed }}</template>
								<template #value>{{ bytes(queueInfo.db.memory.used, 1) }}</template>
							</MkKeyValue>
							<MkKeyValue>
								<template #key>{{ i18n.ts._queue.uptime }}</template>
								<template #value>{{ queueInfo.db.uptime }}</template>
							</MkKeyValue>
						</div>
					</div>
				</section>

				<section :class="$style.jobsSection" class="_gaps">
					<div :class="$style.sectionHeader">
						<div :class="$style.sectionTitleGroup">
							<h2 :class="$style.sectionTitle">{{ i18n.tsx._queue.jobsOf({ name: i18n.ts._queue._types[tab] }) }}</h2>
							<span :class="$style.queueMeta">{{ i18n.tsx._queue.counts({ active: kmg(queueInfo.counts.active, 2), delayed: kmg(queueInfo.counts.delayed, 2), waiting: kmg(queueInfo.counts.waiting, 2) }) }}</span>
						</div>
					</div>

					<MkTabs
						v-model:tab="jobState"
						:tabs="[{
							key: 'all',
							title: i18n.ts._queue.all,
							icon: 'ti ti-code-asterisk',
						}, {
							key: 'latest',
							title: i18n.ts._queue.latest,
							icon: 'ti ti-logs',
						}, {
							key: 'completed',
							title: i18n.ts._queue.completed,
							icon: 'ti ti-check',
						}, {
							key: 'failed',
							title: i18n.ts._queue.failed,
							icon: 'ti ti-circle-x',
						}, {
							key: 'active',
							title: i18n.ts._queue.active,
							icon: 'ti ti-player-play',
						}, {
							key: 'delayed',
							title: i18n.ts._queue.delayed,
							icon: 'ti ti-clock',
						}, {
							key: 'wait',
							title: i18n.ts._queue.waiting,
							icon: 'ti ti-hourglass-high',
						}]"
					/>

					<div class="_adminToolbar _adminListFilters">
						<MkInput
							v-model="searchQuery"
							:placeholder="i18n.ts.search"
							:aria-label="i18n.ts.search"
							type="search"
							class="_adminToolbarField"
							@compositionstart="searchComposing = true"
							@compositionend="searchComposing = false"
						>
							<template #prefix><i class="ti ti-search"></i></template>
						</MkInput>
						<div class="_adminToolbarActions">
							<MkButton small :disabled="!canOperateQueue" :wait="jobsFetching" @click="refreshJobs"><i class="ti ti-refresh" aria-hidden="true"></i> {{ i18n.ts._queue.refreshView }}</MkButton>
							<MkButton small danger :disabled="!canDeleteJobs" :wait="queueAction === 'clear'" @click="removeJobs"><i class="ti ti-trash" aria-hidden="true"></i> {{ i18n.ts._queue.removeJobs }}</MkButton>
						</div>
					</div>

					<p v-if="searchQuery.trim() !== ''" role="status" :class="$style.hint">{{ i18n.ts._queue.clearSearchToDelete }}</p>
					<p v-if="jobsError && jobs.length > 0" role="alert" :class="$style.error">{{ i18n.ts._queue.jobsRefreshFailed }}</p>
					<MkLoading v-if="jobsFetching && jobs.length === 0"/>
					<MkError v-else-if="jobsError && jobs.length === 0" @retry="refreshJobs"/>
					<MkResult v-else-if="jobs.length === 0" type="empty" :text="i18n.ts.noJobs"/>
					<div v-else class="_adminPanel">
						<MkAdminTable :columns="jobTableColumns">
							<tr v-for="job in jobs" :key="job.id" :class="$style.jobRow" @click="openJobFromRow(job, $event)">
								<td class="_monospace">
									<span v-if="job.opts.repeat != null">{{ i18n.ts._queue.repeat }}</span>
									<span v-else>#{{ job.id }}</span>
								</td>
								<td class="_adminTableMain"><span class="_adminTableText _monospace">{{ job.name }}</span></td>
								<td>
									<span class="_adminTableStatus" :style="{ '--admin-statusColor': getJobStatus(job).color }">
										{{ getJobStatus(job).label }}
									</span>
								</td>
								<td class="_adminTableNumber">
									<span v-if="typeof job.progress === 'number' && job.progress > 0">{{ Math.floor(job.progress) }}%</span>
									<span v-else-if="job.opts.attempts != null && job.opts.attempts > 0 && job.attempts > 1" :class="$style.warning">{{ job.attempts }}/{{ job.opts.attempts }}</span>
									<span v-else>-</span>
								</td>
								<td class="_adminTableDate"><MkTime :time="job.finishedOn ?? job.processedOn ?? job.timestamp" mode="absolute"/></td>
								<td class="_adminTableActions">
									<button type="button" class="_button _textButton" @click="selectedJob = job">{{ i18n.ts.details }}</button>
								</td>
							</tr>
						</MkAdminTable>
					</div>
				</section>
			</template>
		</div>
	</div>
</PageWithHeader>
<Teleport to="#misskey-popups" defer>
	<MkModalWindow
		v-if="selectedJob && tab !== '-'"
		ref="jobDialog"
		:width="720"
		headerIcon="ti ti-list-check"
		role="dialog"
		tabindex="-1"
		aria-modal="true"
		:aria-label="`${selectedJob.name} #${selectedJob.id}`"
		@close="jobDialog?.close()"
		@esc="jobDialog?.close()"
		@closed="selectedJob = null"
	>
		<template #header>{{ selectedJob.name }} · #{{ selectedJob.id }}</template>
		<XJobDetails
			:job="selectedJob"
			:queueType="tab"
			:visible="true"
			:inModal="true"
			:disabled="queueAction != null || jobsFetching || (busyJobs.size > 0 && !busyJobs.has(`${tab}:${selectedJob.id}`))"
			@updated="updateJob"
			@removed="removeJobFromList"
			@busyChanged="setJobBusy"
		/>
	</MkModalWindow>
</Teleport>
</template>

<script lang="ts" setup>
import MkAdminTable from '@/components/MkAdminTable.vue';
import { ref, computed, watch, inject, onActivated, onDeactivated, onBeforeUnmount, useTemplateRef } from 'vue';
import { queueTypes } from 'misskey-js';
import type * as Misskey from 'misskey-js';
import { REMOTE_SEARCH_DELAY } from '@/composables/use-search-query.js';
import { useInterval } from '@@/js/use-interval.js';
import XChart from './job-queue.chart.vue';
import XJobDetails from './job-queue.job-details.vue';
import * as os from '@/os.js';
import { i18n } from '@/i18n.js';
import { definePage } from '@/page.js';
import MkButton from '@/components/MkButton.vue';
import MkModalWindow from '@/components/MkModalWindow.vue';
import { misskeyApi } from '@/utility/misskey-api.js';
import MkTabs from '@/components/MkTabs.vue';
import MkKeyValue from '@/components/MkKeyValue.vue';
import kmg from '@/filters/kmg.js';
import number from '@/filters/number.js';
import MkInput from '@/components/MkInput.vue';
import bytes from '@/filters/bytes.js';
import { DI } from '@/di.js';
import { useRouter } from '@/router.js';

const tableColumns = [
	{ label: i18n.ts._adminTable.queue },
	{ label: i18n.ts.state },
	{ label: i18n.ts._queue.succeededTotal, labelClassName: '_adminTableNumber', title: i18n.ts._queue.succeededTotalDescription },
	{ label: i18n.ts._queue.failed, labelClassName: '_adminTableNumber' },
	{ label: i18n.ts._queue.active, labelClassName: '_adminTableNumber' },
	{ label: i18n.ts._queue.waiting, labelClassName: '_adminTableNumber' },
	{ label: i18n.ts._queue.delayed, labelClassName: '_adminTableNumber' },
	{ label: i18n.ts.operations, labelClassName: '_adminTableActions' },
];

const jobTableColumns = [
	{ label: 'ID' },
	{ label: i18n.ts.name },
	{ label: i18n.ts.state },
	{ label: i18n.ts._queue.progress, labelClassName: '_adminTableNumber' },
	{ label: i18n.ts.dateAndTime, labelClassName: '_adminTableDate' },
	{ label: i18n.ts.operations, labelClassName: '_adminTableActions' },
];

const props = defineProps<{ queue?: string }>();
type QueueType = typeof Misskey.queueTypes[number];
const router = useRouter();
const tab = computed<QueueType | '-'>({
	get: () => queueTypes.find(queue => queue === props.queue) ?? '-',
	set: queue => {
		if (queue === tab.value) return;
		if (queue === '-') {
			backToList();
		} else if (tab.value === '-') {
			router.push('/admin/job-queue', { query: { queue } });
		} else {
			// 切换队列复用详情历史项，后退仍回到列表。
			router.replace('/admin/job-queue', { query: { queue } });
		}
	},
});

function backToList() {
	const previous = router.historyRef.value[router.historyIndexRef.value - 1];
	if (previous?.resolved._parsedRoute.fullPath === '/admin/job-queue') {
		router.back();
	} else {
		// 直接打开或刷新详情时，也能返回队列列表。
		router.replace('/admin/job-queue');
	}
}

const jobState = ref<Misskey.entities.AdminQueueJobsRequest['state'][number] | 'all' | 'latest'>('all');
const jobs = ref<Misskey.entities.QueueJob[]>([]);
const selectedJob = ref<Misskey.entities.QueueJob | null>(null);
const jobDialog = useTemplateRef('jobDialog');
const jobsFetching = ref(true);
const jobsError = ref(false);
const queueInfos = ref<Misskey.entities.AdminQueueQueuesResponse>([]);
const queuesFetching = ref(true);
const queuesError = ref(false);
const queueInfo = ref<Misskey.entities.AdminQueueQueueStatsResponse | null>(null);
const queueStatsError = ref(false);
const searchQuery = ref('');
const searchComposing = ref(false);
let searchTimer: number | undefined;
let jobsController: AbortController | null = null;
const pageActive = inject(DI.pageActive, ref(true));
const componentActive = ref(true);
type QueueAction = 'clear' | 'promote' | 'pause' | 'resume';
const queueAction = ref<QueueAction | null>(null);
const busyJobs = ref(new Set<string>());
const canOperateQueue = computed(() => pageActive.value && componentActive.value && queueAction.value == null && busyJobs.value.size === 0 && (tab.value === '-' || !jobsFetching.value));
const canDeleteJobs = computed(() => canOperateQueue.value && jobState.value !== 'latest' && searchQuery.value.trim() === '');
let viewRevision = 0;
let queuesRequest = 0;
let queueStatsRequest = 0;
let jobsRequest = 0;

async function fetchQueues() {
	if (!pageActive.value || !componentActive.value) return false;
	const request = ++queuesRequest;
	queuesError.value = false;
	queuesFetching.value = queueInfos.value.length === 0;
	try {
		const result = await misskeyApi('admin/queue/queues');
		if (request !== queuesRequest) return false;
		queueInfos.value = result;
		return true;
	} catch {
		if (request === queuesRequest) queuesError.value = true;
		return false;
	} finally {
		if (request === queuesRequest) queuesFetching.value = false;
	}
}

async function fetchCurrentQueue() {
	const queue = tab.value;
	if (queue === '-' || !pageActive.value || !componentActive.value) return false;
	const request = ++queueStatsRequest;
	queueStatsError.value = false;
	try {
		const result = await misskeyApi('admin/queue/queue-stats', { queue });
		if (request !== queueStatsRequest || tab.value !== queue) return false;
		queueInfo.value = result;
		return true;
	} catch {
		if (request === queueStatsRequest && tab.value === queue) queueStatsError.value = true;
		return false;
	}
}

async function fetchJobs() {
	const queue = tab.value;
	if (queue === '-' || !pageActive.value || !componentActive.value || searchComposing.value) return false;
	window.clearTimeout(searchTimer);
	jobsController?.abort();
	const controller = new AbortController();
	jobsController = controller;
	const request = ++jobsRequest;
	jobsFetching.value = true;
	jobsError.value = false;
	const state = jobState.value;
	try {
		const result = await misskeyApi('admin/queue/jobs', {
			queue,
			state: state === 'all' ? ['completed', 'failed', 'active', 'delayed', 'wait'] : state === 'latest' ? ['completed', 'failed'] : [state],
			search: searchQuery.value.trim() || undefined,
		}, undefined, controller.signal).then((res: Misskey.entities.AdminQueueJobsResponse) => {
			if (state === 'all') {
				res.sort((a, b) => (a.processedOn ?? a.timestamp) > (b.processedOn ?? b.timestamp) ? -1 : 1);
			} else if (state === 'latest') {
				res.sort((a, b) => a.processedOn! > b.processedOn! ? -1 : 1);
			} else if (state === 'delayed') {
				res.sort((a, b) => (a.processedOn ?? a.timestamp) > (b.processedOn ?? b.timestamp) ? -1 : 1);
			}
			return res;
		});
		if (request !== jobsRequest || tab.value !== queue) return false;
		jobs.value = result;
		return true;
	} catch {
		if (!controller.signal.aborted && request === jobsRequest && tab.value === queue) jobsError.value = true;
		return false;
	} finally {
		if (request === jobsRequest && tab.value === queue) jobsFetching.value = false;
		if (jobsController === controller) jobsController = null;
	}
}

function invalidateRequests() {
	window.clearTimeout(searchTimer);
	jobsController?.abort();
	jobsController = null;
	queuesRequest++;
	queueStatsRequest++;
	jobsRequest++;
}

function refreshView() {
	if (tab.value === '-' || queueInfos.value.length === 0) {
		void fetchQueues();
	}
	if (tab.value !== '-') {
		void fetchCurrentQueue();
		void fetchJobs();
	}
}

watch(tab, () => {
	viewRevision++;
	invalidateRequests();
	queueInfo.value = null;
	jobs.value = [];
	selectedJob.value = null;
	refreshView();
}, { immediate: true, flush: 'sync' });

watch([pageActive, componentActive], ([isPageActive, isComponentActive]) => {
	viewRevision++;
	invalidateRequests();
	if (isPageActive && isComponentActive) refreshView();
}, { flush: 'sync' });

onActivated(() => { componentActive.value = true; });
onDeactivated(() => { componentActive.value = false; });

watch(jobState, () => {
	viewRevision++;
	void fetchJobs();
}, { flush: 'sync' });

watch([() => searchQuery.value.trim(), searchComposing], ([value, composing]) => {
	window.clearTimeout(searchTimer);
	jobsController?.abort();
	jobsController = null;
	viewRevision++;
	jobsRequest++;
	jobsFetching.value = false;
	if (composing) return;
	if (!value) { void fetchJobs(); return; }
	searchTimer = window.setTimeout(() => { void fetchJobs(); }, REMOTE_SEARCH_DELAY);
}, { flush: 'sync' });

useInterval(() => {
	if (tab.value === '-') {
		fetchQueues();
	} else {
		fetchCurrentQueue();
	}
}, 1000 * 10, {
	immediate: false,
	afterMounted: true,
});

onBeforeUnmount(() => {
	viewRevision++;
	invalidateRequests();
});

async function runQueueAction(action: QueueAction, queue: QueueType, operation: () => Promise<unknown>, successText: string, confirmation?: { title: string; text: string }) {
	const sourceTab = tab.value;
	if (!canOperateQueue.value || (sourceTab !== '-' && sourceTab !== queue)) return;
	const revision = viewRevision;
	const isCurrentView = () => tab.value === sourceTab && pageActive.value && componentActive.value;
	queueAction.value = action;
	try {
		if (confirmation) {
			const { canceled } = await os.confirm({ admin: true, type: 'warning', ...confirmation, okText: confirmation.title, cancelText: i18n.ts.cancel });
			if (canceled || revision !== viewRevision || !isCurrentView()) return;
		}
		await operation();
		if (!pageActive.value || !componentActive.value || (tab.value !== '-' && tab.value !== queue)) return;
		// 先完成写入，再读取同一队列；旧的读取结果不能覆盖操作后的状态。
		invalidateRequests();
		const refreshRevision = viewRevision;
		const refreshed = tab.value === '-' ? await fetchQueues() : (await Promise.all([fetchCurrentQueue(), fetchJobs()])).every(Boolean);
		if (refreshRevision === viewRevision && isCurrentView()) os.toast(refreshed ? successText : i18n.ts._queue.operationQueueRefreshFailed, refreshed ? 'success' : 'warning');
	} catch {
		// apiWithDialog 已提示失败，不刷新或丢弃原列表。
	} finally {
		queueAction.value = null;
	}
}

function clearQueue() {
	const queue = tab.value;
	if (queue === '-' || searchQuery.value.trim() !== '') return;
	return runQueueAction('clear', queue, () => os.apiWithDialog('admin/queue/clear', { queue, state: '*' }), i18n.ts.cleared, {
		title: i18n.ts._queue.emptyQueue,
		text: i18n.tsx._queue.clearQueueConfirm({ name: i18n.ts._queue._types[queue] }),
	});
}

function promoteAllJobs() {
	const queue = tab.value;
	if (queue === '-') return;
	return runQueueAction('promote', queue, () => os.apiWithDialog('admin/queue/promote-jobs', { queue }), i18n.ts._queue.jobsPromoted, {
		title: i18n.ts._queue.promoteAllJobs,
		text: i18n.tsx._queue.promoteJobsConfirm({ name: i18n.ts._queue._types[queue] }),
	});
}

function pauseQueue(queue: QueueType) {
	return runQueueAction('pause', queue, () => os.apiWithDialog('admin/queue/pause', { queue }), i18n.ts._queue.queuePaused, {
		title: i18n.ts._queue.pauseQueue,
		text: i18n.tsx._queue.pauseQueueConfirm({ name: i18n.ts._queue._types[queue] }),
	});
}

function resumeQueue(queue: QueueType) {
	return runQueueAction('resume', queue, () => os.apiWithDialog('admin/queue/resume', { queue }), i18n.ts._queue.queueResumed, {
		title: i18n.ts._queue.resumeQueue,
		text: i18n.ts._queue._types[queue],
	});
}

function removeJobs() {
	const queue = tab.value;
	const state = jobState.value;
	if (queue === '-' || !canDeleteJobs.value || state === 'latest') return;
	return runQueueAction('clear', queue, () => os.apiWithDialog('admin/queue/clear', { queue, state: state === 'all' ? '*' : state }), i18n.ts.cleared, {
		title: i18n.ts._queue.removeJobs,
		text: state === 'all'
			? i18n.tsx._queue.clearQueueConfirm({ name: i18n.ts._queue._types[queue] })
			: i18n.tsx._queue.removeJobsConfirm({ name: i18n.ts._queue._types[queue], state: state === 'wait' ? i18n.ts._queue.waiting : i18n.ts._queue[state] }),
	});
}

function refreshJobs() {
	if (canOperateQueue.value) void fetchJobs();
}

function setJobBusy(queue: QueueType, jobId: string, busy: boolean) {
	const key = `${queue}:${jobId}`;
	if (busy) busyJobs.value.add(key);
	else busyJobs.value.delete(key);
}

function updateJob(queue: QueueType, job: Misskey.entities.QueueJob) {
	if (tab.value !== queue) return;
	const index = jobs.value.findIndex(item => item.id === job.id);
	if (index !== -1) jobs.value[index] = job;
	if (selectedJob.value?.id === job.id) selectedJob.value = job;
	void fetchCurrentQueue();
	// 重试可能改变任务所属状态，重新按当前筛选读取列表。
	void fetchJobs();
}

function removeJobFromList(queue: QueueType, jobId: string) {
	if (tab.value !== queue) return;
	jobsRequest++;
	jobsFetching.value = false;
	jobs.value = jobs.value.filter(job => job.id !== jobId);
	if (selectedJob.value?.id === jobId) jobDialog.value?.close();
	void fetchCurrentQueue();
}

function openJobFromRow(job: Misskey.entities.QueueJob, event: MouseEvent) {
	if (!(event.target instanceof Element) || event.target.closest('a, button') || window.getSelection()?.isCollapsed === false) return;
	selectedJob.value = job;
}

function getJobStatus(job: Misskey.entities.QueueJob) {
	if (job.finishedOn != null && job.isFailed) {
		return { label: i18n.ts._queue.failed, color: 'var(--MI_THEME-error)' };
	}
	if (job.finishedOn != null) {
		return { label: i18n.ts._queue.completed, color: 'var(--MI_THEME-success)' };
	}
	if (job.delay > 0) {
		return { label: i18n.ts._queue.delayed, color: 'var(--MI_THEME-warn)' };
	}
	if (job.processedOn != null) {
		return { label: i18n.ts._queue.active, color: 'var(--MI_THEME-accent)' };
	}
	return { label: i18n.ts._queue.waiting, color: 'var(--MI_THEME-fgTransparentWeak)' };
}

const headerTabs = computed<{
	key: string;
	title: string;
	icon?: string;
}[]>(() => [{
	key: '-',
	title: i18n.ts._adminMenu.jobs,
	icon: 'ti ti-list-check',
}, ...queueInfos.value.map(({ name: q }) => ({
	key: q,
	title: i18n.ts._queue._types[q],
}))]);

definePage(() => ({
	title: i18n.ts._adminMenu.jobs,
	icon: 'ti ti-clock-play',
	needWideArea: true,
}));
</script>

<style lang="scss" module>
.content {
	min-width: 0;
}

.overviewPanel,
.jobsSection {
	min-width: 0;
}

.jobsSection {
	padding-top: var(--MI-margin);
	border-top: var(--MI-divider);
}

.sectionHeader {
	display: flex;
	flex-wrap: wrap;
	align-items: center;
	justify-content: space-between;
	gap: 12px;
}

.sectionTitleGroup {
	display: flex;
	flex-wrap: wrap;
	align-items: baseline;
	gap: 8px 12px;
	min-width: 0;
}

.sectionTitle {
	margin: 0;
	font-size: 1em;
	font-weight: 600;
}

.queueMeta {
	font-size: 0.85em;
	color: var(--MI_THEME-fgTransparentWeak);
}

.statsGrid {
	display: grid;
	grid-template-columns: repeat(auto-fill, minmax(min(180px, 100%), 1fr));
	gap: 12px;
}

.hint {
	margin: 0;
	font-size: 0.9em;
	color: var(--MI_THEME-fgTransparentWeak);
}

.jobRow {
	cursor: pointer;
}

.error {
	color: var(--MI_THEME-error);
}

.success {
	color: var(--MI_THEME-success);
}

.active {
	color: var(--MI_THEME-accent);
}

.warning {
	color: var(--MI_THEME-warn);
}
</style>

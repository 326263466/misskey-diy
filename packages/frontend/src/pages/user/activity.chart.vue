<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<XBars :series="series" :days="days" :asOf="asOf" :loading="loading" :failed="failed" @retry="load"/>
</template>

<script lang="ts" setup>
import { computed, onMounted, onUnmounted, ref, shallowRef, watch } from 'vue';
import type { entities } from 'misskey-js';
import XBars from './activity.bars.vue';
import type { ActivityBarSeries } from './activity.bars.vue';
import { misskeyApi } from '@/utility/misskey-api.js';
import { i18n } from '@/i18n.js';

const props = defineProps<{
	kind: 'notes' | 'following' | 'pv';
	user: entities.User;
	refreshKey?: number;
}>();

const days = computed(() => props.kind === 'notes' ? 50 : 30);
const series = shallowRef<ActivityBarSeries[] | null>(null);
const asOf = shallowRef(new Date());
const loading = ref(false);
const failed = ref(false);
let controller: AbortController | undefined;

async function fetchSeries(now: Date, signal: AbortSignal): Promise<ActivityBarSeries[]> {
	// 接口按游标的下一天取范围；取 UTC 日起点前 1ms，使首尾都覆盖目标日期。
	const offset = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()) - 1;
	const params = { userId: props.user.id, limit: days.value, span: 'day' as const, offset };
	switch (props.kind) {
		case 'notes': {
			const raw = await misskeyApi('charts/user/notes', params, undefined, signal);
			return [
				{ name: i18n.ts._chartSeries.inc, data: raw.inc, color: 0 },
				{ name: i18n.ts._chartSeries.dec, data: raw.dec, color: 1 },
			];
		}
		case 'following': {
			const raw = await misskeyApi('charts/user/following', params, undefined, signal);
			return [
				{ name: i18n.ts.followingCount, data: raw.local.followings.total.map((value, index) => value + raw.remote.followings.total[index]), color: 0, type: 'line' },
				{ name: i18n.ts.followersCount, data: raw.local.followers.total.map((value, index) => value + raw.remote.followers.total[index]), color: 1, type: 'line' },
			];
		}
		case 'pv': {
			const raw = await misskeyApi('charts/user/pv', params, undefined, signal);
			return [
				// 去重账号/IP 与查看次数分别成组，未登录来源按 IP 去重。
				{ name: i18n.ts._chartSeries.uniquePvUser, data: raw.upv.user, color: 0, stack: 'unique' },
				{ name: i18n.ts._chartSeries.uniquePvVisitor, data: raw.upv.visitor, color: 0, stack: 'unique', light: true },
				{ name: i18n.ts._chartSeries.pvUser, data: raw.pv.user, color: 1, stack: 'total' },
				{ name: i18n.ts._chartSeries.pvVisitor, data: raw.pv.visitor, color: 1, stack: 'total', light: true },
			];
		}
	}
}

async function load() {
	controller?.abort();
	controller = new AbortController();
	const { signal } = controller;
	const now = new Date();
	loading.value = true;
	failed.value = false;
	try {
		const result = await fetchSeries(now, AbortSignal.any([signal, AbortSignal.timeout(20_000)]));
		if (signal.aborted) return;
		series.value = result;
		asOf.value = now;
	} catch {
		if (!signal.aborted) failed.value = true;
	} finally {
		if (!signal.aborted) loading.value = false;
	}
}

watch([() => props.user.id, () => props.kind], () => {
	series.value = null;
	void load();
});
watch(() => props.refreshKey, load);
onMounted(load);
onUnmounted(() => controller?.abort());
</script>

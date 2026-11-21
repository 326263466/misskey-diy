<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<XBars :series="series" :days="chartLimit" :asOf="asOf" :loading="loading" :failed="failed" @retry="load"/>
</template>

<script lang="ts" setup>
import { onMounted, onUnmounted, ref, shallowRef, watch } from 'vue';
import * as Misskey from 'misskey-js';
import XBars from './activity.bars.vue';
import type { ActivityBarSeries } from './activity.bars.vue';
import { misskeyApi } from '@/utility/misskey-api.js';
import { i18n } from '@/i18n.js';

const props = defineProps<{
	user: Misskey.entities.User;
	refreshKey?: number;
}>();

const chartLimit = 50;
const series = shallowRef<ActivityBarSeries[] | null>(null);
const asOf = shallowRef(new Date());
const loading = ref(false);
const failed = ref(false);
let disposed = false;
let request = 0;
let controller: AbortController | null = null;

async function load() {
	const current = ++request;
	controller?.abort();
	controller = new AbortController();
	const now = new Date();
	// 接口按游标的下一天取范围；取 UTC 日起点前 1ms，使首尾都覆盖目标日期。
	const offset = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()) - 1;
	loading.value = true;
	failed.value = false;
	try {
		const raw = await misskeyApi('charts/user/notes', { userId: props.user.id, limit: chartLimit, span: 'day', offset }, undefined, AbortSignal.any([controller.signal, AbortSignal.timeout(20_000)]));
		if (disposed || current !== request) return;
		series.value = [
			// 类型和含文件统计会重叠；新增、删除直接使用各自的事件计数。
			{ name: i18n.ts._chartSeries.inc, data: raw.inc, color: 0 },
			{ name: i18n.ts._chartSeries.dec, data: raw.dec, color: 1 },
		];
		asOf.value = now;
	} catch {
		if (!disposed && current === request) failed.value = true;
	} finally {
		if (!disposed && current === request) loading.value = false;
	}
}

watch(() => props.user.id, () => { series.value = null; void load(); });
watch(() => props.refreshKey, () => { void load(); });
onMounted(() => { void load(); });

onUnmounted(() => {
	disposed = true;
	request++;
	controller?.abort();
});
</script>

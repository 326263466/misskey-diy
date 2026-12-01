<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<PageWithHeader contentCard>
	<div class="_pageBody">
		<MkUserList v-if="channelName != null" :paginator="paginator" pageEmpty/>
		<MkError v-else-if="error" page @retry="reload++"/>
		<MkLoading v-else/>
	</div>
</PageWithHeader>
</template>

<script lang="ts" setup>
import { computed, inject, markRaw, ref, watch } from 'vue';
import { DI } from '@/di.js';
import MkUserList from '@/components/MkUserList.vue';
import { i18n } from '@/i18n.js';
import { definePage, usePageResourceError } from '@/page.js';
import { misskeyApi } from '@/utility/misskey-api.js';
import { PagedPaginator } from '@/utility/paged-paginator.js';
import { handleDirectCircleEntry } from '@/utility/circle-admission.js';
import { useRouter } from '@/router.js';

const props = defineProps<{
	channelId: string;
}>();

const channelName = ref<string | null>(null);
const error = ref<unknown>(null);
const reload = ref(0);
usePageResourceError(error, 'NO_SUCH_CHANNEL');
const router = useRouter();
const pageActive = inject(DI.pageActive, ref(true));

const paginator = markRaw(new PagedPaginator('channels/participants', {
	pageSize: 30,
	computedParams: computed(() => ({
		channelId: props.channelId,
	})),
}));

watch([() => props.channelId, pageActive, reload], async ([channelId, active], _, onCleanup) => {
	const controller = new AbortController();
	onCleanup(() => controller.abort());
	channelName.value = null;
	error.value = null;
	if (!active) return;
	const channel = await misskeyApi('channels/show', { channelId, detail: false }, undefined, controller.signal).catch(err => {
		if (!controller.signal.aborted && pageActive.value) error.value = err;
		return null;
	});
	if (!channel || controller.signal.aborted || !pageActive.value) return;
	if (!channel.canRead) { await handleDirectCircleEntry(router, channel); return; }
	channelName.value = channel.name;
}, { immediate: true });

definePage(() => ({
	title: i18n.ts._channel.members,
	subtitle: channelName.value ?? undefined,
	icon: 'ti ti-users',
}));
</script>

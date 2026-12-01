<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<PageWithHeader :embedded="mobileLayout" :actions="headerActions">
	<div class="_pageBody">
		<MkError v-if="error" page @retry="fetchList"/>
		<MkStreamingNotesTimeline v-else
			ref="tlEl" :key="listId"
			pageEmpty
			src="list"
			:list="listId"
			:sound="true"
		/>
	</div>
</PageWithHeader>
</template>

<script lang="ts" setup>
import { computed, inject, watch, ref } from 'vue';
import type { Ref } from 'vue';
import * as Misskey from 'misskey-js';
import MkStreamingNotesTimeline from '@/components/MkStreamingNotesTimeline.vue';
import { misskeyApi } from '@/utility/misskey-api.js';
import { definePage, usePageResourceError } from '@/page.js';
import { i18n } from '@/i18n.js';
import { useRouter } from '@/router.js';
import { deviceKind } from '@/utility/device-kind.js';

const router = useRouter();
const mobileLayout = inject<Readonly<Ref<boolean>>>('mobileLayout', computed(() => deviceKind === 'smartphone' || window.innerWidth <= 500));

const props = defineProps<{
	listId: string;
}>();

const list = ref<Misskey.entities.UserList | null>(null);
const error = ref<unknown>(null);
usePageResourceError(error, 'NO_SUCH_LIST');

async function fetchList() {
	const listId = props.listId;
	error.value = null;
	try {
		const result = await misskeyApi('users/lists/show', { listId });
		if (props.listId === listId) list.value = result;
	} catch (err) {
		if (props.listId === listId) error.value = err;
	}
}

watch(() => props.listId, fetchList, { immediate: true });

function settings() {
	router.push('/my/lists/:listId', {
		params: {
			listId: props.listId,
		}
	});
}

const headerActions = computed(() => list.value ? [{
	icon: 'ti ti-settings',
	text: i18n.ts.settings,
	handler: settings,
}] : []);

definePage(() => ({
	title: list.value ? list.value.name : i18n.ts.lists,
	documentTitle: list.value?.name ?? null,
	icon: 'ti ti-users-group',
}));
</script>

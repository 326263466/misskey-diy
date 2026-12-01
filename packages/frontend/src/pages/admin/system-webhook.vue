<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<SearchMarker path="/admin/system-webhook" :label="i18n.ts.systemWebhook" :keywords="['webhook']" icon="ti ti-webhook" style="height: 100%;">
	<PageWithHeader contentCard paginationFooter>
		<template #header-actions>
			<div class="_adminToolbar _adminHeaderToolbar">
				<SearchMarker class="_adminToolbarActions">
					<MkButton small primary @click="onCreateWebhookClicked">
						<i class="ti ti-plus" aria-hidden="true"></i> <SearchLabel>{{ i18n.ts._webhookSettings.createWebhook }}</SearchLabel>
					</MkButton>
				</SearchMarker>
			</div>
		</template>
		<div class="_pageBody">
			<div class="_adminToolbar _adminListFilters" role="group" :aria-label="i18n.ts.filter">
				<MkInput v-model="filterText" class="_adminToolbarField" type="search" :placeholder="i18n.ts.search">
					<template #prefix><i class="ti ti-search" aria-hidden="true"></i></template>
				</MkInput>
			</div>
			<div class="_gaps_m">
				<div class="_adminPanel">
					<MkPaginationBar v-slot="{ items }" v-model:page="page" :items="filteredWebhooks" inPageFooter>
							<MkAdminTable :columns="tableColumns" :empty="filteredWebhooks.length === 0">
								<XItem v-for="item in items" :key="item.id" :entity="item" @edit="onEditButtonClicked" @delete="onDeleteButtonClicked"/>
							</MkAdminTable>
					</MkPaginationBar>
				</div>
			</div>
		</div>
	</PageWithHeader>
</SearchMarker>
</template>

<script lang="ts" setup>
import MkAdminTable from '@/components/MkAdminTable.vue';
import { computed, onMounted, ref, watch } from 'vue';
import { entities } from 'misskey-js';
import XItem from './system-webhook.item.vue';
import { definePage } from '@/page.js';
import { i18n } from '@/i18n.js';
import MkButton from '@/components/MkButton.vue';
import MkInput from '@/components/MkInput.vue';
import MkPaginationBar from '@/components/MkPaginationBar.vue';
import { misskeyApi } from '@/utility/misskey-api.js';
import { showSystemWebhookEditorDialog } from '@/components/MkSystemWebhookEditor.impl.js';
import * as os from '@/os.js';

const tableColumns = [
	{ label: i18n.ts.name },
	{ label: i18n.ts._adminTable.url },
	{ label: i18n.ts.state },
	{ label: i18n.ts.latestStatus },
	{ label: i18n.ts.lastCommunication },
	{ label: i18n.ts.operations, labelClassName: '_adminTableActions' },
];

const webhooks = ref<entities.SystemWebhook[]>([]);
const filterText = ref('');
const page = ref(1);
const filteredWebhooks = computed(() => {
	const query = filterText.value.trim().toLowerCase();
	return query === '' ? webhooks.value : webhooks.value.filter(webhook => `${webhook.name} ${webhook.url}`.toLowerCase().includes(query));
});

watch(filterText, () => { page.value = 1; });

async function onCreateWebhookClicked() {
	await showSystemWebhookEditorDialog({
		mode: 'create',
	});

	await fetchWebhooks();
}

async function onEditButtonClicked(webhook: entities.SystemWebhook) {
	await showSystemWebhookEditorDialog({
		mode: 'edit',
		id: webhook.id,
	});

	await fetchWebhooks();
}

async function onDeleteButtonClicked(webhook: entities.SystemWebhook) {
	const result = await os.confirm({
		admin: true,
		type: 'warning',
		title: i18n.ts._webhookSettings.deleteConfirm,
	});
	if (!result.canceled) {
		// 失败提示由 apiWithDialog 处理
		await os.apiWithDialog('admin/system-webhook/delete', {
			id: webhook.id,
		});
		await fetchWebhooks();
	}
}

async function fetchWebhooks() {
	const result = await misskeyApi('admin/system-webhook/list', {});
	webhooks.value = result.sort((a, b) => a.id.localeCompare(b.id));
}

onMounted(async () => {
	await fetchWebhooks();
});

definePage(() => ({
	title: i18n.ts.systemWebhook,
	icon: 'ti ti-webhook',
}));
</script>

<style module lang="scss">

</style>

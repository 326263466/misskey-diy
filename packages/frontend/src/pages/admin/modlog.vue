<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<PageWithHeader contentCard paginationFooter>
	<template #header-actions>
		<div class="_adminToolbar _adminHeaderToolbar">
			<MkSelect v-model="type" :items="typeDef" class="_adminToolbarField" style="--admin-fieldWidth: 200px;">
				<template #label>{{ i18n.ts.type }}</template>
			</MkSelect>
			<MkInput v-model="moderatorId" type="search" class="_adminToolbarField" style="--admin-fieldWidth: 200px;" @compositionstart="searchComposing = true" @compositionend="searchComposing = false">
				<template #label>{{ i18n.ts.moderator }}(ID)</template>
			</MkInput>
			<MkInput v-model="search" type="search" :placeholder="i18n.ts.search" class="_adminToolbarField" @compositionstart="searchComposing = true" @compositionend="searchComposing = false">
				<template #prefix><i class="ti ti-search" aria-hidden="true"></i></template>
			</MkInput>
			<MkSelect v-model="sort" :items="sortItems" class="_adminToolbarField">
				<template #label>{{ i18n.ts.sort }}</template>
			</MkSelect>
			<div class="_adminToolbarActions">
				<MkButton small :aria-label="i18n.ts.dateAndTime" @click="selectDate"><i class="ti ti-calendar-clock" aria-hidden="true"></i></MkButton>
				<MkButton v-if="date != null" small :aria-label="i18n.ts.clear" @click="date = null"><i class="ti ti-x" aria-hidden="true"></i></MkButton>
				<MkButton small :aria-label="i18n.ts.reload" :wait="paginator.fetching.value" :minWait="400" @click="paginator.reload()"><i class="ti ti-refresh" aria-hidden="true"></i></MkButton>
			</div>
		</div>
	</template>
	<div class="_pageBody">
		<div class="_gaps">
			<div class="_adminPanel">
				<MkPagination v-slot="{ items }" :paginator="paginator" pageEmpty inPageFooter>
					<div class="_adminTableContainer">
						<table class="_adminTable">
							<thead>
								<tr>
									<th scope="col">{{ i18n.ts._adminTable.action }}</th>
									<th scope="col">{{ i18n.ts.target }}</th>
									<th scope="col">{{ i18n.ts._adminTable.actor }}</th>
									<th scope="col">{{ i18n.ts._adminTable.time }}</th>
									<th scope="col" class="_adminTableActions">{{ i18n.ts.operations }}</th>
								</tr>
							</thead>
							<XModLog v-for="log in getLogs(items)" :key="log.id" :log="log"/>
						</table>
					</div>
				</MkPagination>
			</div>
		</div>
	</div>
</PageWithHeader>
</template>

<script lang="ts" setup>
import { computed, ref, markRaw } from 'vue';
import * as Misskey from 'misskey-js';
import XModLog from './modlog.ModLog.vue';
import MkSelect from '@/components/MkSelect.vue';
import MkInput from '@/components/MkInput.vue';
import { i18n } from '@/i18n.js';
import { definePage } from '@/page.js';
import { useMkSelect } from '@/composables/use-mkselect.js';
import MkPagination from '@/components/MkPagination.vue';
import MkButton from '@/components/MkButton.vue';
import MkDialog from '@/components/MkDialog.vue';
import { PagedPaginator } from '@/utility/paged-paginator.js';
import { useSearchQuery } from '@/composables/use-search-query.js';
import { formatDateTimeString } from '@/utility/format-time-string.js';
import * as os from '@/os.js';

const {
	model: type,
	def: typeDef,
} = useMkSelect({
	items: [
		{ label: i18n.ts.all, value: null },
		...Misskey.moderationLogTypes.map(t => ({ label: i18n.ts._moderationLogTypes[t] ?? t, value: t })),
	],
	initialValue: null,
});
const moderatorId = ref('');
const searchComposing = ref(false);
const filteredModeratorId = useSearchQuery(moderatorId, undefined, searchComposing);
const search = ref('');
const filteredSearch = useSearchQuery(search, undefined, searchComposing);
const sort = ref<'newest' | 'oldest'>('newest');
const sortItems = [
	{ value: 'newest', label: i18n.ts._order.newest },
	{ value: 'oldest', label: i18n.ts._order.oldest },
];
const date = ref<number | null>(null);

async function selectDate() {
	const selectedDate = new Date(date.value ?? Date.now());
	if (date.value != null) selectedDate.setDate(selectedDate.getDate() - 1);
	const { dispose } = os.popup(MkDialog, {
		title: i18n.ts.dateAndTime,
		input: { type: 'date', default: formatDateTimeString(selectedDate, 'yyyy-MM-dd') },
	}, {
		done: ({ canceled, result }) => {
			if (canceled || typeof result !== 'string' || !result) return;
			const selected = new Date(`${result}T00:00:00`);
			selected.setDate(selected.getDate() + 1);
			if (Number.isFinite(selected.getTime())) date.value = selected.getTime();
		},
		closed: () => dispose(),
	});
}

const paginator = markRaw(new PagedPaginator('admin/show-moderation-logs', {
	pageSize: 20,
	computedParams: computed(() => ({
		type: type.value,
		userId: filteredModeratorId.value.trim() || null,
		search: filteredSearch.value || null,
		sort: sort.value,
		date: date.value,
	})),
}));

function getLogs(items: typeof paginator.items.value): Misskey.entities.ModerationLog[] {
	return items.map(log => log as Misskey.entities.ModerationLog);
}

definePage(() => ({
	title: i18n.ts.moderationLogs,
	icon: 'ti ti-list-search',
}));
</script>

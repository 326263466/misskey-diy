<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<PageWithHeader contentCard>
	<div class="_pageBody">
		<MkSuspense v-slot="{ result: database }" :p="databasePromiseFactory">
			<MkPaginationBar v-slot="{ items }" :items="database" class="_adminPanel">
				<MkAdminTable :columns="tableColumns">
					<tr v-for="table in items" :key="table[0]">
						<td class="_adminTableMain"><span class="_adminTableText _selectable">{{ table[0] }}</span></td>
						<td class="_adminTableNumber">{{ bytes(table[1].size) }}</td>
						<td class="_adminTableNumber">{{ i18n.tsx.nRecords({ n: number(table[1].count) }) }}</td>
					</tr>
				</MkAdminTable>
			</MkPaginationBar>
		</MkSuspense>
	</div>
</PageWithHeader>
</template>

<script lang="ts" setup>
import MkAdminTable from '@/components/MkAdminTable.vue';
import { misskeyApi } from '@/utility/misskey-api.js';
import bytes from '@/filters/bytes.js';
import number from '@/filters/number.js';
import { i18n } from '@/i18n.js';
import { definePage } from '@/page.js';
import MkPaginationBar from '@/components/MkPaginationBar.vue';

const tableColumns = [
	{ label: i18n.ts.name },
	{ label: i18n.ts.size, labelClassName: '_adminTableNumber' },
	{ label: i18n.ts.statistics, labelClassName: '_adminTableNumber' },
];

const databasePromiseFactory = () => misskeyApi('admin/get-table-stats').then(res => Object.entries(res).sort((a, b) => b[1].size - a[1].size));

definePage(() => ({
	title: i18n.ts._adminMenu.database,
	icon: 'ti ti-database',
}));
</script>

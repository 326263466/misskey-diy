<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<PageWithHeader contentCard paginationFooter>
	<div class="_pageBody">
		<div class="_adminToolbar _adminListFilters" role="group" :aria-label="i18n.ts.abuseReports">
			<MkSelect v-model="state" :items="stateDef" class="_adminToolbarField" style="--admin-fieldWidth: 120px;">
				<template #label>{{ i18n.ts.state }}</template>
			</MkSelect>
			<MkSelect v-model="targetUserOrigin" :items="targetUserOriginDef" class="_adminToolbarField" style="--admin-fieldWidth: 120px;">
				<template #label>{{ i18n.ts.reporteeOrigin }}</template>
			</MkSelect>
			<MkSelect v-model="reporterOrigin" :items="reporterOriginDef" class="_adminToolbarField" style="--admin-fieldWidth: 120px;">
				<template #label>{{ i18n.ts.reporterOrigin }}</template>
			</MkSelect>
			<div class="_adminToolbarActions">
				<MkButton small @click="notificationSettingsOpen = true">{{ i18n.ts.abuseReportNotificationSettings }}</MkButton>
			</div>
		</div>
		<div :class="$style.root" class="_gaps">
			<MkTip k="abuses">
				{{ i18n.ts._abuseUserReport.resolveTutorial }}
			</MkTip>

			<div class="_adminPanel">
				<MkPagination v-slot="{items}" :paginator="paginator" pageEmpty inPageFooter>
					<MkAdminTable :tableClass="$style.table" :columns="tableColumns">
						<template #colgroup>
							<colgroup>
								<col :class="$style.userColumn"/>
								<col :class="$style.statusColumn"/>
								<col/>
								<col :class="$style.reporterColumn"/>
								<col :class="$style.dateColumn"/>
								<col :class="$style.actionsColumn"/>
							</colgroup>
						</template>
						<template #body>
							<XAbuseReport v-for="report in items" :key="report.id" :report="report" table @resolved="resolved" @refresh="paginator.reload()"/>
						</template>
					</MkAdminTable>
				</MkPagination>
			</div>
		</div>
	</div>
</PageWithHeader>
<Teleport to="#misskey-popups" defer>
	<MkModalWindow
		v-if="notificationSettingsOpen"
		ref="notificationSettingsWindow"
		:width="720"
		:aria-label="i18n.ts.abuseReportNotificationSettings"
		@close="notificationSettingsWindow?.close()"
		@esc="notificationSettingsWindow?.close()"
		@closed="notificationSettingsOpen = false"
	>
		<template #header>{{ i18n.ts.abuseReportNotificationSettings }}</template>
		<XNotificationRecipient inModal/>
	</MkModalWindow>
</Teleport>
</template>

<script lang="ts" setup>
import MkAdminTable from '@/components/MkAdminTable.vue';
import { computed, defineAsyncComponent, markRaw, ref, useTemplateRef } from 'vue';
import MkSelect from '@/components/MkSelect.vue';
import MkModalWindow from '@/components/MkModalWindow.vue';
import MkPagination from '@/components/MkPagination.vue';
import XAbuseReport from '@/components/MkAbuseReport.vue';
import { i18n } from '@/i18n.js';
import { definePage } from '@/page.js';
import { useMkSelect } from '@/composables/use-mkselect.js';
import MkButton from '@/components/MkButton.vue';
import { PagedPaginator } from '@/utility/paged-paginator.js';
import { ABUSE_REPORT_ICON } from '@/utility/abuse-report.js';

const XNotificationRecipient = defineAsyncComponent(() => import('./abuse-report/notification-recipient.vue'));
const notificationSettingsOpen = ref(false);
const notificationSettingsWindow = useTemplateRef('notificationSettingsWindow');

const tableColumns = [
	{ label: i18n.ts._abuseUserReport.reportedUser },
	{ label: i18n.ts.state },
	{ label: i18n.ts._adminTable.reason },
	{ label: i18n.ts.reporter },
	{ label: i18n.ts._adminTable.createdAt },
	{ label: i18n.ts.operations, labelClassName: '_adminTableActions' },
];

const {
	model: state,
	def: stateDef,
} = useMkSelect({
	items: [
		{ label: i18n.ts.all, value: 'all' },
		{ label: i18n.ts.unresolved, value: 'unresolved' },
		{ label: i18n.ts.resolved, value: 'resolved' },
	],
	initialValue: 'unresolved',
});
const {
	model: reporterOrigin,
	def: reporterOriginDef,
} = useMkSelect({
	items: [
		{ label: i18n.ts.all, value: 'combined' },
		{ label: i18n.ts.local, value: 'local' },
		{ label: i18n.ts.remote, value: 'remote' },
	],
	initialValue: 'combined',
});
const {
	model: targetUserOrigin,
	def: targetUserOriginDef,
} = useMkSelect({
	items: [
		{ label: i18n.ts.all, value: 'combined' },
		{ label: i18n.ts.local, value: 'local' },
		{ label: i18n.ts.remote, value: 'remote' },
	],
	initialValue: 'combined',
});
const paginator = markRaw(new PagedPaginator('admin/abuse-user-reports', {
	pageSize: 20,
	computedParams: computed(() => ({
		state: state.value,
		reporterOrigin: reporterOrigin.value,
		targetUserOrigin: targetUserOrigin.value,
	})),
}));

function resolved() {
	void paginator.reload();
}

definePage(() => ({
	title: i18n.ts.abuseReports,
	icon: ABUSE_REPORT_ICON,
}));
</script>

<style lang="scss" module>
.table {
	table-layout: fixed;
	min-width: 1040px;
}

.userColumn { width: 180px; }
.statusColumn { width: 128px; }
.reporterColumn { width: 140px; }
.dateColumn { width: 184px; }
.actionsColumn { width: 216px; }

.root {
	display: flex;
	flex-direction: column;
	justify-content: center;
	align-items: stretch;
}
</style>

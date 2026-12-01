<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<PageWithHeader contentCard paginationFooter>
	<template #header-actions>
		<div class="_adminToolbar _adminHeaderToolbar">
			<div class="_adminToolbarActions">
				<MkButton small primary :disabled="generating || createDialogOpen" @click="openCreateDialog($event)"><i class="ti ti-plus" aria-hidden="true"></i> {{ i18n.ts.createInviteCode }}</MkButton>
			</div>
		</div>
	</template>
	<div class="_pageBody">
		<div class="_adminToolbar _adminListFilters" role="group" :aria-label="i18n.ts.filter">
			<MkSelect v-model="type" :items="typeDef" class="_adminToolbarField">
				<template #label>{{ i18n.ts.state }}</template>
			</MkSelect>
			<MkSelect v-model="sort" :items="sortDef" class="_adminToolbarField" style="--admin-fieldWidth: 200px;">
				<template #label>{{ i18n.ts.sort }}</template>
			</MkSelect>
		</div>
		<div class="_gaps_m">
			<div class="_adminPanel">
				<MkPagination :paginator="paginator" pageEmpty inPageFooter>
					<template #default="{ items }">
						<MkAdminTable :columns="tableColumns">
							<MkInviteCode v-for="item in items" :key="item.id" :invite="item" :onDeleted="deleted" moderator table/>
						</MkAdminTable>
					</template>
				</MkPagination>
			</div>
		</div>
	</div>
</PageWithHeader>
<Teleport to="#misskey-popups" defer>
	<MkModalWindow
		v-if="createDialogOpen"
		ref="createWindow"
		:width="480"
		:height="520"
		autoHeight
		closeButtonRight
		:withCloseButton="!generating"
		:closeOnBackdrop="false"
		headerIcon="ti ti-user-plus"
		role="dialog"
		tabindex="-1"
		aria-modal="true"
		:aria-label="i18n.ts.createInviteCode"
		@close="closeCreateDialog"
		@closed="onCreateDialogClosed"
	>
		<template #header>{{ i18n.ts.createInviteCode }}</template>
		<div class="_gaps_m" :class="$style.createDialog">
			<MkSwitch v-model="noExpirationDate" :disabled="generating">
				<template #label>{{ i18n.ts.noExpirationDate }}</template>
			</MkSwitch>
			<MkInput v-if="!noExpirationDate" v-model="expiresAt" type="datetime-local" :disabled="generating">
				<template #label>{{ i18n.ts.expirationDate }}</template>
			</MkInput>
			<MkInput v-model="createCount" type="number" :min="1" :max="100" :step="1" :disabled="generating">
				<template #label>{{ i18n.ts.createCount }}</template>
			</MkInput>
		</div>
		<template #footer>
			<MkAdminDialogFooter :busy="generating" :disabled="!validCreateOptions" :submitLabel="i18n.ts.create" @cancel="closeCreateDialog" @save="createWithOptions"/>
		</template>
	</MkModalWindow>
</Teleport>
</template>

<script lang="ts" setup>
import MkAdminTable from '@/components/MkAdminTable.vue';
import { computed, markRaw, ref, inject, watch, onActivated, onDeactivated, nextTick, useTemplateRef } from 'vue';
import MkAdminDialogFooter from '@/components/MkAdminDialogFooter.vue';
import { i18n } from '@/i18n.js';
import * as os from '@/os.js';
import MkButton from '@/components/MkButton.vue';
import MkModalWindow from '@/components/MkModalWindow.vue';
import MkSelect from '@/components/MkSelect.vue';
import MkInput from '@/components/MkInput.vue';
import MkSwitch from '@/components/MkSwitch.vue';
import MkPagination from '@/components/MkPagination.vue';
import MkInviteCode from '@/components/MkInviteCode.vue';
import { definePage } from '@/page.js';
import { useMkSelect } from '@/composables/use-mkselect.js';
import { PagedPaginator } from '@/utility/paged-paginator.js';
import { DI } from '@/di.js';

const tableColumns = [
	{ label: i18n.ts.invitationCode },
	{ label: i18n.ts.state },
	{ label: i18n.ts._adminTable.createdBy },
	{ label: i18n.ts._adminTable.usedBy },
	{ label: i18n.ts._adminTable.createdAt },
	{ label: i18n.ts._adminTable.expiresAt },
	{ label: i18n.ts.usedAt },
	{ label: i18n.ts.operations, labelClassName: '_adminTableActions' },
];

const {
	model: type,
	def: typeDef,
} = useMkSelect({
	items: [
		{ label: i18n.ts.all, value: 'all' },
		{ label: i18n.ts.unused, value: 'unused' },
		{ label: i18n.ts.used, value: 'used' },
		{ label: i18n.ts.expired, value: 'expired' },
	],
	initialValue: 'all',
});
const {
	model: sort,
	def: sortDef,
} = useMkSelect({
	items: [
		{ label: `${i18n.ts.createdAt} (${i18n.ts.ascendingOrder})`, value: '+createdAt' },
		{ label: `${i18n.ts.createdAt} (${i18n.ts.descendingOrder})`, value: '-createdAt' },
		{ label: `${i18n.ts.usedAt} (${i18n.ts.ascendingOrder})`, value: '+usedAt' },
		{ label: `${i18n.ts.usedAt} (${i18n.ts.descendingOrder})`, value: '-usedAt' },
	],
	initialValue: '-createdAt',
});

const paginator = markRaw(new PagedPaginator('admin/invite/list', {
	pageSize: 20,
	computedParams: computed(() => ({
		type: type.value,
		sort: sort.value,
	})),
}));

const expiresAt = ref('');
const noExpirationDate = ref(true);
const createCount = ref(1);
const generating = ref(false);
const validCreateOptions = computed(() => Number.isInteger(createCount.value) && createCount.value >= 1 && createCount.value <= 100 &&
	(noExpirationDate.value || expiresAt.value !== '' && Number.isFinite(Date.parse(expiresAt.value))));
const createDialogOpen = ref(false);
const createWindow = useTemplateRef('createWindow');
const pageActive = inject(DI.pageActive, ref(true));
const componentActive = ref(true);
let createFocusTarget: HTMLElement | null = null;

function openCreateDialog(event: PointerEvent) {
	if (!pageActive.value || !componentActive.value || generating.value || createDialogOpen.value) return;
	createFocusTarget = event.currentTarget instanceof HTMLElement ? event.currentTarget : null;
	noExpirationDate.value = true;
	expiresAt.value = '';
	createCount.value = 1;
	createDialogOpen.value = true;
}

function closeCreateDialog() {
	if (!generating.value) createWindow.value?.close();
}

function onCreateDialogClosed() {
	createDialogOpen.value = false;
	const target = createFocusTarget;
	createFocusTarget = null;
	if (!target || !pageActive.value || !componentActive.value) return;
	nextTick(() => {
		if (pageActive.value && componentActive.value && target.isConnected) target.focus({ preventScroll: true });
	});
}

function dismissCreateDialog() {
	createFocusTarget = null;
	createDialogOpen.value = false;
}

watch(pageActive, value => {
	if (!value) dismissCreateDialog();
}, { flush: 'sync' });
onActivated(() => { componentActive.value = true; });
onDeactivated(() => {
	componentActive.value = false;
	dismissCreateDialog();
});

async function createWithOptions() {
	if (generating.value || !pageActive.value || !componentActive.value || !validCreateOptions.value) return;
	const options = {
		expiresAt: noExpirationDate.value ? null : expiresAt.value,
		count: createCount.value,
	};

	generating.value = true;
	try {
		// 已生成的邀请码仍需显示，即使提交期间离开了页面。
		const tickets = await os.apiWithDialog('admin/invite/create', options);
		createWindow.value?.close();
		os.alert({
			admin: true,
			type: 'success',
			title: i18n.ts.inviteCodeCreated,
			text: tickets.map(x => x.code).join('\n'),
		});
		// 重新读取全部已加载页，保留稍后返回页面时的生成结果。
		await paginator.reload();
	} catch {
		// apiWithDialog 和分页组件分别负责请求及刷新错误提示。
	} finally {
		generating.value = false;
	}
}

function deleted() {
	void paginator.reload();
}

definePage(() => ({
	title: i18n.ts.invitationCode,
	icon: 'ti ti-user-plus',
}));
</script>

<style lang="scss" module>
.createDialog {
	padding: var(--MI-cardPadding);
}
</style>

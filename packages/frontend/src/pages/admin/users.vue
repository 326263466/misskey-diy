<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<PageWithHeader contentCard paginationFooter>
	<template v-if="iAmAdmin" #header-actions>
		<div class="_adminToolbar _adminHeaderToolbar">
			<div class="_adminToolbarActions">
				<MkButton small primary :disabled="createOpen || creating" @click="addUser"><i class="ti ti-plus" aria-hidden="true"></i> {{ i18n.ts.addUser }}</MkButton>
			</div>
		</div>
	</template>
	<div class="_pageBody">
		<div class="_adminToolbar _adminListFilters" role="group" :aria-label="i18n.ts.filter">
			<MkInput v-model="searchQuery" class="_adminToolbarField" type="search" :placeholder="i18n.ts.usernameOrUserId" :spellcheck="false" autocapitalize="off" @compositionstart="searchComposing = true" @compositionend="searchComposing = false">
				<template #prefix><i class="ti ti-search" aria-hidden="true"></i></template>
			</MkInput>
			<MkSelect v-model="sort" :items="sortDef" class="_adminToolbarField">
				<template #label>{{ i18n.ts.sort }}</template>
			</MkSelect>
			<MkSelect v-model="state" :items="stateDef" class="_adminToolbarField" style="--admin-fieldWidth: 112px;">
				<template #label>{{ i18n.ts.state }}</template>
			</MkSelect>
			<MkButton small @click="resetQuery">{{ i18n.ts.reset }}</MkButton>
		</div>
		<div class="_gaps">
			<div class="_adminPanel">
				<MkPagination v-slot="{items}" :paginator="paginator" pageEmpty inPageFooter>
					<MkAdminTable :ariaLabel="i18n.ts.userList" :tableClass="$style.table" :columns="tableColumns">
						<template #colgroup>
							<colgroup>
								<col :class="$style.userColumn"/>
								<col :class="$style.accountColumn"/>
								<col :class="$style.stateColumn"/>
								<col :class="$style.flagColumn"/>
								<col :class="$style.flagColumn"/>
								<col :class="$style.notesColumn"/>
								<col :class="$style.dateColumn"/>
								<col :class="$style.dateColumn"/>
								<col/>
							</colgroup>
						</template>
						<tr v-for="user in items" :key="user.id">
							<td>
								<MkA :class="$style.user" :to="`/admin/user/${user.id}`" :title="`@${acct(user)}\n${i18n.ts.userId}: ${user.id}`" behavior="window">
									<MkAvatar :class="$style.avatar" :user="user" imageOnly/>
									<MkUserName class="_adminTableText" :class="$style.name" :user="user"/>
								</MkA>
							</td>
							<td><span class="_adminTableText"><MkAcct class="_monospace" :user="user"/></span></td>
							<td>
								<span v-if="deletingAccounts.has(user.id)" class="_adminTableSecondary">{{ i18n.ts._accountDelete.inProgress }}</span>
								<span v-else-if="user.isSuspended" class="_adminTableStatus" :class="$style.status" style="--admin-statusColor: var(--MI_THEME-error)">{{ i18n.ts._userStatus.suspended }}</span>
								<span v-else-if="user.isSilenced" class="_adminTableStatus" :class="$style.status" style="--admin-statusColor: var(--MI_THEME-warn)">{{ i18n.ts._userStatus.silenced }}</span>
								<span v-else class="_adminTableStatus" :class="$style.status" style="--admin-statusColor: var(--MI_THEME-success)">{{ i18n.ts.normal }}</span>
							</td>
							<td>{{ user.isBot ? i18n.ts.yes : i18n.ts.no }}</td>
							<td>{{ user.isLocked ? i18n.ts.yes : i18n.ts.no }}</td>
							<td class="_adminTableNumber">{{ number(user.notesCount) }}</td>
							<td :class="$style.date">
								<MkTime v-if="user.updatedAt" :time="user.updatedAt" mode="date"/>
								<span v-else class="_adminTableSecondary">{{ i18n.ts.unknown }}</span>
							</td>
							<td :class="$style.date">
								<MkTime :time="user.createdAt" mode="date"/>
							</td>
							<td class="_adminTableActions">
								<MkAdminUserActions :user="user" :deleting="deletingAccounts.has(user.id)" :refreshing="paginator.fetching.value" :hasEditableRoles="hasEditableRoles"/>
							</td>
						</tr>
					</MkAdminTable>
				</MkPagination>
			</div>
		</div>
	</div>
</PageWithHeader>
<Teleport to="#misskey-popups" defer>
	<MkModalWindow
		v-if="createOpen"
		ref="createWindow"
		:width="520"
		:height="400"
		autoHeight
		closeButtonRight
		:closeOnBackdrop="false"
		:withCloseButton="!creating"
		headerIcon="ti ti-user-plus"
		role="dialog"
		tabindex="-1"
		aria-modal="true"
		:aria-label="i18n.ts.addUser"
		@close="closeCreate"
		@esc="closeCreate"
		@closed="onCreateClosed"
	>
		<template #header>{{ i18n.ts.addUser }}</template>
		<form :id="createFormId" class="_gaps" :class="$style.createForm" :aria-busy="creating" @compositionstart="createComposing = true" @compositionend="createComposing = false" @keydown="onCreateKeydown" @submit.prevent="createUser">
			<MkInput v-model="createUsername" :disabled="creating" :spellcheck="false" autocapitalize="off" autocomplete="off" autofocus>
				<template #label>{{ i18n.ts.username }}</template>
			</MkInput>
			<MkInput v-model="createPassword" type="password" :disabled="creating" autocomplete="new-password">
				<template #label>{{ i18n.ts.password }}</template>
			</MkInput>
		</form>
		<template #footer><MkAdminDialogFooter :form="createFormId" :busy="creating" :disabled="!createUsername.trim() || !createPassword" :submitLabel="i18n.ts.create" @cancel="closeCreate"/></template>
	</MkModalWindow>
</Teleport>
</template>

<script lang="ts" setup>
import MkAdminTable from '@/components/MkAdminTable.vue';
import MkAdminUserActions from '@/components/MkAdminUserActions.vue';
import { computed, markRaw, ref, watch, watchEffect, inject, nextTick, onActivated, onDeactivated, onBeforeUnmount, useTemplateRef, useId } from 'vue';
import { defaultMemoryStorage } from '@/memory-storage';
import MkInput from '@/components/MkInput.vue';
import MkSelect from '@/components/MkSelect.vue';
import MkPagination from '@/components/MkPagination.vue';
import MkButton from '@/components/MkButton.vue';
import MkAdminDialogFooter from '@/components/MkAdminDialogFooter.vue';
import MkModalWindow from '@/components/MkModalWindow.vue';
import * as os from '@/os.js';
import { i18n } from '@/i18n.js';
import { definePage } from '@/page.js';
import { useMkSelect } from '@/composables/use-mkselect.js';
import { PagedPaginator } from '@/utility/paged-paginator.js';
import { acct } from '@@/js/user.js';
import { iAmAdmin } from '@/i.js';
import { useGlobalEvent } from '@/events.js';
import { useHasEditableRoles } from '@/composables/use-admin-account-actions.js';
import number from '@/filters/number.js';
import { DI } from '@/di.js';
import { useSearchQuery } from '@/composables/use-search-query.js';

const tableColumns = [
	{ label: i18n.ts.user },
	{ label: i18n.ts.username },
	{ label: i18n.ts.state },
	{ label: i18n.ts._adminTable.bot },
	{ label: i18n.ts._adminTable.followApproval },
	{ label: i18n.ts._adminTable.posts, labelClassName: '_adminTableNumber' },
	{ label: i18n.ts.lastPostedAt, title: i18n.ts._adminUser.lastPostedAtDescription },
	{ label: i18n.ts._adminTable.registeredAt },
	{ label: i18n.ts.operations, labelClassName: '_adminTableActions' },
];

type SearchQuery = {
	sort?: '-createdAt' | '+createdAt' | '-updatedAt' | '+updatedAt';
	state?: 'all' | 'available' | 'admin' | 'moderator' | 'suspended';
	query?: string;
};

const storedQuery = JSON.parse(defaultMemoryStorage.getItem('admin-users-query') ?? '{}') as SearchQuery;

const {
	model: sort,
	def: sortDef,
} = useMkSelect({
	items: [
		{ label: `${i18n.ts.registeredDate} (${i18n.ts.ascendingOrder})`, value: '-createdAt' },
		{ label: `${i18n.ts.registeredDate} (${i18n.ts.descendingOrder})`, value: '+createdAt' },
		{ label: `${i18n.ts.lastPostedAt} (${i18n.ts.ascendingOrder})`, value: '-updatedAt' },
		{ label: `${i18n.ts.lastPostedAt} (${i18n.ts.descendingOrder})`, value: '+updatedAt' },
	],
	initialValue: storedQuery.sort ?? '-createdAt',
});
const {
	model: state,
	def: stateDef,
} = useMkSelect({
	items: [
		{ label: i18n.ts.all, value: 'all' },
		{ label: i18n.ts.normal, value: 'available' },
		{ label: i18n.ts.administrator, value: 'admin' },
		{ label: i18n.ts.moderator, value: 'moderator' },
		{ label: i18n.ts._userStatus.suspended, value: 'suspended' },
	],
	initialValue: storedQuery.state ?? 'all',
});
const searchQuery = ref(storedQuery.query ?? '');

const searchComposing = ref(false);
const debouncedSearchQuery = useSearchQuery(searchQuery, undefined, searchComposing);

const paginator = markRaw(new PagedPaginator('admin/show-users', {
	pageSize: 20,
	computedParams: computed(() => ({
		sort: sort.value,
		state: state.value,
		origin: 'combined',
		search: debouncedSearchQuery.value.trim(),
	})),
}));

const pageActive = inject(DI.pageActive, ref(true));
const componentActive = ref(true);
const createOpen = ref(false);
const creating = ref(false);
const createComposing = ref(false);
const createUsername = ref('');
const createPassword = ref('');
const createFormId = useId();
const createWindow = useTemplateRef('createWindow');
let createTrigger: HTMLElement | null = null;
let createRevision = 0;
let disposed = false;

function addUser(event: PointerEvent) {
	if (creating.value || createOpen.value || !pageActive.value || !componentActive.value) return;
	createTrigger = event.currentTarget instanceof HTMLElement ? event.currentTarget : null;
	createUsername.value = '';
	createPassword.value = '';
	createComposing.value = false;
	createRevision++;
	createOpen.value = true;
}

function closeCreate() {
	if (!creating.value) createWindow.value?.close();
}

function onCreateKeydown(event: KeyboardEvent) {
	// 输入法确认候选的 Enter 不应触发原生表单提交。
	if ((event.key === 'Enter' || event.code === 'Enter') && (createComposing.value || event.isComposing || event.keyCode === 229)) {
		event.preventDefault();
	}
}

function onCreateClosed() {
	createRevision++;
	createOpen.value = false;
	createPassword.value = '';
	createComposing.value = false;
	const target = createTrigger;
	createTrigger = null;
	void nextTick(() => {
		if (pageActive.value && componentActive.value && target?.isConnected) target.focus({ preventScroll: true });
	});
}

function dismissCreate() {
	createRevision++;
	createOpen.value = false;
	createPassword.value = '';
	createComposing.value = false;
	createTrigger = null;
}

watch(pageActive, active => { if (!active) dismissCreate(); }, { flush: 'sync' });
onActivated(() => { componentActive.value = true; });
onDeactivated(() => {
	componentActive.value = false;
	dismissCreate();
});
onBeforeUnmount(() => {
	disposed = true;
	dismissCreate();
});

async function createUser() {
	if (creating.value || !createOpen.value || !pageActive.value || !componentActive.value) return;
	const revision = createRevision;
	creating.value = true;
	try {
		await os.apiWithDialog('admin/accounts/create', {
			username: createUsername.value,
			password: createPassword.value,
		});
		if (disposed) return;
		if (pageActive.value && componentActive.value) os.toast(i18n.ts.created, 'success');
		if (revision === createRevision) createWindow.value?.close();
		void paginator.reload();
	} catch {
		// 沿用 API 弹窗提示错误，保留表单供重试。
	} finally {
		creating.value = false;
	}
}

const deletingAccounts = ref(new Set<string>());
const hasEditableRoles = useHasEditableRoles();
useGlobalEvent('adminAccountUpdated', (userId, action) => {
	if (action === 'delete') deletingAccounts.value.add(userId);
	void paginator.reload();
});
useGlobalEvent('userRolesUpdated', () => { void paginator.reload(); });

function resetQuery() {
	sort.value = '-createdAt';
	state.value = 'all';
	searchQuery.value = '';
}

watchEffect(() => {
	defaultMemoryStorage.setItem('admin-users-query', JSON.stringify({
		sort: sort.value,
		state: state.value,
		query: searchQuery.value,
	}));
});

definePage(() => ({
	title: i18n.ts.userList,
	icon: 'ti ti-users',
}));
</script>

<style lang="scss" module>
.table {
	--admin-actionsWidth: auto;
	table-layout: fixed;
	min-width: 1110px;
}

.userColumn {
	width: 180px;
}

.accountColumn {
	width: 140px;
}

.notesColumn {
	width: 80px;
}

.dateColumn {
	width: 120px;
}

.stateColumn {
	width: 88px;
}

.flagColumn {
	width: 88px;
}

.user {
	display: flex;
	align-items: center;
	gap: 10px;
	min-width: 0;

	&:hover {
		text-decoration: none;
	}

	&:focus-visible {
		outline: 2px solid var(--MI_THEME-focus);
		outline-offset: 2px;
	}
}

.avatar {
	width: 32px;
	height: 32px;
	flex-shrink: 0;
}

.name {
	font-weight: normal;
}

.date {
	white-space: nowrap;
	font-variant-numeric: tabular-nums;

	> time,
	> div {
		display: block;
		overflow: hidden;
		text-overflow: ellipsis;
	}
}

.status {
	max-width: 100%;
	box-sizing: border-box;
	white-space: nowrap;
}

.createForm {
	padding: var(--MI-cardPadding);
	font-size: 1em;
}
</style>

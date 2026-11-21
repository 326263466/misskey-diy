<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<PageWithHeader contentCard paginationFooter>
	<template #header-actions>
		<div class="_adminToolbar _adminHeaderToolbar">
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
			<div class="_adminToolbarActions">
				<MkButton small :disabled="createOpen || creating" @click="addUser"><i class="ti ti-plus" aria-hidden="true"></i> {{ i18n.ts.addUser }}</MkButton>
			</div>
		</div>
	</template>
	<div class="_pageBody">
		<div class="_gaps">
			<div class="_adminPanel">
				<MkPagination v-slot="{items}" :paginator="paginator" pageEmpty inPageFooter>
					<div class="_adminTableContainer">
						<table class="_adminTable" :class="$style.table" :aria-label="i18n.ts.userList">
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
							<thead>
								<tr>
									<th scope="col">{{ i18n.ts.user }}</th>
									<th scope="col">{{ i18n.ts.username }}</th>
									<th scope="col">{{ i18n.ts.state }}</th>
									<th scope="col">{{ i18n.ts._adminTable.bot }}</th>
									<th scope="col">{{ i18n.ts._adminTable.followApproval }}</th>
									<th scope="col" class="_adminTableNumber">{{ i18n.ts._adminTable.posts }}</th>
									<th scope="col" :title="i18n.ts._adminUser.lastPostedAtDescription">{{ i18n.ts.lastPostedAt }}</th>
									<th scope="col">{{ i18n.ts._adminTable.registeredAt }}</th>
									<th scope="col" class="_adminTableActions">{{ i18n.ts.operations }}</th>
								</tr>
							</thead>
							<tbody>
								<tr v-for="user in items" :key="user.id">
									<td>
										<MkA :class="$style.user" :to="`/admin/user/${user.id}`" :title="`@${acct(user)}\n${i18n.ts.userId}: ${user.id}`" behavior="window">
											<MkAvatar :class="$style.avatar" :user="user" imageOnly/>
											<MkUserName class="_adminTableText" :class="$style.name" :user="user"/>
										</MkA>
									</td>
									<td><span class="_adminTableText" :title="`@${acct(user)}`"><MkAcct class="_monospace" :user="user"/></span></td>
									<td>
										<span v-if="user.isSuspended" class="_adminTableStatus" :class="$style.status" style="--admin-statusColor: var(--MI_THEME-error)" :title="i18n.ts._userStatus.suspended">{{ i18n.ts._userStatus.suspended }}</span>
										<span v-else-if="user.isSilenced" class="_adminTableStatus" :class="$style.status" style="--admin-statusColor: var(--MI_THEME-warn)" :title="i18n.ts._userStatus.silenced">{{ i18n.ts._userStatus.silenced }}</span>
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
										<div class="_adminTableTools">
											<button type="button" class="_button _textButton" @click="show(user)">{{ i18n.ts.details }}</button>
											<MkA class="_textButton" :to="userPage(user)" behavior="window">{{ i18n.ts.profile }}</MkA>
										</div>
									</td>
								</tr>
							</tbody>
						</table>
					</div>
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
		<form class="_gaps" :class="$style.createForm" :aria-busy="creating" @compositionstart="createComposing = true" @compositionend="createComposing = false" @keydown="onCreateKeydown" @submit.prevent="createUser">
			<MkInput v-model="createUsername" :disabled="creating" :spellcheck="false" autocapitalize="off" autocomplete="off" autofocus>
				<template #label>{{ i18n.ts.username }}</template>
			</MkInput>
			<MkInput v-model="createPassword" type="password" :disabled="creating" autocomplete="new-password">
				<template #label>{{ i18n.ts.password }}</template>
			</MkInput>
			<div class="_buttons">
				<MkButton type="submit" primary :disabled="creating" :wait="creating">{{ i18n.ts.create }}</MkButton>
				<MkButton :disabled="creating" @click="closeCreate">{{ i18n.ts.cancel }}</MkButton>
			</div>
		</form>
	</MkModalWindow>
</Teleport>
</template>

<script lang="ts" setup>
import { computed, markRaw, ref, watch, watchEffect, inject, nextTick, onActivated, onDeactivated, onBeforeUnmount, useTemplateRef } from 'vue';
import * as Misskey from 'misskey-js';
import { defaultMemoryStorage } from '@/memory-storage';
import MkInput from '@/components/MkInput.vue';
import MkSelect from '@/components/MkSelect.vue';
import MkPagination from '@/components/MkPagination.vue';
import MkButton from '@/components/MkButton.vue';
import MkModalWindow from '@/components/MkModalWindow.vue';
import * as os from '@/os.js';
import { i18n } from '@/i18n.js';
import { definePage } from '@/page.js';
import { useMkSelect } from '@/composables/use-mkselect.js';
import { PagedPaginator } from '@/utility/paged-paginator.js';
import { acct, userPage } from '@@/js/user.js';
import number from '@/filters/number.js';
import { DI } from '@/di.js';
import { useSearchQuery } from '@/composables/use-search-query.js';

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

function show(user: Misskey.entities.UserLite) {
	os.pageWindow(`/admin/user/${user.id}`);
}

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
	min-width: 1040px;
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

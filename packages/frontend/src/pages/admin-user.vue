<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<PageWithHeader v-model:tab="tab" class="_adminScope _adminTheme" data-admin-presentation contentCard :tabs="headerTabs">
	<template v-if="(tab === 'roles' && hasEditableRoles && !isSystem && !deleting) || tab === 'announcements'" #header-actions>
		<div class="_adminToolbar _adminHeaderToolbar">
			<MkButton v-if="tab === 'roles'" small aria-haspopup="dialog" :disabled="roleBusy || refreshingRoles" @click="openRoles"><i class="ti ti-badges" aria-hidden="true"></i> {{ i18n.ts._adminUser.manageRoles }}</MkButton>
			<template v-else>
				<MkSelect v-model="announcementsStatus" :items="announcementsStatusDef" class="_adminToolbarField">
					<template #label>{{ i18n.ts.filter }}</template>
				</MkSelect>
				<div class="_adminToolbarActions">
					<MkButton small @click="createAnnouncement"><i class="ti ti-plus" aria-hidden="true"></i> {{ i18n.ts.createNew }}</MkButton>
				</div>
			</template>
		</div>
	</template>
	<div class="_pageBody">
		<div v-if="tab === 'overview'" class="_gaps_m">
			<div class="aeakzknw">
				<MkAvatar class="avatar" :user="user" indicator link preview/>
				<div class="body">
					<span class="name"><MkUserName class="name" :user="user"/></span>
					<span class="sub"><span class="acct _monospace">@{{ acct(user) }}</span></span>
					<span class="state">
						<span v-if="suspended" class="suspended">{{ i18n.ts._userStatus.suspended }}</span>
						<span v-if="silenced" class="silenced">{{ i18n.ts._userStatus.silenced }}</span>
						<span v-if="moderator" class="moderator">{{ i18n.ts.moderator }}</span>
					</span>
				</div>
			</div>

			<MkInfo v-if="isSystem">{{ i18n.ts.isSystemAccount }}</MkInfo>

			<FormLink v-if="user.host" :to="`/instance-info/${user.host}`">{{ i18n.ts.instanceInfo }}</FormLink>

			<div style="display: flex; flex-direction: column; gap: 1em;">
				<MkKeyValue :copy="user.id" oneline>
					<template #key>ID</template>
					<template #value><span class="_monospace">{{ user.id }}</span></template>
				</MkKeyValue>
				<template v-if="!isSystem">
					<MkKeyValue oneline>
						<template #key>{{ i18n.ts.createdAt }}</template>
						<template #value><span class="_monospace"><MkTime :time="user.createdAt" :mode="'detail'"/></span></template>
					</MkKeyValue>
					<MkKeyValue v-if="info" oneline>
						<template #key>{{ i18n.ts.lastActiveDate }}</template>
						<template #value><span class="_monospace"><MkTime :time="info.lastActiveDate" :mode="'detail'"/></span></template>
					</MkKeyValue>
					<MkKeyValue v-if="info" oneline>
						<template #key>{{ i18n.ts.email }}</template>
						<template #value><span class="_monospace">{{ info.email }}</span></template>
					</MkKeyValue>
				</template>
			</div>

			<MkModerationNote v-if="!isSystem" v-model="moderationNote" :save="saveModerationNote"/>

			<MkInfo v-if="deleting">{{ i18n.ts._accountDelete.inProgress }}</MkInfo>
			<FormSection v-else-if="!isSystem">
				<div class="_gaps">
					<MkSwitch v-if="canChangeSuspension(user) && (suspended || !moderator)" :modelValue="suspended" :disabled="accountBusy" @update:modelValue="changeAccount(user, $event ? 'suspend' : 'unsuspend')">{{ i18n.ts.suspend }}</MkSwitch>

					<div v-if="user.host == null && (user.staffRole !== 'administrator' || user.id === $i.id)" class="_buttons">
						<MkButton inline @click="resetPassword"><i class="ti ti-key"></i> {{ i18n.ts.resetPassword }}</MkButton>
						<MkButton inline @click="unsetMfa"><i class="ti ti-shield"></i> {{ i18n.ts.unsetMfa }}</MkButton>
					</div>

					<MkFolder>
						<template #icon><i class="ti ti-license"></i></template>
						<template #label>{{ i18n.ts._role.policies }}</template>
						<div class="_gaps">
							<div v-for="policy in Object.keys(info.policies)" :key="policy">
								{{ policy }} ... {{ info.policies[policy as keyof typeof info.policies] }}
							</div>
						</div>
					</MkFolder>

					<MkFolder>
						<template #icon><i class="ti ti-password"></i></template>
						<template #label>IP</template>
						<MkInfo v-if="!iAmAdmin" warn>{{ i18n.ts.requireAdminForView }}</MkInfo>
						<MkInfo v-else>{{ i18n.ts._adminUser.ipFirstSeenDescription }}</MkInfo>
						<template v-if="iAmAdmin && ips">
							<div v-for="record in ips" :key="record.ip" class="_monospace" :class="$style.ip" style="margin: 1em 0;">
								<span class="date">{{ record.createdAt }}</span>
								<span class="ip">{{ record.ip }}</span>
							</div>
						</template>
					</MkFolder>

					<div class="_buttons">
						<MkButton v-if="iAmModerator" inline danger @click="unsetUserAvatar"><i class="ti ti-user-circle"></i> {{ i18n.ts.unsetUserAvatar }}</MkButton>
						<MkButton v-if="iAmModerator" inline danger @click="unsetUserBanner"><i class="ti ti-photo"></i> {{ i18n.ts.unsetUserBanner }}</MkButton>
					</div>
					<MkButton v-if="canDeleteAccount(user)" inline danger :disabled="accountBusy" @click="changeAccount(user, 'delete')">{{ i18n.ts.deleteAccount }}</MkButton>
				</div>
			</FormSection>
		</div>

		<div v-else-if="tab === 'roles'" class="_gaps">
			<div class="_adminPanel">
				<MkPaginationBar v-slot="{ items }" :items="roleRows">
					<div class="_adminTableContainer">
						<table class="_adminTable" :class="$style.roleTable" :aria-label="i18n.ts.roles">
							<colgroup>
								<col :class="$style.roleNameColumn"/>
								<col :class="$style.typeColumn"/>
								<col :class="$style.permissionColumn"/>
								<col :class="$style.typeColumn"/>
								<col :class="$style.dateColumn"/>
								<col :class="$style.dateColumn"/>
								<col v-if="hasRoleActions" :class="$style.roleActionsColumn"/>
							</colgroup>
							<thead>
								<tr>
									<th scope="col">{{ i18n.ts._role.name }}</th>
									<th scope="col">{{ i18n.ts._role.assignTarget }}</th>
									<th scope="col">{{ i18n.ts._role.permission }}</th>
									<th scope="col">{{ i18n.ts.visibility }}</th>
									<th scope="col">{{ i18n.ts._role.assignedAt }}</th>
									<th scope="col">{{ i18n.ts.expirationDate }}</th>
									<th v-if="hasRoleActions" scope="col" class="_adminTableActions">{{ i18n.ts.operations }}</th>
								</tr>
							</thead>
							<tbody>
								<tr v-for="{ role, assignment } in items" :key="role.id">
									<td>
										<button type="button" class="_button _textButton _adminTableIdentity" :class="$style.roleName" :style="{ '--role-color': role.color ?? 'var(--MI_THEME-fgTransparentWeak)' }" @click="os.pageWindow(`/admin/roles/${role.id}`)">
											<img v-if="role.iconUrl" :class="$style.roleBadge" :src="role.iconUrl" alt="" loading="lazy" decoding="async"/>
											<i v-else-if="role.isAdministrator" class="ti ti-crown" aria-hidden="true"></i>
											<i v-else-if="role.isModerator" class="ti ti-shield" aria-hidden="true"></i>
											<i v-else class="ti ti-user" aria-hidden="true"></i>
											<Mfm :text="role.name" :plain="true" :nowrap="true"/>
										</button>
										<div v-if="role.description" class="_adminTableSecondary" :class="$style.ellipsis"><Mfm :text="role.description" :plain="true" :nowrap="true"/></div>
									</td>
									<td>{{ role.target === 'manual' ? i18n.ts._role.manual : i18n.ts._role.conditional }}</td>
									<td>{{ role.isAdministrator ? i18n.ts.administrator : role.isModerator ? i18n.ts.moderator : i18n.ts.normal }}</td>
									<td><span class="_adminTableStatus" :style="{ '--admin-statusColor': role.isPublic ? 'var(--MI_THEME-success)' : 'var(--MI_THEME-fgTransparentWeak)' }">{{ role.isPublic ? i18n.ts.public : i18n.ts.private }}</span></td>
									<td><MkTime v-if="assignment" :time="assignment.createdAt" mode="detail"/><span v-else class="_adminTableSecondary">{{ i18n.ts.notSet }}</span></td>
									<td><MkTime v-if="assignment?.expiresAt" :time="assignment.expiresAt" mode="detail"/><span v-else-if="assignment">{{ i18n.ts.indefinitely }}</span><span v-else class="_adminTableSecondary">-</span></td>
									<td v-if="hasRoleActions" class="_adminTableActions">
										<div class="_adminTableTools">
											<button v-if="canEditRoleMembers(role) && !deleting" type="button" class="_button _textButton" :class="$style.dangerAction" :disabled="roleBusy || refreshingRoles" @click="unassignRole(role)">{{ i18n.ts.unassign }}</button>
										</div>
									</td>
								</tr>
								<tr v-if="roleRows.length === 0"><td :colspan="hasRoleActions ? 7 : 6" class="_adminTableEmpty">{{ i18n.ts.noRole }}</td></tr>
							</tbody>
						</table>
					</div>
				</MkPaginationBar>
			</div>
		</div>

		<div v-else-if="tab === 'announcements'" class="_gaps">
			<div class="_adminPanel">
				<MkPagination :paginator="announcementsPaginator">
					<template #default="{ items }">
						<div class="_adminTableContainer">
							<table class="_adminTable" :class="$style.announcementTable" :aria-label="i18n.ts.announcements">
								<colgroup>
									<col :class="$style.announcementTitleColumn"/>
									<col :class="$style.permissionColumn"/>
									<col :class="$style.typeColumn"/>
									<col :class="$style.typeColumn"/>
									<col :class="$style.dateColumn"/>
									<col :class="$style.dateColumn"/>
									<col :class="$style.announcementActionsColumn"/>
								</colgroup>
								<thead>
									<tr>
										<th scope="col">{{ i18n.ts.title }}</th>
										<th scope="col">{{ i18n.ts.display }}</th>
										<th scope="col">{{ i18n.ts.state }}</th>
										<th scope="col" class="_adminTableNumber">{{ i18n.ts.messageRead }}</th>
										<th scope="col">{{ i18n.ts.createdAt }}</th>
										<th scope="col">{{ i18n.ts.updatedAt }}</th>
										<th scope="col" class="_adminTableActions">{{ i18n.ts.operations }}</th>
									</tr>
								</thead>
								<tbody>
									<tr v-for="announcement in items" :key="announcement.id">
										<td>
											<button type="button" class="_button _textButton _adminTableIdentity" :class="$style.announcementTitle" @click="editAnnouncement(announcement)">
												<i v-if="announcement.icon === 'info'" class="ti ti-info-circle" aria-hidden="true"></i>
												<i v-else-if="announcement.icon === 'warning'" class="ti ti-alert-triangle" style="color: var(--MI_THEME-warn);" aria-hidden="true"></i>
												<i v-else-if="announcement.icon === 'error'" class="ti ti-circle-x" style="color: var(--MI_THEME-error);" aria-hidden="true"></i>
												<i v-else-if="announcement.icon === 'success'" class="ti ti-check" style="color: var(--MI_THEME-success);" aria-hidden="true"></i>
												<span :class="$style.ellipsis">{{ announcement.title }}</span>
											</button>
											<div class="_adminTableSecondary" :class="$style.announcementText">{{ announcement.text }}</div>
										</td>
										<td>{{ announcement.display === 'normal' ? i18n.ts._announcement.normalDisplay : announcement.display === 'banner' ? i18n.ts.banner : i18n.ts.dialog }}</td>
										<td><span class="_adminTableStatus" :style="announcement.isActive ? undefined : { '--admin-statusColor': 'var(--MI_THEME-fgTransparentWeak)' }">{{ announcement.isActive ? i18n.ts._announcement.active : i18n.ts.archived }}</span></td>
										<td class="_adminTableNumber">{{ i18n.tsx.nUsersRead({ n: announcement.reads }) }}</td>
										<td><MkTime :time="announcement.createdAt" mode="detail"/></td>
										<td><MkTime v-if="announcement.updatedAt" :time="announcement.updatedAt" mode="detail"/><span v-else class="_adminTableSecondary">-</span></td>
										<td class="_adminTableActions"><button type="button" class="_button _textButton" @click="editAnnouncement(announcement)"> {{ i18n.ts.edit }}</button></td>
									</tr>
								</tbody>
							</table>
						</div>
					</template>
				</MkPagination>
			</div>
		</div>

		<div v-else-if="tab === 'drive'" class="_gaps">
			<MkFileListForAdmin :paginator="filesPaginator" viewMode="grid"/>
		</div>

		<div v-else-if="tab === 'chart'" class="_gaps_m">
			<div class="cmhjzshm">
				<div class="selects">
					<MkSelect v-model="chartSrc" :items="chartSrcDef" style="margin: 0 10px 0 0; flex: 1;">
					</MkSelect>
				</div>
				<div class="charts">
					<div class="label">{{ i18n.tsx.recentNHours({ n: 90 }) }}</div>
					<MkChart class="chart" :src="chartSrc" span="hour" :limit="90" :args="{ user, withoutAll: true }" :detailed="true"></MkChart>
					<div class="label">{{ i18n.tsx.recentNDays({ n: 90 }) }}</div>
					<MkChart class="chart" :src="chartSrc" span="day" :limit="90" :args="{ user, withoutAll: true }" :detailed="true"></MkChart>
				</div>
			</div>
		</div>

		<div v-else-if="tab === 'raw'" class="_gaps_m">
			<MkObjectView v-if="info && $i.isAdmin" tall :value="info">
			</MkObjectView>

			<MkObjectView tall :value="user">
			</MkObjectView>
		</div>
	</div>
</PageWithHeader>
<Teleport v-if="rolesOpen && pageActive && tab === 'roles' && !deleting" to="#misskey-popups" defer>
	<RoleMembershipDialog :subject="{ kind: 'user', user }" :returnFocusTo="roleTrigger" @closed="rolesOpen = false"/>
</Teleport>
</template>

<script lang="ts" setup>
import { computed, inject, onScopeDispose, ref, markRaw, watch } from 'vue';
import * as Misskey from 'misskey-js';
import MkChart from '@/components/MkChart.vue';
import MkObjectView from '@/components/MkObjectView.vue';
import MkModerationNote from '@/components/MkModerationNote.vue';
import MkSwitch from '@/components/MkSwitch.vue';
import FormLink from '@/components/form/link.vue';
import FormSection from '@/components/form/section.vue';
import MkButton from '@/components/MkButton.vue';
import MkFolder from '@/components/MkFolder.vue';
import MkKeyValue from '@/components/MkKeyValue.vue';
import MkSelect from '@/components/MkSelect.vue';
import MkFileListForAdmin from '@/components/MkFileListForAdmin.vue';
import MkInfo from '@/components/MkInfo.vue';
import * as os from '@/os.js';
import { misskeyApi } from '@/utility/misskey-api.js';
import { isAccountSessionErrorHandled } from '@/utility/account-session-error.js';
import { acct } from '@@/js/user.js';
import { definePage } from '@/page.js';
import { i18n } from '@/i18n.js';
import { navigationIcons } from '@/navigation-icons.js';
import { useMkSelect } from '@/composables/use-mkselect.js';
import { ensureSignin, iAmAdmin, iAmModerator } from '@/i.js';
import { globalEvents, useGlobalEvent } from '@/events.js';
import { rolesCache } from '@/cache.js';
import RoleMembershipDialog from './admin/roles.membership-dialog.vue';
import { DI } from '@/di.js';
import { canChangeSuspension, canDeleteAccount, canEditRoleMembers, isSystemAccount, useAdminAccountActions, useHasEditableRoles } from '@/composables/use-admin-account-actions.js';
import MkPagination from '@/components/MkPagination.vue';
import MkPaginationBar from '@/components/MkPaginationBar.vue';
import { PagedPaginator } from '@/utility/paged-paginator.js';
import '@/styles/table.scss';
import '@/admin/styles/index.scss';

const $i = ensureSignin();

const props = withDefaults(defineProps<{
	userId: string;
	initialTab?: string;
}>(), {
	initialTab: 'overview',
});

const result = await _fetch_();

const tab = ref(props.initialTab);
const {
	model: chartSrc,
	def: chartSrcDef,
} = useMkSelect({
	items: [
		{ label: i18n.ts.notes, value: 'per-user-notes' },
	],
	initialValue: 'per-user-notes',
});
const user = ref(result.user);
const info = ref(result.info);
const ips = ref(result.ips);
const moderator = ref(info.value.isModerator);
const silenced = ref(info.value.isSilenced);
const suspended = ref(info.value.isSuspended);
const isSystem = computed(() => isSystemAccount(user.value));
const { busy: accountBusy, changeAccount } = useAdminAccountActions();
const deleting = ref(false);
const roleBusy = ref(false);
const refreshingRoles = ref(false);
const hasEditableRoles = useHasEditableRoles();
const rolesOpen = ref(false);
const roleTrigger = ref<HTMLElement | null>(null);

function openRoles(event: MouseEvent) {
	roleTrigger.value = event.currentTarget as HTMLElement;
	rolesOpen.value = true;
}

const pageActive = inject(DI.pageActive, ref(true));
let disposed = false;
onScopeDispose(() => { disposed = true; });

function rolePageActive() {
	return !disposed && pageActive.value && tab.value === 'roles';
}

watch([pageActive, tab], () => {
	if (!rolePageActive()) rolesOpen.value = false;
});
useGlobalEvent('adminAccountUpdated', (userId, action) => {
	if (userId !== user.value.id) return;
	if (action === 'delete') deleting.value = true;
	else {
		user.value.isSuspended = action === 'suspend';
		suspended.value = user.value.isSuspended;
	}
});
useGlobalEvent('userRolesUpdated', userId => {
	if (userId !== user.value.id) return;
	refreshingRoles.value = true;
	void refreshUser().catch(error => {
		if (!isAccountSessionErrorHandled(error)) os.toast(i18n.ts.somethingHappened, 'error');
	}).finally(() => { refreshingRoles.value = false; });
});
const moderationNote = ref(info.value.moderationNote ?? '');
const filesPaginator = markRaw(new PagedPaginator('admin/drive/files', {
	computedParams: computed(() => ({
		userId: props.userId,
	})),
}));

const {
	model: announcementsStatus,
	def: announcementsStatusDef,
} = useMkSelect({
	items: [
		{ label: i18n.ts._announcement.active, value: 'active' },
		{ label: i18n.ts.archived, value: 'archived' },
	],
	initialValue: 'active',
});

const announcementsPaginator = markRaw(new PagedPaginator('admin/announcements/list', {
	computedParams: computed(() => ({
		userId: props.userId,
		status: announcementsStatus.value,
	})),
}));
const roleRows = computed(() => {
	const assignments = new Map(info.value.roleAssigns.map(assignment => [assignment.roleId, assignment]));
	return info.value.roles.map(role => ({ role, assignment: assignments.get(role.id) }));
});
const hasRoleActions = computed(() => !deleting.value && info.value.roles.some(canEditRoleMembers));

function _fetch_() {
	return Promise.all([misskeyApi('users/show', {
		userId: props.userId,
	}), misskeyApi('admin/show-user', {
		userId: props.userId,
	}), iAmAdmin ? misskeyApi('admin/get-user-ips', {
		userId: props.userId,
	}) : Promise.resolve(null)]).then(([_user, _info, _ips]) => ({
		user: _user,
		info: _info,
		ips: _ips,
	}));
}

async function saveModerationNote(value: string) {
	await os.apiWithDialog('admin/update-user-note', { userId: user.value.id, text: value });
	await refreshUser();
}

async function refreshUser() {
	const result = await _fetch_();
	user.value = result.user;
	info.value = result.info;
	ips.value = result.ips;
	moderator.value = info.value.isModerator;
	silenced.value = info.value.isSilenced;
	suspended.value = info.value.isSuspended;
	moderationNote.value = info.value.moderationNote ?? '';
}

async function resetPassword() {
	const confirm = await os.confirm({
		admin: true,
		type: 'warning',
		text: i18n.ts.resetPasswordConfirm,
	});
	if (confirm.canceled) {
		return;
	} else {
		const { password } = await os.apiWithDialog('admin/reset-password', {
			userId: user.value.id,
		});
		os.alert({
			admin: true,
			type: 'success',
			text: i18n.tsx.newPasswordIs({ password }),
		});
	}
}

async function unsetMfa() {
	const confirm = await os.confirm({
		admin: true,
		type: 'warning',
		text: i18n.ts.unsetMfaConfirm,
	});
	if (confirm.canceled) {
		return;
	} else {
		await os.apiWithDialog('admin/unset-mfa', {
			userId: user.value.id,
		});
		os.toast(i18n.ts._adminUser.mfaUnset, 'success');
	}
}

async function unsetUserAvatar() {
	const confirm = await os.confirm({
		admin: true,
		type: 'warning',
		text: i18n.ts.unsetUserAvatarConfirm,
	});
	if (confirm.canceled) return;
	const process = async () => {
		await misskeyApi('admin/unset-user-avatar', { userId: user.value.id });
		os.toast(i18n.ts.removed, 'success');
	};
	await process().catch(err => {
		if (!isAccountSessionErrorHandled(err)) os.toast(err?.message || i18n.ts.somethingHappened, 'error');
	});
	refreshUser();
}

async function unsetUserBanner() {
	const confirm = await os.confirm({
		admin: true,
		type: 'warning',
		text: i18n.ts.unsetUserBannerConfirm,
	});
	if (confirm.canceled) return;
	const process = async () => {
		await misskeyApi('admin/unset-user-banner', { userId: user.value.id });
		os.toast(i18n.ts.removed, 'success');
	};
	await process().catch(err => {
		if (!isAccountSessionErrorHandled(err)) os.toast(err?.message || i18n.ts.somethingHappened, 'error');
	});
	refreshUser();
}

async function unassignRole(role: typeof info.value.roles[number]) {
	if (roleBusy.value || refreshingRoles.value || deleting.value || !canEditRoleMembers(role)) return;
	roleBusy.value = true;
	try {
		const { canceled } = await os.confirm({ admin: true, type: 'warning', title: i18n.ts.unassign, text: `@${acct(user.value)} · ${role.name}`, okText: i18n.ts.unassign });
		if (canceled || deleting.value || !rolePageActive()) return;
		await os.apiWithDialog('admin/roles/unassign', { roleId: role.id, userId: user.value.id });
		rolesCache.delete();
		globalEvents.emit('userRolesUpdated', user.value.id);
		os.toast(i18n.ts.removed, 'success');
	} catch {
		// apiWithDialog reports write failures.
	} finally {
		roleBusy.value = false;
	}
}

async function createAnnouncement() {
	const { dispose } = await os.popupAsyncWithDialog(import('@/components/MkUserAnnouncementEditDialog.vue').then(x => x.default), {
		user: user.value,
	}, {
		done: () => announcementsPaginator.reload(),
		closed: () => dispose(),
	}, undefined, { admin: true });
}

async function editAnnouncement(announcement: Misskey.entities.AdminAnnouncementsListResponse['items'][number]) {
	const { dispose } = await os.popupAsyncWithDialog(import('@/components/MkUserAnnouncementEditDialog.vue').then(x => x.default), {
		user: user.value,
		announcement,
	}, {
		done: () => announcementsPaginator.reload(),
		closed: () => dispose(),
	}, undefined, { admin: true });
}

const headerTabs = computed(() => isSystem.value ? [{
	key: 'overview',
	title: i18n.ts.overview,
	icon: 'ti ti-info-circle',
}, {
	key: 'raw',
	title: i18n.ts.rawData,
	icon: 'ti ti-code',
}] : [{
	key: 'overview',
	title: i18n.ts.overview,
	icon: 'ti ti-info-circle',
}, {
	key: 'roles',
	title: i18n.ts.roles,
	icon: 'ti ti-badges',
}, {
	key: 'announcements',
	title: i18n.ts.announcements,
	icon: 'ti ti-speakerphone',
}, {
	key: 'drive',
	title: i18n.ts.drive,
	icon: navigationIcons.drive,
}, {
	key: 'chart',
	title: i18n.ts.charts,
	icon: 'ti ti-chart-line',
}, {
	key: 'raw',
	title: i18n.ts.rawData,
	icon: 'ti ti-code',
}]);

if (!headerTabs.value.some(item => item.key === tab.value)) tab.value = 'overview';

definePage(() => ({
	title: user.value ? acct(user.value) : i18n.ts.userInfo,
	documentTitle: user.value ? acct(user.value) : null,
	icon: 'ti ti-user-exclamation',
}));
</script>

<style lang="scss" scoped>
.aeakzknw {
	display: flex;
	align-items: center;

	> .avatar {
		display: block;
		width: 64px;
		height: 64px;
		margin-right: 16px;
	}

	> .body {
		flex: 1;
		overflow: hidden;

		> .name {
			display: block;
			width: 100%;
			white-space: nowrap;
			overflow: hidden;
			text-overflow: ellipsis;
		}

		> .sub {
			display: block;
			width: 100%;
			font-size: 85%;
			color: var(--MI_THEME-fgTransparentWeak);
			white-space: nowrap;
			overflow: hidden;
			text-overflow: ellipsis;
		}

		> .state {
			display: flex;
			gap: 8px;
			flex-wrap: wrap;
			margin-top: 4px;

			&:empty {
				display: none;
			}

			> .suspended, > .silenced, > .moderator {
				display: inline-block;
				border: solid 1px;
				border-radius: 6px;
				padding: 2px 6px;
				font-size: 85%;
			}

			> .suspended {
				color: var(--MI_THEME-error);
				border-color: var(--MI_THEME-error);
			}

			> .silenced {
				color: var(--MI_THEME-warn);
				border-color: var(--MI_THEME-warn);
			}

			> .moderator {
				color: var(--MI_THEME-success);
				border-color: var(--MI_THEME-success);
			}
		}
	}
}

.cmhjzshm {
	> .selects {
		display: flex;
		margin: 0 0 16px 0;
	}

	> .charts {
		> .label {
			margin-bottom: 12px;
			font-weight: bold;
		}
	}
}
</style>

<style lang="scss" module>
.ip {
	display: flex;
	word-break: break-all;

	> :global(.date) {
		color: var(--MI_THEME-fgTransparentWeak);
	}

	> :global(.ip) {
		margin-left: auto;
	}
}

.roleTable,
.announcementTable {
	table-layout: fixed;
	min-width: 900px;
}

.roleNameColumn {
	width: 230px;
}

.announcementTitleColumn {
	width: 300px;
}

.typeColumn {
	width: 90px;
}

.permissionColumn {
	width: 110px;
}

.dateColumn {
	width: 160px;
}

.roleActionsColumn {
	width: 140px;
}

.announcementActionsColumn {
	width: 80px;
}

.roleName,
.announcementTitle {
	width: 100%;
	text-align: start;

	> i {
		flex-shrink: 0;
	}

	> :last-child {
		overflow: hidden;
		white-space: nowrap;
		text-overflow: ellipsis;
	}
}

.roleName {
	color: var(--role-color);
}

.roleBadge {
	flex-shrink: 0;
	width: 1.3em;
	height: 1.3em;
	object-fit: contain;
}

.ellipsis {
	min-width: 0;
	overflow: hidden;
	white-space: nowrap;
	text-overflow: ellipsis;
}

.announcementText {
	display: -webkit-box;
	overflow: hidden;
	-webkit-box-orient: vertical;
	-webkit-line-clamp: 2;
	overflow-wrap: anywhere;
}

.dangerAction {
	color: var(--MI_THEME-error);
}
</style>

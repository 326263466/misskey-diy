<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<MkModalWindow ref="dialog" admin :width="560" :height="640" autoHeight closeButtonRight :closeOnBackdrop="false" :withCloseButton="!saving" headerIcon="ti ti-users" role="dialog" aria-modal="true" tabindex="-1" :aria-label="title" @close="cancel" @closed="emit('closed')">
	<template #header>{{ title }}</template>
	<div class="_gaps" :class="$style.body" :aria-busy="loading || saving">
		<MkLoading v-if="loading"/>
		<MkError v-else-if="loadError" @retry="load"/>
		<template v-else>
			<MkButton v-if="subject.kind === 'role'" small :disabled="saving || choosing" @click="addMember"><i class="ti ti-user-plus" aria-hidden="true"></i> {{ i18n.ts.addUser }}</MkButton>
			<MkPaginationBar v-model:page="page" v-model:pageSize="pageSize" :items="visibleRows" :total="subject.kind === 'role' ? memberTotal : undefined" :disabled="saving || choosing">
				<template #default="{ items }">
					<div v-if="items.length" class="_gaps_s">
						<div v-for="row in items" :key="row.id" :class="$style.row">
							<label :class="$style.choice">
								<input v-model="row.selected" type="checkbox" :disabled="saving || !row.editable">
								<span>{{ row.label }}</span>
							</label>
							<MkSelect v-if="row.selected && !row.assigned" v-model="row.duration" :disabled="saving" :items="periods">
								<template #label>{{ i18n.ts.period }}</template>
							</MkSelect>
							<small v-else-if="row.selected && row.editable" class="_adminTableSecondary"><MkTime v-if="row.expiresAt" :time="row.expiresAt" mode="absolute"/><span v-else>{{ i18n.ts.indefinitely }}</span></small>
							<small v-else-if="row.conditional" class="_adminTableSecondary">{{ i18n.ts._role.conditional }}</small>
						</div>
					</div>
					<MkResult v-else type="empty" :text="subject.kind === 'role' ? i18n.ts.noUsers : i18n.ts.noRole"/>
				</template>
			</MkPaginationBar>
			<MkInfo v-if="failedRow" warn role="alert">{{ failedRow }} · {{ i18n.ts.somethingHappened }}</MkInfo>
		</template>
	</div>
	<template #footer><MkAdminDialogFooter :busy="saving" :disabled="loading || choosing || !changed.length" @save="save" @cancel="cancel"/></template>
</MkModalWindow>
</template>

<script lang="ts" setup>
import { computed, onBeforeUnmount, onMounted, ref, useTemplateRef, watch } from 'vue';
import type { entities } from 'misskey-js';
import type { AdminActionUser } from '@/composables/use-admin-account-actions.js';
import MkAdminDialogFooter from '@/components/MkAdminDialogFooter.vue';
import MkButton from '@/components/MkButton.vue';
import MkInfo from '@/components/MkInfo.vue';
import MkModalWindow from '@/components/MkModalWindow.vue';
import MkPaginationBar from '@/components/MkPaginationBar.vue';
import MkSelect from '@/components/MkSelect.vue';
import { acct } from '@@/js/user.js';
import { canEditRoleMembers, isSystemAccount } from '@/composables/use-admin-account-actions.js';
import { rolesCache } from '@/cache.js';
import { globalEvents } from '@/events.js';
import { $i } from '@/i.js';
import { i18n } from '@/i18n.js';
import * as os from '@/os.js';
import { misskeyApi } from '@/utility/misskey-api.js';

const props = defineProps<{
	subject: { kind: 'user'; user: AdminActionUser } | { kind: 'role'; role: entities.Role };
}>();
const emit = defineEmits<{ closed: []; updated: [] }>();

type Membership = {
	id: string;
	label: string;
	assigned: boolean;
	selected: boolean;
	editable: boolean;
	conditional: boolean;
	expiresAt: string | null;
	duration: number;
};

const dialog = useTemplateRef('dialog');
const rows = ref<Membership[]>([]);
const page = ref(1);
const pageSize = ref(20);
const memberTotal = ref(0);
const pageIds = ref(new Set<string>());
const visibleRows = computed(() => props.subject.kind === 'user' ? rows.value : rows.value.filter(row => pageIds.value.has(row.id) || !row.assigned && row.selected));
const changed = computed(() => rows.value.filter(row => row.editable && row.selected !== row.assigned));
const loading = ref(true);
const loadError = ref(false);
const saving = ref(false);
const choosing = ref(false);
const failedRow = ref('');
const title = computed(() => props.subject.kind === 'user'
	? `${i18n.ts._adminUser.manageRoles} · @${acct(props.subject.user)}`
	: `${i18n.ts._role.manageMembers} · ${props.subject.role.name}`);
const hour = 60 * 60 * 1000;
const periods = [
	{ value: 0, label: i18n.ts.indefinitely },
	{ value: hour, label: i18n.ts.oneHour },
	{ value: 24 * hour, label: i18n.ts.oneDay },
	{ value: 7 * 24 * hour, label: i18n.ts.oneWeek },
	{ value: 30 * 24 * hour, label: i18n.ts.oneMonth },
];
const controller = new AbortController();
let revision = 0;
onMounted(load);
onBeforeUnmount(() => controller.abort());
watch([page, pageSize], () => { if (props.subject.kind === 'role') void load(); });

async function load() {
	const current = ++revision;
	loading.value = true;
	loadError.value = false;
	try {
		if (props.subject.kind === 'user') {
			const [roles, info] = await Promise.all([
				misskeyApi('admin/roles/list', {}, undefined, controller.signal),
				misskeyApi('admin/show-user', { userId: props.subject.user.id }, undefined, controller.signal),
			]);
			const active = new Set(info.roles.map(role => role.id));
			const assignments = new Map(info.roleAssigns.map(assignment => [assignment.roleId, assignment.expiresAt]));
			rows.value = roles.filter(role => active.has(role.id) || canEditRoleMembers(role)).map(role => ({
				id: role.id, label: role.name, assigned: active.has(role.id), selected: active.has(role.id),
				editable: !!canEditRoleMembers(role), conditional: role.target === 'conditional',
				expiresAt: assignments.get(role.id) ?? null, duration: 0,
			}));
		} else {
			const result = await misskeyApi('admin/roles/users', { roleId: props.subject.role.id, page: page.value, pageSize: pageSize.value }, undefined, controller.signal);
			if (current !== revision) return;
			memberTotal.value = result.total;
			pageIds.value = new Set(result.items.map(item => item.user.id));
			const pending = new Map(changed.value.map(row => [row.id, row]));
			for (const { user, expiresAt } of result.items) {
				pending.set(user.id, {
					id: user.id, label: `@${acct(user)}`, assigned: true, selected: pending.get(user.id)?.selected ?? true,
					editable: !isSystemAccount(user), conditional: false, expiresAt: expiresAt ?? null, duration: 0,
				});
			}
			rows.value = [...pending.values()];
			page.value = result.page;
		}
	} catch {
		if (current === revision) loadError.value = true;
	} finally {
		if (current === revision) loading.value = false;
	}
}

async function addMember() {
	if (props.subject.kind !== 'role' || saving.value || choosing.value || !canEditRoleMembers(props.subject.role)) return;
	choosing.value = true;
	try {
		const user = await os.selectUser({ admin: true, includeSelf: true, excludeUserIds: rows.value.filter(row => row.selected).map(row => row.id), signal: controller.signal });
		if (!user || controller.signal.aborted) return;
		if (isSystemAccount(user)) {
			os.toast(i18n.ts.isSystemAccount, 'error');
			return;
		}
		const previous = rows.value.find(row => row.id === user.id);
		if (previous) {
			previous.selected = true;
			return;
		}
		const roleId = props.subject.role.id;
		const assignment = memberTotal.value > pageIds.value.size ? await getAssignment(user.id, roleId, user.staffRole === 'administrator') : undefined;
		if (controller.signal.aborted) return;
		rows.value.unshift({ id: user.id, label: `@${acct(user)}`, assigned: assignment !== undefined, selected: true, editable: true, conditional: false, expiresAt: assignment ?? null, duration: 0 });
		if (assignment !== undefined) pageIds.value.add(user.id);
	} catch {
		if (!controller.signal.aborted) os.toast(i18n.ts.somethingHappened, 'error');
	} finally {
		choosing.value = false;
	}
}

// null is a permanent grant; undefined means no current grant.
async function getAssignment(userId: string, roleId: string, protectedProfile: boolean): Promise<string | null | undefined> {
	if (!protectedProfile || $i?.isAdmin) {
		const info = await misskeyApi('admin/show-user', { userId }, undefined, controller.signal);
		return info.roleAssigns.find(item => item.roleId === roleId && (!item.expiresAt || Date.parse(item.expiresAt) > Date.now()))?.expiresAt;
	}
	// A moderator may manage this role without access to the administrator's private profile.
	for (let currentPage = 1; ; currentPage++) {
		const result = await misskeyApi('admin/roles/users', { roleId, page: currentPage, pageSize: 100 }, undefined, controller.signal);
		const member = result.items.find(item => item.user.id === userId);
		if (member) return member.expiresAt ?? null;
		if (result.page * result.pageSize >= result.total || result.items.length === 0) return undefined;
	}
}

function cancel() {
	if (!saving.value) dialog.value?.close();
}

async function save() {
	if (saving.value || choosing.value || !changed.value.length) return;
	const subject = props.subject;
	if (subject.kind === 'role' && !canEditRoleMembers(subject.role)) return;
	saving.value = true;
	failedRow.value = '';
	const updatedUsers = new Set<string>();
	try {
		for (const row of changed.value) {
			if (controller.signal.aborted) return;
			const roleId = subject.kind === 'role' ? subject.role.id : row.id;
			const userId = subject.kind === 'user' ? subject.user.id : row.id;
			const expiresAt = row.duration ? Date.now() + row.duration : null;
			try {
				if (row.selected) await misskeyApi('admin/roles/assign', { roleId, userId, expiresAt });
				else await misskeyApi('admin/roles/unassign', { roleId, userId });
			} catch {
				// A concurrent edit or a lost response may already have applied this change.
				try {
					const actual = await getAssignment(userId, roleId, subject.kind === 'role');
					const desired = row.selected ? (expiresAt == null ? null : new Date(expiresAt).toISOString()) : undefined;
					if (actual !== desired) {
						failedRow.value = row.label;
						return;
					}
				} catch {
					failedRow.value = row.label;
					return;
				}
			}
			row.assigned = row.selected;
			row.expiresAt = row.selected && expiresAt != null ? new Date(expiresAt).toISOString() : null;
			updatedUsers.add(userId);
		}
		dialog.value?.close();
	} finally {
		saving.value = false;
		if (updatedUsers.size) {
			rolesCache.delete();
			for (const userId of updatedUsers) globalEvents.emit('userRolesUpdated', userId);
			emit('updated');
		}
	}
}
</script>

<style lang="scss" module>
.body { padding: var(--MI-cardPadding); }
.row {
	display: flex;
	align-items: center;
	justify-content: space-between;
	gap: var(--MI-marginHalf);
	flex-wrap: wrap;
	padding-block: var(--MI-marginHalf);
	border-bottom: var(--MI-divider);
}
.choice {
	display: inline-flex;
	align-items: center;
	gap: var(--MI-marginHalf);
	overflow-wrap: anywhere;
	input { accent-color: var(--MI_THEME-accent); }
}
</style>

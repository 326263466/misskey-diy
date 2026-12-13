<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<PageWithHeader v-model:tab="tab" contentCard paginationFooter :tabs="headerTabs">
	<template v-if="iAmAdmin" #header-actions>
		<div class="_adminToolbar _adminHeaderToolbar">
			<div class="_adminToolbarActions">
				<MkButton small @click="openBaseRoleDialog($event)"><i class="ti ti-adjustments" aria-hidden="true"></i> {{ i18n.ts._role.baseRole }}</MkButton>
				<MkButton small primary @click="openDialog('edit', null, $event)"><i class="ti ti-plus" aria-hidden="true"></i> {{ i18n.ts._role.new }}</MkButton>
			</div>
		</div>
	</template>
	<div class="_pageBody">
		<div class="_gaps">
			<div class="_adminPanel">
				<MkPaginationBar :key="tab" v-slot="{ items }" :items="tabRoles" inPageFooter>
						<MkAdminTable :columns="tableColumns" :empty="tabRoles.length === 0">
							<tr v-for="role in items" :key="role.id">
								<td class="_adminTableMain">
									<button
										type="button"
										class="_button _adminTableIdentity"
										:class="$style.roleName"
										:style="{ '--role-color': role.color ?? 'var(--MI_THEME-fgTransparentWeak)' }"
										@click="iAmAdmin ? openDialog('edit', role, $event) : canEditRoleMembers(role) ? openDialog('members', role, $event) : undefined"
									>
										<img v-if="role.iconUrl" :class="$style.roleBadge" :src="role.iconUrl" alt="" loading="lazy" decoding="async"/>
										<i v-else-if="role.isAdministrator" class="ti ti-crown" aria-hidden="true"></i>
										<i v-else-if="role.isModerator" class="ti ti-shield" aria-hidden="true"></i>
										<i v-else class="ti ti-user" aria-hidden="true"></i>
										<span class="_adminTableText"><Mfm :text="role.name" :plain="true" :nowrap="true"/></span>
									</button>
								</td>
								<td><span class="_adminTableText"><Mfm v-if="role.description" :text="role.description" :plain="true" :nowrap="true"/><span v-else>-</span></span></td>
								<td>{{ role.isAdministrator ? i18n.ts.administrator : role.isModerator ? i18n.ts.moderator : i18n.ts.normal }}</td>
								<td>
									<span class="_adminTableStatus" :style="{ '--admin-statusColor': role.isPublic ? 'var(--MI_THEME-success)' : 'var(--MI_THEME-fgTransparentWeak)' }">
										<i :class="role.isPublic ? 'ti ti-world' : 'ti ti-lock'" aria-hidden="true"></i> {{ role.isPublic ? i18n.ts.public : i18n.ts.private }}
									</span>
								</td>
								<td class="_adminTableNumber">{{ role.target === 'manual' ? number(role.usersCount) : '?' }}</td>
								<td v-if="showActions" class="_adminTableActions">
									<div class="_adminTableTools">
										<button v-if="canEditRoleMembers(role)" type="button" class="_button _textButton" aria-haspopup="dialog" @click="openDialog('members', role, $event)">{{ i18n.ts._role.manageMembers }}</button>
										<button v-if="iAmAdmin" type="button" class="_button _textButton" aria-haspopup="dialog" @click="openDialog('edit', role, $event)">{{ i18n.ts._role.edit }}</button>
									</div>
								</td>
							</tr>
						</MkAdminTable>
				</MkPaginationBar>
			</div>
		</div>
	</div>
</PageWithHeader>
<Teleport to="#misskey-popups" defer>
	<RoleEditorDialog v-if="dialogMode === 'edit'" :role="dialogRole ?? undefined" :target="tab" :returnFocusTo="dialogTrigger" @saved="refreshRoles" @closed="dialogMode = null"/>
	<RoleMembershipDialog v-if="dialogMode === 'members' && dialogRole" :subject="{ kind: 'role', role: dialogRole }" :returnFocusTo="dialogTrigger" @updated="refreshRoles" @closed="dialogMode = null"/>
	<MkModalWindow
		v-if="baseRoleDialogOpen"
		ref="baseDialog"
		:withCloseButton="!savingBase"
		:width="720"
		:closeOnBackdrop="false"
		headerIcon="ti ti-adjustments"
		role="dialog"
		tabindex="-1"
		aria-modal="true"
		:aria-label="i18n.ts._role.baseRole"
		@close="closeBase"
		@closed="onBaseRoleDialogClosed"
	>
		<template #header>{{ i18n.ts._role.baseRole }}</template>
		<div class="_gaps_s" :inert="savingBase">
			<MkInput v-model="baseRoleQ" type="search" :placeholder="i18n.ts.search">
				<template #prefix><i class="ti ti-search"></i></template>
			</MkInput>
			<XPolicyEditor v-model:rolePolicies="policies" :isBaseRole="true" :roleQuery="baseRoleQ"/>
		</div>
		<template #footer>
			<MkAdminDialogFooter :busy="savingBase" @cancel="closeBase" @save="updateBaseRole"/>
		</template>
	</MkModalWindow>
</Teleport>
</template>

<script lang="ts" setup>
import MkAdminTable from '@/components/MkAdminTable.vue';
import { computed, ref, shallowRef, useTemplateRef, inject, watch, onActivated, onDeactivated, nextTick } from 'vue';
import MkInput from '@/components/MkInput.vue';
import MkButton from '@/components/MkButton.vue';
import MkModalWindow from '@/components/MkModalWindow.vue';
import type { entities } from 'misskey-js';
import MkAdminDialogFooter from '@/components/MkAdminDialogFooter.vue';
import RoleEditorDialog from './roles.editor-dialog.vue';
import RoleMembershipDialog from './roles.membership-dialog.vue';
import MkPaginationBar from '@/components/MkPaginationBar.vue';
import XPolicyEditor from './roles.policy-editor.vue';
import * as os from '@/os.js';
import { misskeyApi } from '@/utility/misskey-api.js';
import { i18n } from '@/i18n.js';
import { definePage } from '@/page.js';
import { instance, fetchInstance } from '@/instance.js';
import { deepClone } from '@/utility/clone.js';
import number from '@/filters/number.js';
import { DI } from '@/di.js';
import { iAmAdmin } from '@/i.js';
import { canEditRoleMembers } from '@/composables/use-admin-account-actions.js';
import { rolesCache } from '@/cache.js';

const dialogMode = ref<'edit' | 'members' | null>(null);
const dialogRole = shallowRef<entities.Role | null>(null);
const dialogTrigger = shallowRef<HTMLElement | null>(null);
const baseDialog = useTemplateRef('baseDialog');
const savingBase = ref(false);
const policies = ref(deepClone(instance.policies));
const baseRoleQ = ref('');
const baseRoleDialogOpen = ref(false);
const pageActive = inject(DI.pageActive, ref(true));
const componentActive = ref(true);
let baseRoleFocusTarget: HTMLElement | null = null;

function openBaseRoleDialog(event: PointerEvent) {
	if (!pageActive.value || !componentActive.value) return;
	baseRoleFocusTarget = event.currentTarget instanceof HTMLElement ? event.currentTarget : null;
	policies.value = deepClone(instance.policies);
	baseRoleQ.value = '';
	baseRoleDialogOpen.value = true;
}

function onBaseRoleDialogClosed() {
	baseRoleDialogOpen.value = false;
	const target = baseRoleFocusTarget;
	baseRoleFocusTarget = null;
	if (!target || !pageActive.value || !componentActive.value) return;
	nextTick(() => {
		if (pageActive.value && componentActive.value && target.isConnected) target.focus({ preventScroll: true });
	});
}

function dismissBaseRoleDialog() {
	dialogMode.value = null;
	baseRoleFocusTarget = null;
	baseRoleDialogOpen.value = false;
}

watch(pageActive, value => {
	if (!value) dismissBaseRoleDialog();
}, { flush: 'sync' });
onActivated(() => { componentActive.value = true; });
onDeactivated(() => {
	componentActive.value = false;
	dismissBaseRoleDialog();
});

const roles = ref(await misskeyApi('admin/roles/list'));
const tab = ref<'manual' | 'conditional'>('manual');
const tabRoles = computed(() => roles.value.filter(role => role.target === tab.value));
const showActions = computed(() => iAmAdmin || tabRoles.value.some(canEditRoleMembers));

const tableColumns = computed(() => [
	{ label: i18n.ts._adminTable.role },
	{ label: i18n.ts.description },
	{ label: i18n.ts._role.permission },
	{ label: i18n.ts.visibility },
	{ label: i18n.ts._adminTable.members, labelClassName: '_adminTableNumber' },
	...(showActions.value ? [{ label: i18n.ts.operations, labelClassName: '_adminTableActions' }] : []),
]);

function closeBase() {
	if (!savingBase.value) baseDialog.value?.close();
}

async function updateBaseRole() {
	if (savingBase.value) return;
	savingBase.value = true;
	try {
		await os.apiWithDialog('admin/roles/update-default-policies', {
			// @ts-expect-error The generated schema omits current policy properties.
			policies: deepClone(policies.value),
		});
		os.toast(i18n.ts.saved, 'success');
		baseDialog.value?.close();
		await fetchInstance(true);
	} catch {
		// Keep the draft when saving fails.
	} finally {
		savingBase.value = false;
	}
}

function openDialog(mode: 'edit' | 'members', role: entities.Role | null, event: MouseEvent) {
	dialogTrigger.value = event.currentTarget as HTMLElement;
	dialogRole.value = role;
	dialogMode.value = mode;
}

async function refreshRoles() {
	try {
		roles.value = await rolesCache.fetch();
	} catch {
		os.toast(i18n.ts.somethingHappened, 'error');
	}
}

const headerTabs = computed(() => [{
	key: 'manual',
	title: i18n.ts._role.manualRoles,
	icon: 'ti ti-user-check',
}, {
	key: 'conditional',
	title: i18n.ts._role.conditionalRoles,
	icon: 'ti ti-filter',
}]);

definePage(() => ({
	title: i18n.ts._adminMenu.roles,
	icon: 'ti ti-badges',
}));
</script>

<style lang="scss" module>
.roleName {
	padding-left: 10px;
	border-left: 3px solid var(--role-color);
	max-width: 100%;
	font-weight: normal;
	text-align: start;
}

.roleBadge {
	width: 24px;
	height: 24px;
	object-fit: contain;
	flex-shrink: 0;
}

</style>

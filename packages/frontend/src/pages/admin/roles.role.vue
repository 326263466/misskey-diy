<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<PageWithHeader contentCard paginationFooter>
	<template #header-actions>
		<div class="_adminToolbar _adminHeaderToolbar" :class="$style.userToolbar">
			<span v-if="role.target === 'manual'" :class="$style.usersTitle"><i class="ti ti-users" aria-hidden="true"></i> {{ i18n.ts.users }} <span class="_adminTableSecondary">{{ usersPaginator.total.value ?? role.usersCount }}</span></span>
			<MkButton v-if="iAmAdmin" small :disabled="busy || dialogMode != null" aria-haspopup="dialog" @click="openDialog('edit', $event)"><i class="ti ti-pencil"></i> {{ i18n.ts._role.edit }}</MkButton>
			<MkButton small @click="openInfoDialog($event)"><i class="ti ti-info-circle" aria-hidden="true"></i> {{ i18n.ts.info }}</MkButton>
			<MkButton v-if="iAmAdmin" small danger :disabled="busy || dialogMode != null" @click="del"><i class="ti ti-trash"></i> {{ i18n.ts.delete }}</MkButton>
			<MkButton v-if="canEditRoleMembers(role)" small :disabled="busy || dialogMode != null" aria-haspopup="dialog" @click="openDialog('members', $event)"><i class="ti ti-plus"></i> {{ i18n.ts.assign }}</MkButton>
		</div>
	</template>
	<div class="_pageBody">
		<div class="_gaps">
			<div class="_adminPanel">
				<section v-if="role.target === 'manual'">
					<MkPagination :paginator="usersPaginator" inPageFooter>
						<template #empty><MkResult type="empty" :text="i18n.ts.noUsers"/></template>

						<template #default="{ items }">
							<MkAdminTable :columns="tableColumns">
								<tr v-for="item in items" :key="item.id">
									<td class="_adminTableMain">
										<MkA class="_adminTableIdentity" :to="`/admin/user/${item.user.id}`" behavior="window" :title="`@${item.user.username}`">
											<MkAvatar class="_adminTableAvatar" :user="item.user" imageOnly/>
											<MkUserName class="_adminTableText" :user="item.user"/>
										</MkA>
									</td>
									<td :class="$style.date"><MkTime :time="item.createdAt" mode="absolute"/></td>
									<td :class="$style.date"><MkTime v-if="item.expiresAt" :time="item.expiresAt" mode="absolute"/><span v-else>{{ i18n.ts.indefinitely }}</span></td>
									<td v-if="canEditRoleMembers(role)" class="_adminTableActions">
										<div class="_adminTableTools">
											<button type="button" class="_button _textButton" :disabled="busy || dialogMode != null" style="color: var(--MI_THEME-error)" @click="unassign(item.user)"> {{ i18n.ts.unassign }}</button>
										</div>
									</td>
								</tr>
							</MkAdminTable>
						</template>
					</MkPagination>
				</section>
				<MkInfo v-else>{{ i18n.ts._role.isConditionalRole }}</MkInfo>
			</div>
		</div>
	</div>
</PageWithHeader>
<Teleport to="#misskey-popups" defer>
	<RoleEditorDialog v-if="dialogMode === 'edit'" :role="role" :returnFocusTo="dialogTrigger" @saved="refreshRole" @closed="dialogMode = null"/>
	<RoleMembershipDialog v-if="dialogMode === 'members'" :subject="{ kind: 'role', role }" :returnFocusTo="dialogTrigger" @updated="usersPaginator.reload()" @closed="dialogMode = null"/>
	<MkModalWindow
		v-if="infoDialogOpen"
		:width="640"
		:height="720"
		autoHeight
		headerIcon="ti ti-info-circle"
		role="dialog"
		tabindex="-1"
		aria-modal="true"
		:aria-label="i18n.ts.info"
		@closed="onInfoDialogClosed"
	>
		<template #header>{{ i18n.ts.info }} · {{ role.name }}</template>
		<div :class="$style.infoDialog"><XEditor :modelValue="role" readonly/></div>
	</MkModalWindow>
</Teleport>
</template>

<script lang="ts" setup>
import MkAdminTable from '@/components/MkAdminTable.vue';
import { computed, markRaw, reactive, ref, inject, watch, onActivated, onBeforeUnmount, onDeactivated, nextTick } from 'vue';
import * as Misskey from 'misskey-js';
import XEditor from './roles.editor.vue';
import MkModalWindow from '@/components/MkModalWindow.vue';
import RoleEditorDialog from './roles.editor-dialog.vue';
import RoleMembershipDialog from './roles.membership-dialog.vue';
import { acct } from '@@/js/user.js';
import * as os from '@/os.js';
import { misskeyApi } from '@/utility/misskey-api.js';
import { i18n } from '@/i18n.js';
import { definePage } from '@/page.js';
import MkButton from '@/components/MkButton.vue';
import MkInfo from '@/components/MkInfo.vue';
import MkPagination from '@/components/MkPagination.vue';
import { useRouter } from '@/router.js';
import { PagedPaginator } from '@/utility/paged-paginator.js';
import { DI } from '@/di.js';
import { rolesCache } from '@/cache.js';
import { globalEvents } from '@/events.js';
import { isAccountSessionErrorHandled } from '@/utility/account-session-error.js';
import { iAmAdmin } from '@/i.js';
import { canEditRoleMembers } from '@/composables/use-admin-account-actions.js';

const router = useRouter();
const closeWindow = inject<(() => void) | null>('pageWindowClose', null);

const props = defineProps<{
	id: string;
}>();

const usersPaginator = markRaw(new PagedPaginator('admin/roles/users', {
	pageSize: 20,
	computedParams: computed(() => props.id ? ({
		roleId: props.id,
	}) : undefined),
}));

const infoDialogOpen = ref(false);
const pageActive = inject(DI.pageActive, ref(true));
const componentActive = ref(true);
const busy = ref(false);
const dialogMode = ref<'edit' | 'members' | null>(null);
const dialogTrigger = ref<HTMLElement | null>(null);
let pageGeneration = 0;
let infoFocusTarget: HTMLElement | null = null;

function isCurrent(generation: number, roleId: string) {
	return pageActive.value && componentActive.value && generation === pageGeneration && props.id === roleId;
}

function openInfoDialog(event: PointerEvent) {
	if (!pageActive.value || !componentActive.value) return;
	infoFocusTarget = event.currentTarget instanceof HTMLElement ? event.currentTarget : null;
	infoDialogOpen.value = true;
}

function onInfoDialogClosed() {
	infoDialogOpen.value = false;
	const target = infoFocusTarget;
	infoFocusTarget = null;
	if (!target || !pageActive.value || !componentActive.value) return;
	nextTick(() => {
		if (pageActive.value && componentActive.value && target.isConnected) target.focus({ preventScroll: true });
	});
}

function dismissInfoDialog() {
	dialogMode.value = null;
	infoFocusTarget = null;
	infoDialogOpen.value = false;
}

watch(pageActive, value => {
	if (!value) {
		pageGeneration++;
		dismissInfoDialog();
	}
}, { flush: 'sync' });
watch(() => props.id, () => { pageGeneration++; }, { flush: 'sync' });
onActivated(() => { componentActive.value = true; });
onDeactivated(() => {
	componentActive.value = false;
	pageGeneration++;
	dismissInfoDialog();
});
onBeforeUnmount(() => { componentActive.value = false; pageGeneration++; });

const role = reactive(await misskeyApi('admin/roles/show', {
	roleId: props.id,
}));

const tableColumns = computed(() => [
	{ label: i18n.ts.user },
	{ label: i18n.ts._adminTable.assignedAt },
	{ label: i18n.ts.period },
	...(canEditRoleMembers(role) ? [{ label: i18n.ts.operations, labelClassName: '_adminTableActions' }] : []),
]);

function openDialog(mode: 'edit' | 'members', event: MouseEvent) {
	dialogTrigger.value = event.currentTarget as HTMLElement;
	dialogMode.value = mode;
}

async function refreshRole() {
	try {
		Object.assign(role, await misskeyApi('admin/roles/show', { roleId: role.id }));
	} catch (error) {
		if (!isAccountSessionErrorHandled(error)) os.toast(i18n.ts.somethingHappened, 'error');
	}
}

async function del() {
	if (busy.value || dialogMode.value != null || !pageActive.value || !componentActive.value) return;
	const roleId = role.id;
	const generation = pageGeneration;
	busy.value = true;
	try {
		const { canceled } = await os.confirm({
			admin: true,
			type: 'warning',
			text: i18n.tsx.deleteAreYouSure({ x: role.name }),
		});
		if (canceled || !isCurrent(generation, roleId)) return;
		await os.apiWithDialog('admin/roles/delete', { roleId });
		rolesCache.delete();
		void rolesCache.fetch().catch(() => {});
		if (!isCurrent(generation, roleId)) return;
		if (closeWindow) closeWindow();
		else router.push('/admin/roles');
	} catch {
		// apiWithDialog 已提示错误。
	} finally {
		busy.value = false;
	}
}

async function unassign(user: Misskey.entities.UserLite) {
	if (busy.value || !canEditRoleMembers(role)) return;
	const generation = pageGeneration;
	const roleId = role.id;
	busy.value = true;
	try {
		const { canceled } = await os.confirm({ admin: true, type: 'warning', title: i18n.ts.unassign, text: `@${acct(user)} · ${role.name}`, okText: i18n.ts.unassign });
		if (canceled || !isCurrent(generation, roleId)) return;
		await os.apiWithDialog('admin/roles/unassign', { roleId, userId: user.id });
		rolesCache.delete();
		globalEvents.emit('userRolesUpdated', user.id);
		if (isCurrent(generation, roleId)) {
			await usersPaginator.reload();
		}
	} catch {
		// apiWithDialog reports write failures.
	} finally {
		busy.value = false;
	}
}

definePage(() => ({
	title: `${i18n.ts.role}: ${role.name}`,
	documentTitle: role.name,
	icon: 'ti ti-badge',
}));
</script>

<style lang="scss" module>
.userToolbar {
	display: flex;
	align-items: center;
	flex-wrap: wrap;
	gap: 12px;
}

.usersTitle {
	margin: 0 auto 0 0;
	font-size: 1em;
	font-weight: 600;
}

.date {
	white-space: nowrap;
}

.infoDialog {
	padding: var(--MI-cardPadding);
}
</style>

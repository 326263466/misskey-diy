<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<PageWithHeader contentCard paginationFooter>
	<template #header-actions>
		<div class="_adminToolbar _adminHeaderToolbar" :class="$style.userToolbar">
			<span v-if="role.target === 'manual'" :class="$style.usersTitle"><i class="ti ti-users" aria-hidden="true"></i> {{ i18n.ts.users }} <span class="_adminTableSecondary">{{ role.usersCount }}</span></span>
			<MkButton small :disabled="busy || editing" @click="edit"><i class="ti ti-pencil"></i> {{ i18n.ts.edit }}</MkButton>
			<MkButton small @click="openInfoDialog($event)"><i class="ti ti-info-circle" aria-hidden="true"></i> {{ i18n.ts.info }}</MkButton>
			<MkButton small danger :disabled="busy || editing" @click="del"><i class="ti ti-trash"></i> {{ i18n.ts.delete }}</MkButton>
			<MkButton v-if="role.target === 'manual'" small :disabled="busy || editing" @click="assign"><i class="ti ti-plus"></i> {{ i18n.ts.assign }}</MkButton>
		</div>
	</template>
	<div class="_pageBody">
		<div class="_gaps">
			<div class="_adminPanel">
				<section v-if="role.target === 'manual'">
					<MkPagination :paginator="usersPaginator" inPageFooter>
						<template #empty><MkResult type="empty" :text="i18n.ts.noUsers"/></template>

						<template #default="{ items }">
							<div class="_adminTableContainer">
								<table class="_adminTable">
									<thead>
										<tr>
											<th scope="col">{{ i18n.ts.user }}</th>
											<th scope="col">{{ i18n.ts._adminTable.assignedAt }}</th>
											<th scope="col">{{ i18n.ts.period }}</th>
											<th scope="col" class="_adminTableActions">{{ i18n.ts.operations }}</th>
										</tr>
									</thead>
									<tbody>
										<tr v-for="item in items" :key="item.id">
											<td class="_adminTableMain">
												<MkA class="_adminTableIdentity" :to="`/admin/user/${item.user.id}`" behavior="window" :title="`@${item.user.username}`">
													<MkAvatar class="_adminTableAvatar" :user="item.user" imageOnly/>
													<MkUserName class="_adminTableText" :user="item.user"/>
												</MkA>
											</td>
											<td :class="$style.date"><MkTime :time="item.createdAt" mode="absolute"/></td>
											<td :class="$style.date">{{ item.expiresAt ? new Date(item.expiresAt).toLocaleString() : i18n.ts.indefinitely }}</td>
											<td class="_adminTableActions">
												<div class="_adminTableTools">
													<MkA class="_textButton" :to="`/admin/user/${item.user.id}`" behavior="window">{{ i18n.ts.details }}</MkA>
													<button type="button" class="_button _textButton" :disabled="busy || editing" style="color: var(--MI_THEME-error)" @click="unassign(item.user.id, $event)"> {{ i18n.ts.unassign }}</button>
												</div>
											</td>
										</tr>
									</tbody>
								</table>
							</div>
						</template>
					</MkPagination>
				</section>
				<MkInfo v-else>{{ i18n.ts._role.isConditionalRole }}</MkInfo>
			</div>
		</div>
	</div>
</PageWithHeader>
<Teleport to="#misskey-popups" defer>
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
import { computed, markRaw, reactive, ref, inject, watch, onActivated, onBeforeUnmount, onDeactivated, nextTick } from 'vue';
import * as Misskey from 'misskey-js';
import XEditor from './roles.editor.vue';
import MkModalWindow from '@/components/MkModalWindow.vue';
import MkPageWindow from '@/components/MkPageWindow.vue';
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
const editing = ref(false);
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

function edit() {
	if (busy.value || editing.value || !pageActive.value || !componentActive.value) return;
	editing.value = true;
	const roleId = role.id;
	const { dispose } = os.popup(MkPageWindow, { initialPath: `/admin/roles/${role.id}/edit` }, {
		closed: async () => {
			dispose();
			try {
				const result = await misskeyApi('admin/roles/show', { roleId });
				if (props.id === roleId) Object.assign(role, result);
			} catch (error) {
				if (props.id === roleId && !isAccountSessionErrorHandled(error)) os.toast(i18n.ts.somethingHappened, 'error');
			} finally {
				editing.value = false;
			}
		},
	});
}

async function del() {
	if (busy.value || editing.value || !pageActive.value || !componentActive.value) return;
	const roleId = role.id;
	const generation = pageGeneration;
	busy.value = true;
	try {
		const { canceled } = await os.confirm({
			type: 'warning',
			text: i18n.tsx.deleteAreYouSure({ x: role.name }),
		});
		if (canceled || !isCurrent(generation, roleId)) return;
		await os.apiWithDialog('admin/roles/delete', { roleId });
		rolesCache.delete();
		if (!isCurrent(generation, roleId)) return;
		os.toast(i18n.ts.deleteSucceeded, 'success');
		if (closeWindow) closeWindow();
		else router.push('/admin/roles');
	} catch {
		// apiWithDialog 已提示错误。
	} finally {
		busy.value = false;
	}
}

async function assign() {
	if (busy.value || editing.value || !pageActive.value || !componentActive.value) return;
	const roleId = role.id;
	const generation = pageGeneration;
	busy.value = true;
	try {
		const user = await os.selectUser({ includeSelf: true });
		if (!user || !isCurrent(generation, roleId)) return;

		const { canceled: canceled2, result: period } = await os.select({
			title: i18n.ts.period + ': ' + role.name,
			items: [{
				value: 'indefinitely', label: i18n.ts.indefinitely,
			}, {
				value: 'oneHour', label: i18n.ts.oneHour,
			}, {
				value: 'oneDay', label: i18n.ts.oneDay,
			}, {
				value: 'oneWeek', label: i18n.ts.oneWeek,
			}, {
				value: 'oneMonth', label: i18n.ts.oneMonth,
			}],
			default: 'indefinitely',
		});
		if (canceled2 || !isCurrent(generation, roleId)) return;

		const expiresAt = period === 'indefinitely' ? null
			: period === 'oneHour' ? Date.now() + (1000 * 60 * 60)
			: period === 'oneDay' ? Date.now() + (1000 * 60 * 60 * 24)
			: period === 'oneWeek' ? Date.now() + (1000 * 60 * 60 * 24 * 7)
			: period === 'oneMonth' ? Date.now() + (1000 * 60 * 60 * 24 * 30)
			: null;

		await os.apiWithDialog('admin/roles/assign', { roleId, userId: user.id, expiresAt });
		globalEvents.emit('userRolesUpdated', user.id);
		rolesCache.delete();
		if (isCurrent(generation, roleId)) {
			os.toast(i18n.ts.added, 'success');
			await usersPaginator.reload();
		}
	} catch {
		// apiWithDialog 和分页组件负责请求错误提示。
	} finally {
		busy.value = false;
	}
}

async function unassign(userId: Misskey.entities.User['id'], ev: PointerEvent) {
	if (busy.value || editing.value || !pageActive.value || !componentActive.value) return;
	const roleId = role.id;
	const generation = pageGeneration;
	os.popupMenu([{
		text: i18n.ts.unassign,
		icon: 'ti ti-x',
		danger: true,
		action: async () => {
			if (busy.value || editing.value || !isCurrent(generation, roleId)) return;
			busy.value = true;
			try {
				await os.apiWithDialog('admin/roles/unassign', { roleId, userId });
				globalEvents.emit('userRolesUpdated', userId);
				rolesCache.delete();
				if (isCurrent(generation, roleId)) {
					os.toast(i18n.ts.removed, 'success');
					await usersPaginator.reload();
				}
			} catch {
				// apiWithDialog 和分页组件负责请求错误提示。
			} finally {
				busy.value = false;
			}
		},
	}], ev.currentTarget ?? ev.target);
}

definePage(() => ({
	title: `${i18n.ts.role}: ${role.name}`,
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

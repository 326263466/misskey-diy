/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { computed, inject, onActivated, onDeactivated, onMounted, onScopeDispose, ref, watch } from 'vue';
import type * as Misskey from 'misskey-js';
import { acct } from '@@/js/user.js';
import { DI } from '@/di.js';
import { rolesCache } from '@/cache.js';
import { globalEvents } from '@/events.js';
import { $i } from '@/i.js';
import { i18n } from '@/i18n.js';
import * as os from '@/os.js';

export type AdminActionUser = Pick<Misskey.entities.UserDetailed, 'id' | 'username' | 'host' | 'staffRole' | 'isSuspended'>;

export function isSystemAccount(user: Pick<AdminActionUser, 'host' | 'username'>) {
	return user.host == null && user.username.includes('.');
}

export function canChangeSuspension(user: AdminActionUser) {
	return ($i?.isAdmin || $i?.isModerator) && !isSystemAccount(user) && (user.isSuspended || user.staffRole == null);
}

export function canDeleteAccount(user: AdminActionUser) {
	return $i?.isAdmin && !isSystemAccount(user) && user.id !== $i.id;
}

export function canEditRoleMembers(role: Pick<Misskey.entities.Role, 'target' | 'canEditMembersByModerator'>) {
	return role.target === 'manual' && ($i?.isAdmin || ($i?.isModerator && role.canEditMembersByModerator));
}

export function useHasEditableRoles() {
	function loadRoles() {
		if ($i?.isAdmin || $i?.isModerator) void rolesCache.fetch().catch(() => {});
	}

	onMounted(loadRoles);
	onActivated(loadRoles);
	return computed(() => rolesCache.value.value?.some(canEditRoleMembers) ?? false);
}

export function useAdminAccountActions() {
	const busy = ref(false);
	const pageActive = inject(DI.pageActive, ref(true));
	let generation = 0;
	watch(pageActive, active => { if (!active) generation++; }, { flush: 'sync' });
	onDeactivated(() => { generation++; });
	onScopeDispose(() => { generation++; });

	async function changeAccount(user: AdminActionUser, action: 'suspend' | 'unsuspend' | 'delete') {
		if (busy.value || !pageActive.value) return;
		if (action === 'delete' ? !canDeleteAccount(user) : !canChangeSuspension(user)) return;
		const current = generation;
		const title = `@${acct(user)}`;
		busy.value = true;
		try {
			if (action === 'delete') {
				const typed = await os.inputText({
					admin: true,
					title: `${i18n.ts.deleteAccount} · ${title}`,
					text: `${i18n.ts.deleteAccountConfirm}\n${i18n.tsx.typeToConfirm({ x: user.username })}`,
					closeOnBackdrop: false,
				});
				if (typed.canceled || generation !== current) return;
				if (typed.result !== user.username) {
					await os.alert({ admin: true, type: 'error', text: i18n.ts._adminUser.confirmationMismatch });
					return;
				}
				await os.apiWithDialog('admin/delete-account', { userId: user.id });
				if (generation === current) os.toast(i18n.ts._accountDelete.started, 'success');
			} else {
				const { canceled } = await os.confirm({
					admin: true,
					type: 'warning', title, text: action === 'suspend' ? i18n.ts.suspendConfirm : i18n.ts.unsuspendConfirm,
					okText: action === 'suspend' ? i18n.ts.suspend : i18n.ts.unsuspend,
				});
				if (canceled || generation !== current) return;
				await os.apiWithDialog(action === 'suspend' ? 'admin/suspend-user' : 'admin/unsuspend-user', { userId: user.id });
			}
			globalEvents.emit('adminAccountUpdated', user.id, action);
		} catch {
			// apiWithDialog 已显示请求错误。
		} finally {
			busy.value = false;
		}
	}

	return { busy, changeAccount };
}

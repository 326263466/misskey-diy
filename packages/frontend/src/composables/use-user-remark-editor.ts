/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { computed, onScopeDispose, ref, watch } from 'vue';
import {
	captureUserRemarkAccount,
	getUserRemarkName,
	hasUserRemarkLoadFailed,
	isUserRemarkAccountCurrent,
	isUserRemarkLoading,
	isValidUserRemarkName,
	loadUserRemark,
	updateUserRemark,
	useUserRemark,
	USER_REMARK_MAX_LENGTH,
} from '@/composables/use-user-remark.js';
import type { UserRemarkAccount } from '@/composables/use-user-remark.js';
import { isAccountSessionErrorHandled } from '@/utility/account-session-error.js';
import { i18n } from '@/i18n.js';
import * as os from '@/os.js';

type EditorContext = { userId: string; account: UserRemarkAccount; revision: number };

export function useUserRemarkEditor(getTarget: () => string | null | undefined, isActive: () => boolean) {
	const name = useUserRemark(() => isActive() ? getTarget() : null);
	const loading = computed(() => {
		const userId = getTarget();
		return isActive() && !!userId && isUserRemarkLoading(userId);
	});
	const failed = computed(() => {
		const userId = getTarget();
		return isActive() && !!userId && hasUserRemarkLoadFailed(userId);
	});
	const saving = ref(false);
	const editing = ref(false);
	let revision = 0;
	let disposed = false;
	watch([getTarget, isActive], () => { revision++; }, { flush: 'sync' });
	onScopeDispose(() => { disposed = true; revision++; });

	function captureContext(): EditorContext | null {
		const userId = getTarget();
		const account = captureUserRemarkAccount();
		return !disposed && isActive() && userId && isUserRemarkAccountCurrent(account) ? { userId, account, revision } : null;
	}

	function isCurrent(context: EditorContext | null): context is EditorContext {
		return context !== null && !disposed && context.revision === revision && isActive() && getTarget() === context.userId && isUserRemarkAccountCurrent(context.account);
	}

	async function retryContext(context: EditorContext | null): Promise<boolean> {
		if (!isCurrent(context) || saving.value) return false;
		try {
			await loadUserRemark(context.userId, { force: true });
			return isCurrent(context) && !hasUserRemarkLoadFailed(context.userId);
		} catch (error) {
			if (isCurrent(context) && !isAccountSessionErrorHandled(error)) os.toast(i18n.ts.somethingHappened, 'error');
			return false;
		}
	}

	async function editContext(context: EditorContext | null): Promise<void> {
		if (!isCurrent(context) || loading.value || saving.value || editing.value) return;
		editing.value = true;
		try {
			if (hasUserRemarkLoadFailed(context.userId) && !await retryContext(context)) return;
			if (!isCurrent(context)) return;
			const previous = getUserRemarkName(context.userId) ?? '';
			const { canceled, result } = await os.inputText({
				title: previous ? i18n.ts._userIdentity.editRemarkName : i18n.ts._userIdentity.addRemarkName,
				default: previous,
				// Keep legacy values editable; validate new complete Unicode characters below.
				maxLength: Math.max(USER_REMARK_MAX_LENGTH * 2, previous.length),
			});
			if (canceled || !isCurrent(context)) return;
			const next = result.trim() || null;
			if (next === (previous || null)) return;
			if (!isValidUserRemarkName(result)) {
				os.toast(i18n.ts._userIdentity.invalidRemarkName, 'error');
				return;
			}
			saving.value = true;
			await updateUserRemark(context.userId, next);
			if (isCurrent(context)) os.toast(i18n.ts.saved, 'success');
		} catch (error) {
			if (isCurrent(context) && !isAccountSessionErrorHandled(error)) os.toast(i18n.ts.somethingHappened, 'error');
		} finally {
			saving.value = false;
			editing.value = false;
		}
	}

	return {
		name, loading, failed, saving, editing,
		edit: () => editContext(captureContext()),
		retry: () => retryContext(captureContext()).then(() => {}),
		captureActions: () => {
			const context = captureContext();
			return { edit: () => editContext(context), retry: () => retryContext(context).then(() => {}) };
		},
	};
}

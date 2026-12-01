/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { i18n } from '@/i18n.js';
import * as os from '@/os.js';
import { captureUserRemarkAccount, isUserRemarkAccountCurrent } from '@/composables/use-user-remark.js';
import type { UserRemarkAccount } from '@/composables/use-user-remark.js';
import { publishPrivateUserNote } from '@/composables/use-private-user-note.js';

export async function editUserMemo(userId: string, current: string | null | undefined, account: UserRemarkAccount | null = captureUserRemarkAccount()): Promise<string | null> {
	if (!isUserRemarkAccountCurrent(account)) return null;
	const previous = current ?? '';
	const { canceled, result } = await os.form(previous ? i18n.ts.editMemo : i18n.ts.addMemo, {
		memo: {
			type: 'string',
			required: false,
			multiline: true,
			label: i18n.ts._userIdentity.privateNote,
			default: previous,
		},
	});
	if (canceled || !isUserRemarkAccountCurrent(account)) return null;

	const memo = (result.memo ?? '').trim();
	if (memo === previous) return null;

	try {
		await os.apiWithDialog('users/update-memo', { userId, memo }, account.token);
	} catch {
		return null;
	}
	if (!isUserRemarkAccountCurrent(account)) return null;
	publishPrivateUserNote(userId, memo, account);
	return memo;
}

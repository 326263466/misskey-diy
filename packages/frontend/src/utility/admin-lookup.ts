/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import * as Misskey from 'misskey-js';
import { i18n } from '@/i18n.js';
import * as os from '@/os.js';
import { misskeyApi } from '@/utility/misskey-api.js';
import { isAccountSessionErrorHandled } from '@/utility/account-session-error.js';

export async function lookupUser() {
	const { canceled, result } = await os.inputText({
		admin: true,
		title: i18n.ts.usernameOrUserId,
		type: 'search',
	});
	if (canceled || result == null) return;

	const show = (user: Misskey.entities.UserDetailed) => {
		os.pageWindow(`/admin/user/${user.id}`);
	};

	const usernamePromise = misskeyApi('users/show', Misskey.acct.parse(result));
	const idPromise = misskeyApi('users/show', { userId: result });
	let _notFound = false;
	const notFound = () => {
		if (_notFound) {
			os.alert({
				admin: true,
				type: 'error',
				text: i18n.ts.noSuchUser,
			});
		} else {
			_notFound = true;
		}
	};
	usernamePromise.then(show).catch(err => {
		if (err.code === 'NO_SUCH_USER') {
			notFound();
		}
	});
	idPromise.then(show).catch(_ => {
		notFound();
	});
}

export async function lookupUserByEmail() {
	const { canceled, result } = await os.inputText({
		admin: true,
		title: i18n.ts.emailAddress,
		type: 'search',
	});
	if (canceled || result == null) return;

	os.apiWithDialog('admin/accounts/find-by-email', { email: result }, undefined, {
		'cb865949-8af5-4062-a88c-ef55e8786d1d': {
			text: i18n.ts.noSuchUser,
		},
	}).then(user => {
		os.pageWindow(`/admin/user/${user.id}`);
	}, () => undefined);
}

export async function lookupFile() {
	const { canceled, result: q } = await os.inputText({
		admin: true,
		title: i18n.ts.fileIdOrUrl,
		type: 'search',
		minLength: 1,
	});
	if (canceled) return;

	misskeyApi('admin/drive/show-file', q.startsWith('http://') || q.startsWith('https://') ? { url: q.trim() } : { fileId: q.trim() }).then(file => {
		os.pageWindow(`/admin/file/${file.id}`);
	}).catch(err => {
		if (err.code === 'NO_SUCH_FILE') {
			os.alert({
				admin: true,
				type: 'error',
				text: i18n.ts.notFound,
			});
		} else if (!isAccountSessionErrorHandled(err)) {
			os.toast(i18n.ts.somethingHappened, 'error');
		}
	});
}

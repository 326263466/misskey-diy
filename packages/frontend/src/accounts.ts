/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { defineAsyncComponent, nextTick, ref, toRaw } from 'vue';
import * as Misskey from 'misskey-js';
import { apiUrl, host } from '@@/js/config.js';
import { userPage } from '@@/js/user.js';
import type { MenuItem } from '@/types/menu.js';
import { showSuspendedDialog } from '@/utility/show-suspended-dialog.js';
import { i18n } from '@/i18n.js';
import { miLocalStorage } from '@/local-storage.js';
import { popup, success, alert, confirm } from '@/os.js';
import { unisonReload, reloadChannel } from '@/utility/unison-reload.js';
import { prefer } from '@/preferences.js';
import { store } from '@/store.js';
import { $i } from '@/i.js';
import { signout } from '@/signout.js';
import { getOnlineStatusMenu } from '@/utility/online-status.js';
import { publishUserProfileUpdate } from '@/composables/use-user-profile.js';
import { deepEqual } from '@/utility/deep-equal.js';
import { getAccountSessionErrorReason } from '@/utility/account-session-error.js';
import { resetUserRemarks } from '@/composables/use-user-remark.js';
import { navigationIcons } from '@/navigation-icons.js';

type AccountWithToken = Misskey.entities.MeDetailed & { token: string };

let accountRevision = 0;
const accountFieldRevisions = new Map<string, number>();

function sameAccountValue(left: unknown, right: unknown): boolean {
	if (Object.is(left, right)) return true;
	if (Array.isArray(left) !== Array.isArray(right)) return false;
	// 保留相同集合的引用，避免每次账号同步触发无效重绘。
	return deepEqual(toRaw(left) as Parameters<typeof deepEqual>[0], toRaw(right) as Parameters<typeof deepEqual>[1]);
}

export async function getAccounts(): Promise<{
	host: string;
	id: Misskey.entities.User['id'];
	username: Misskey.entities.User['username'];
	user?: Misskey.entities.MeDetailed | null;
	token: string | null;
}[]> {
	const tokens = store.s.accountTokens;
	const accountInfos = store.s.accountInfos;
	const accounts = prefer.s.accounts;
	return accounts.map(([host, user]) => ({
		host,
		id: user.id,
		username: user.username,
		user: accountInfos[host + '/' + user.id],
		token: tokens[host + '/' + user.id] ?? null,
	}));
}

async function addAccount(host: string, user: Misskey.entities.MeDetailed, token: AccountWithToken['token']) {
	await Promise.all([
		store.set('accountTokens', { ...store.s.accountTokens, [host + '/' + user.id]: token }),
		store.set('accountInfos', { ...store.s.accountInfos, [host + '/' + user.id]: user }),
	]);
	if (!prefer.s.accounts.some(x => x[0] === host && x[1].id === user.id)) {
		prefer.commit('accounts', [...prefer.s.accounts, [host, { id: user.id, username: user.username }]]);
	}
}

export async function removeAccount(host: string, id: AccountWithToken['id']) {
	const tokens = JSON.parse(JSON.stringify(store.s.accountTokens));
	delete tokens[host + '/' + id];
	const saveTokens = store.set('accountTokens', tokens);
	const accountInfos = JSON.parse(JSON.stringify(store.s.accountInfos));
	delete accountInfos[host + '/' + id];
	const saveInfos = store.set('accountInfos', accountInfos);

	prefer.commit('accounts', prefer.s.accounts.filter(x => x[0] !== host || x[1].id !== id));
	await Promise.all([saveTokens, saveInfos]);
}

class AccountUnavailableError extends Error {
	constructor(readonly reason: NonNullable<ReturnType<typeof getAccountSessionErrorReason>>) {
		super('Account unavailable');
	}
}

const displayedAccountErrors = new WeakSet<object>();
let invalidSessionRecovery: Promise<void> | undefined;
let accountSwitching: Promise<void> | undefined;
const accountSigninDialogs = new Set<string>();

function recoverInvalidSession(account: { id: string; token: string }, showDialog: () => Promise<unknown>): Promise<void> {
	return invalidSessionRecovery ??= (async () => {
		try {
			await showDialog();
		} finally {
			// Another tab may have signed in while this dialog was open.
			const savedAccount = miLocalStorage.getItemAsJson('account');
			if (savedAccount && savedAccount.token !== account.token) {
				unisonReload('/');
			} else {
				// An invalid token cannot flush cloud preferences. Preserve drafts, settings,
				// and other accounts, and never try another potentially invalid saved token.
				resetUserRemarks();
				miLocalStorage.removeItem('account');
				let timeout: number | undefined;
				try {
					await Promise.race([
						removeAccount(host, account.id),
						// Blocked IndexedDB must not prevent returning to the sign-in page.
						new Promise<void>(resolve => { timeout = window.setTimeout(resolve, 1000); }),
					]);
				} catch (err) {
					console.error('Failed to remove the invalid saved account', err);
				} finally {
					window.clearTimeout(timeout);
					unisonReload('/');
				}
			}
		}
	})();
}

function getAccountSessionErrorDialog(error: unknown): (() => Promise<unknown>) | undefined {
	switch (getAccountSessionErrorReason(error)) {
		case 'suspended': return showSuspendedDialog;
		case 'deleted': return () => alert({ type: 'error', title: i18n.ts.accountDeleted, text: i18n.ts.accountDeletedDescription });
		case 'revoked': return () => alert({ type: 'error', title: i18n.ts.tokenRevoked, text: i18n.ts.tokenRevokedDescription });
		default: return undefined;
	}
}

export function handleInvalidSession(error: unknown, token: string): Promise<void> | null {
	if (!$i || token !== $i.token) return null;
	const showDialog = getAccountSessionErrorDialog(error);
	if (!showDialog) return null;
	return recoverInvalidSession({ id: $i.id, token }, showDialog);
}

async function fetchAccount(token: string, id?: string, forceShowDialog?: boolean, beforeErrorDialog?: () => Promise<void>): Promise<Misskey.entities.MeDetailed> {
	const response = await window.fetch(`${apiUrl}/i`, {
		method: 'POST',
		body: JSON.stringify({ i: token }),
		headers: { 'Content-Type': 'application/json' },
	});
	if (response.status >= 500 && response.status < 600) throw response;

	const res = await response.json();
	if (!('error' in res)) return res;

	const error = res.error;
	await beforeErrorDialog?.();
	const reason = getAccountSessionErrorReason(error);
	const showDialog = getAccountSessionErrorDialog(error);

	if (reason && showDialog) {
		if ($i && token === $i.token) {
			await handleInvalidSession(error, token);
		} else if (forceShowDialog || $i && id === $i.id) {
			await showDialog();
		}
		throw new AccountUnavailableError(reason);
	}

	if (typeof error === 'object' && error !== null) displayedAccountErrors.add(error);
	await alert({
		type: 'error',
		title: i18n.ts.failedToFetchAccountInformation,
		text: JSON.stringify(error),
	});
	// Rate limits, permission errors, and other transient failures do not revoke a session.
	throw error;
}

export function replaceCurrentAccountData(accountData: Misskey.entities.MeDetailed) {
	if (!$i || invalidSessionRecovery) return;
	if (accountData.id !== $i.id) return;
	const revision = ++accountRevision;
	for (const key of new Set([...Object.keys($i), ...Object.keys(accountData)])) accountFieldRevisions.set(key, revision);
	publishUserProfileUpdate($i.id, accountData);
	const token = $i.token;
	let changed = false;
	for (const key of Object.keys($i)) {
		if (key !== 'token' && !Object.hasOwn(accountData, key)) {
			delete $i[key as keyof typeof $i];
			changed = true;
		}
	}
	for (const [key, value] of Object.entries(accountData)) {
		if (sameAccountValue($i[key as keyof typeof $i], value)) continue;
		($i[key as keyof typeof accountData] as any) = value;
		changed = true;
	}
	if (!changed) return;
	store.set('accountInfos', { ...store.s.accountInfos, [host + '/' + $i.id]: $i });
	$i.token = token;
	miLocalStorage.setItem('account', JSON.stringify($i));
}

export function updateCurrentAccount(accountData: Partial<Misskey.entities.MeDetailed>, options: { fromStream?: boolean } = {}) {
	if (!$i || invalidSessionRecovery) return;
	if (accountData.id != null && accountData.id !== $i.id) return;
	publishUserProfileUpdate($i.id, accountData);
	const revision = ++accountRevision;
	let changed = false;
	for (const [key, value] of Object.entries(accountData)) {
		if (value === undefined) continue;
		const equal = sameAccountValue($i[key as keyof typeof $i], value);
		// 流式快照中的未变字段不阻止正在进行的账号刷新。
		if (!equal || !options.fromStream) accountFieldRevisions.set(key, revision);
		if (equal) continue;
		($i[key as keyof typeof accountData] as any) = value;
		changed = true;
	}
	if (!changed) return;

	store.set('accountInfos', { ...store.s.accountInfos, [host + '/' + $i.id]: $i });

	miLocalStorage.setItem('account', JSON.stringify($i));
}

export async function refreshCurrentAccount(options: { throwOnError?: boolean } = {}) {
	if (!$i || invalidSessionRecovery) return;
	const revision = accountRevision;
	return fetchAccount($i.token, $i.id).then(account => {
		if (revision === accountRevision) {
			replaceCurrentAccountData(account);
		} else {
			// 请求期间已确认的字段不被旧快照覆盖。
			updateCurrentAccount({
				...Object.fromEntries(Object.entries(account).filter(([key]) => (accountFieldRevisions.get(key) ?? 0) <= revision)),
				id: account.id,
			});
		}
	}).catch(reason => {
		if (!(reason instanceof AccountUnavailableError) && options.throwOnError) {
			throw reason;
		}
	});
}

export async function login(token: AccountWithToken['token'], redirect?: string) {
	const showing = ref(true);
	const { dispose } = popup(defineAsyncComponent(() => import('@/components/MkWaitingDialog.vue')), {
		success: false,
		showing: showing,
	}, {
		closed: () => dispose(),
	});

	async function stopWaiting() {
		if (!showing.value) return;
		showing.value = false;
		dispose();
		// Remove the high-priority modal even if its async component has not mounted.
		await nextTick();
	}

	try {
		const me = await fetchAccount(token, undefined, true, stopWaiting);
		await addAccount(host, me, token);

		resetUserRemarks();
		miLocalStorage.setItem('account', JSON.stringify({
			...me,
			token,
		}));

		if (redirect) {
			// 他のタブは再読み込みするだけ
			reloadChannel.postMessage(null);
			// このページはredirectで指定された先に移動
			window.location.href = redirect;
			return;
		}

		unisonReload();
	} finally {
		await stopWaiting();
	}
}

async function showAccountSwitchError(error: unknown) {
	if (error instanceof AccountUnavailableError) return;
	if (typeof error === 'object' && error !== null && displayedAccountErrors.has(error)) return;
	await alert({
		type: 'error',
		title: i18n.ts.failedToFetchAccountInformation,
		text: error instanceof Response ? `${error.status} ${error.statusText}` : error instanceof Error ? error.message : JSON.stringify(error),
	});
}

function showAccountSigninDialog(host: string, id: string) {
	const key = host + '/' + id;
	if (accountSigninDialogs.has(key)) return;
	accountSigninDialogs.add(key);
	const username = prefer.s.accounts.find(([savedHost, user]) => savedHost === host && user.id === id)?.[1].username;
	const { dispose } = popup(defineAsyncComponent(() => import('@/components/MkSigninDialog.vue')), {
		initialUsername: username,
	}, {
		done: async (res: Misskey.entities.SigninFlowResponse & { finished: true }) => {
			try {
				await login(res.i);
			} catch (error) {
				await showAccountSwitchError(error);
			}
		},
		closed: () => {
			accountSigninDialogs.delete(key);
			dispose();
		},
	});
}

export function switchAccount(host: string, id: string): Promise<void> {
	return accountSwitching ??= (async () => {
		const key = host + '/' + id;
		const token = store.s.accountTokens[key];
		if (!token) {
			showAccountSigninDialog(host, id);
			return;
		}
		try {
			await login(token);
		} catch (error) {
			if (error instanceof AccountUnavailableError && error.reason === 'revoked' && token !== $i?.token) {
				// A different tab may have saved a replacement token while the alert was open.
				if (store.s.accountTokens[key] !== token) return;
				const tokens = { ...store.s.accountTokens };
				delete tokens[key];
				try {
					await store.set('accountTokens', tokens);
				} catch (err) {
					console.error('Failed to remove the revoked saved token', err);
				}
				showAccountSigninDialog(host, id);
			} else {
				await showAccountSwitchError(error);
			}
		}
	})().finally(() => {
		accountSwitching = undefined;
	});
}

export async function getAccountMenu(opts: {
	includeCurrentAccount?: boolean;
	withExtraOperation: boolean;
	active?: Misskey.entities.User['id'];
	onChoose?: (account: Misskey.entities.MeDetailed) => void;
}) {
	if ($i == null) throw new Error('No current account');
	const me = $i;

	const callback = opts.onChoose;

	function createItem(host: string, id: Misskey.entities.User['id'], username: Misskey.entities.User['username'], account: Misskey.entities.MeDetailed | null | undefined, token: string | null): MenuItem {
		if (account) {
			return {
				type: 'user' as const,
				user: account,
				active: opts.active != null ? opts.active === id : false,
				action: async () => {
					if (callback) {
						callback(account);
					} else {
						switchAccount(host, id);
					}
				},
			};
		} else if (token != null) {
			return {
				type: 'button' as const,
				text: username,
				active: opts.active != null ? opts.active === id : false,
				action: async () => {
					if (callback) {
						fetchAccount(token, id).then(account => {
							callback(account);
						});
					} else {
						switchAccount(host, id);
					}
				},
			};
		} else { // プロファイルを復元した場合などはアカウントのトークンや詳細情報はstoreにキャッシュされていない
			return {
				type: 'button' as const,
				text: username,
				active: opts.active != null ? opts.active === id : false,
				action: async () => {
					const { dispose } = popup(defineAsyncComponent(() => import('@/components/MkSigninDialog.vue')), {
						initialUsername: username,
					}, {
						done: async (res: Misskey.entities.SigninFlowResponse & { finished: true }) => {
							store.set('accountTokens', { ...store.s.accountTokens, [host + '/' + res.id]: res.i });

							if (callback) {
								fetchAccount(res.i, id).then(account => {
									callback(account);
								});
							} else {
								switchAccount(host, id);
							}
						},
						closed: () => {
							dispose();
						},
					});
				},
			};
		}
	}

	const menuItems: MenuItem[] = [];

	// TODO: $iのホストも比較したいけど通常null
	const accountItems = (await getAccounts().then(accounts => accounts.filter(x => x.id !== me.id))).map(a => createItem(a.host, a.id, a.username, a.user, a.token));

	if (opts.withExtraOperation) {
		menuItems.push({
			type: 'label',
			text: i18n.ts.profile,
		}, {
			type: 'link',
			icon: 'ti ti-user',
			text: i18n.ts.profilePage,
			to: userPage(me),
		}, getOnlineStatusMenu(), {
			type: 'link',
			icon: 'ti ti-settings',
			text: i18n.ts.userSettings,
			to: '/settings',
		}, {
			type: 'divider',
		}, {
			type: 'label',
			text: i18n.ts.accounts,
		});

		if (opts.includeCurrentAccount) {
			menuItems.push(createItem(host, $i.id, $i.username, $i, $i.token));
		}

		if (accountItems.length > 0) {
			menuItems.push({
				type: 'parent',
				icon: 'ti ti-switch-horizontal',
				text: i18n.ts.switchAccount,
				children: accountItems,
			});
		}

		menuItems.push({
			type: 'parent',
			icon: 'ti ti-plus',
			text: i18n.ts.addAccount,
			children: [{
				text: i18n.ts.existingAccount,
				action: () => {
					getAccountWithSigninDialog().then(res => {
						if (res != null) {
							success();
						}
					});
				},
			}, {
				text: i18n.ts.createAccount,
				action: () => {
					getAccountWithSignupDialog().then(res => {
						if (res != null) {
							switchAccount(host, res.id);
						}
					});
				},
			}],
		}, {
			type: 'link',
			icon: 'ti ti-users',
			text: i18n.ts.manageAccounts,
			to: '/settings/accounts',
		}, {
			type: 'divider',
		});

		if (me.isAdmin || me.isModerator) {
			menuItems.push({
				type: 'label',
				text: i18n.ts.administration,
			}, {
				type: 'link',
				icon: navigationIcons.controlPanel,
				text: i18n.ts.controlPanel,
				to: '/admin',
			}, {
				type: 'divider',
			});
		}

		menuItems.push({
			type: 'button',
			icon: 'ti ti-logout',
			text: i18n.ts.logout,
			action: async () => {
				const { canceled } = await confirm({
					type: 'warning',
					title: i18n.ts.logoutConfirm,
					text: i18n.ts.logoutWillClearClientData,
					okText: i18n.ts.logout,
					cancelText: i18n.ts.cancel,
				});
				if (canceled) return;
				await signout();
			},
			danger: true,
		});
	} else {
		if (opts.includeCurrentAccount) {
			menuItems.push(createItem(host, $i.id, $i.username, $i, $i.token));
		}

		menuItems.push(...accountItems);
	}

	return menuItems;
}

export function getAccountWithSigninDialog(): Promise<{ id: string, token: string } | null> {
	return new Promise((resolve) => {
		const { dispose } = popup(defineAsyncComponent(() => import('@/components/MkSigninDialog.vue')), {}, {
			done: async (res: Misskey.entities.SigninFlowResponse & { finished: true }) => {
				const user = await fetchAccount(res.i, res.id, true);
				await addAccount(host, user, res.i);
				resolve({ id: res.id, token: res.i });
			},
			cancelled: () => {
				resolve(null);
			},
			closed: () => {
				dispose();
			},
		});
	});
}

export function getAccountWithSignupDialog(): Promise<{ id: string, token: string } | null> {
	return new Promise((resolve) => {
		const { dispose } = popup(defineAsyncComponent(() => import('@/components/MkSignupDialog.vue')), {}, {
			done: async (res: Misskey.entities.SignupResponse) => {
				const user = JSON.parse(JSON.stringify(res));
				delete user.token;
				await addAccount(host, user, res.token);
				resolve({ id: res.id, token: res.token });
			},
			cancelled: () => {
				resolve(null);
			},
			closed: () => {
				dispose();
			},
		});
	});
}

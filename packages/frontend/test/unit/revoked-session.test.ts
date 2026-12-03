/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { beforeEach, expect, test, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
	reload: vi.fn(),
	set: vi.fn(),
	commit: vi.fn(),
	account: { id: 'me', token: 'old' },
}));
vi.mock('@@/js/config.js', async importOriginal => ({
	...await importOriginal<typeof import('@@/js/config.js')>(),
	host: 'local', apiUrl: '/api',
}));
vi.mock('@/i.js', () => ({ $i: mocks.account }));
vi.mock('@/store.js', () => ({ store: { set: mocks.set, s: { accountTokens: { 'local/me': 'old', 'local/other': 'keep' }, accountInfos: { 'local/me': {}, 'local/other': {} } } } }));
vi.mock('@/preferences.js', () => ({ prefer: { commit: mocks.commit, s: { accounts: [['local', { id: 'me' }], ['local', { id: 'other' }]] } } }));
vi.mock('@/utility/unison-reload.js', () => ({ unisonReload: mocks.reload }));
vi.mock('@/utility/online-status.js', () => ({ getOnlineStatusMenu: vi.fn() }));
vi.mock('@/composables/use-user-profile.js', () => ({ publishUserProfileUpdate: vi.fn() }));
vi.mock('@/composables/use-user-remark.js', () => ({ resetUserRemarks: vi.fn() }));
vi.mock('@/utility/show-suspended-dialog.js', () => ({ showSuspendedDialog: vi.fn() }));
vi.mock('@/os.js', () => ({ alert: vi.fn(), confirm: vi.fn(), popup: vi.fn(), success: vi.fn() }));
vi.mock('@/signout.js', () => ({ signout: vi.fn() }));

beforeEach(() => {
	vi.resetModules();
	vi.clearAllMocks();
});

test('rotating the current token preserves local drafts and other accounts', async () => {
	const { signOutRevokedSession } = await import('@/accounts.js');
	localStorage.setItem('account', JSON.stringify(mocks.account));
	localStorage.setItem('scratchpad', 'draft');
	await signOutRevokedSession();
	expect(localStorage.getItem('scratchpad')).toBe('draft');
	expect(localStorage.getItem('account')).toBeNull();
	expect(mocks.set).toHaveBeenCalledWith('accountTokens', { 'local/other': 'keep' });
	expect(mocks.set).toHaveBeenCalledWith('accountInfos', { 'local/other': {} });
	expect(mocks.commit).toHaveBeenCalledWith('accounts', [['local', { id: 'other' }]]);
	expect(mocks.reload).toHaveBeenCalledExactlyOnceWith('/');
});

test('does not erase a fresh session saved by another tab', async () => {
	const { signOutRevokedSession } = await import('@/accounts.js');
	const fresh = JSON.stringify({ id: 'me', token: 'fresh' });
	localStorage.setItem('account', fresh);
	await signOutRevokedSession();
	expect(localStorage.getItem('account')).toBe(fresh);
	expect(mocks.set).not.toHaveBeenCalled();
	expect(mocks.reload).toHaveBeenCalledOnce();
});

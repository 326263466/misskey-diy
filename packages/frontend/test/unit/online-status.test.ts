/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { beforeEach, describe, expect, test, vi } from 'vitest';
import { unref } from 'vue';
import type { MenuGrid, MenuParent } from '@/types/menu.js';
import type { SelectableOnlineStatus } from '@/utility/online-status.js';
import { getOnlineStatusMenu, selectOnlineStatus } from '@/utility/online-status.js';
import { getUserStatusDisplay } from '@/utility/user-status.js';
import { i18n } from '@/i18n.js';

const mocks = vi.hoisted(() => ({
	account: {
		onlineStatusOverride: 'online' as SelectableOnlineStatus,
		onlineStatus: 'online',
		customStatus: { icon: 'coffee', text: 'Old custom status' },
		onlineStatusAutoReplies: { away: 'Away reply', busy: 'Busy reply', doNotDisturb: 'Quiet reply' },
	},
	api: vi.fn(),
	updateCurrentAccount: vi.fn(),
	popup: vi.fn(),
	dispose: vi.fn(),
	toast: vi.fn(),
}));

vi.mock('@/i.js', () => ({ $i: mocks.account }));
vi.mock('@/accounts.js', () => ({ updateCurrentAccount: mocks.updateCurrentAccount }));
vi.mock('@/os.js', () => ({ popup: mocks.popup, toast: mocks.toast }));
vi.mock('@/utility/misskey-api.js', () => ({ misskeyApi: mocks.api }));
vi.mock('@/utility/account-session-error.js', () => ({ isAccountSessionErrorHandled: () => false }));

beforeEach(() => {
	vi.clearAllMocks();
	mocks.account.onlineStatusOverride = 'online';
	mocks.popup.mockReturnValue({ dispose: mocks.dispose });
	mocks.api.mockImplementation(async (_endpoint, params) => ({ ...mocks.account, ...params }));
});

describe('standard status selection', () => {
	test('offers only five standard states and ignores a cached custom caption', () => {
		const menu = getOnlineStatusMenu() as MenuParent;
		const grid = (menu.children as MenuGrid[])[0];
		expect(grid.items.map(item => item.status)).toEqual(['online', 'away', 'busy', 'doNotDisturb', 'invisible']);
		expect(unref(menu.caption)).toBe(i18n.ts._onlineStatus.online);
		expect(unref(grid.items[0].active)).toBe(true);
		for (const item of grid.items) {
			expect(unref(item.title)).toBe(i18n.ts._onlineStatus._descriptions[item.status as SelectableOnlineStatus]);
		}
	});

	test.each(['online', 'invisible'] as const)('changes %s directly without an auto reply dialog', async status => {
		await selectOnlineStatus(status);
		expect(mocks.api).toHaveBeenCalledWith('i/update', { onlineStatusOverride: status });
		expect(mocks.popup).not.toHaveBeenCalled();
		expect(mocks.updateCurrentAccount).toHaveBeenCalledWith(expect.objectContaining({ onlineStatusOverride: status }));
	});

	test.each(['away', 'busy', 'doNotDisturb'] as const)('keeps the %s auto reply configuration and saves the chosen state', async status => {
		selectOnlineStatus(status);
		expect(mocks.api).not.toHaveBeenCalled();
		expect(mocks.popup).toHaveBeenCalledOnce();
		const [, props, events] = mocks.popup.mock.calls[0];
		expect(props).toMatchObject({ status, initialReply: mocks.account.onlineStatusAutoReplies[status] });
		await props.save('New reply');
		expect(mocks.api).toHaveBeenCalledWith('i/update', {
			onlineStatusOverride: status,
			onlineStatusAutoReplies: { [status]: 'New reply' },
		});
		events.closed();
		expect(mocks.dispose).toHaveBeenCalledOnce();
	});

	test.each(['away', 'busy', 'doNotDisturb'] as const)('allows reopening auto reply settings for the selected %s menu item', status => {
		mocks.account.onlineStatusOverride = status;
		const grid = ((getOnlineStatusMenu() as MenuParent).children as MenuGrid[])[0];
		const option = grid.items.find(item => item.status === status)!;
		expect(unref(option.active)).toBe(true);
		expect(option.actionOnActive).toBe(true);
		option.action(new PointerEvent('click'));
		expect(mocks.popup.mock.calls[0][1]).toMatchObject({ status });
	});
});

describe('standard status display', () => {
	test.each(['online', 'away', 'busy', 'doNotDisturb', 'invisible'] as const)('shows the selected %s state instead of legacy custom text', status => {
		const user = { onlineStatus: 'online', onlineStatusOverride: status, customStatus: mocks.account.customStatus };
		expect(getUserStatusDisplay(user)).toEqual({ status, text: i18n.ts._onlineStatus._display[status] });
	});

	test.each(['online', 'away', 'busy', 'doNotDisturb', 'offline'] as const)('shows another user’s %s state without a legacy custom icon', status => {
		const user = { onlineStatus: status, customStatus: mocks.account.customStatus };
		expect(getUserStatusDisplay(user)).toEqual({ status, text: i18n.ts._onlineStatus._display[status] });
	});

	test.each([
		{ onlineStatus: 'online', hideOnlineStatus: true },
		{ onlineStatus: null, onlineStatusOverride: 'online' },
		{ onlineStatus: 'unknown' },
	])('keeps hidden and unknown status undisplayed: %j', user => {
		expect(getUserStatusDisplay(user)).toBeNull();
	});
});

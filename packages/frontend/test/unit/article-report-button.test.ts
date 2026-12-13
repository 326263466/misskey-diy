/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { cleanup, fireEvent, render, waitFor } from '@testing-library/vue';
import type { entities } from 'misskey-js';
import MkAbuseReportButton from '@/components/MkAbuseReportButton.vue';
import { i18n } from '@/i18n.js';

const mocks = vi.hoisted(() => ({
	account: null as { id: string } | null,
	popup: vi.fn().mockResolvedValue({ dispose: vi.fn() }),
}));
vi.mock('@/i.js', () => ({ get $i() { return mocks.account; } }));
vi.mock('@/os.js', () => ({ popupAsyncWithDialog: mocks.popup }));
vi.mock('@/instance.js', () => ({ instance: {} }));
vi.mock('@/components/MkButton.vue', () => ({ default: {} }));
vi.mock('@/components/MkSigninDialog.vue', () => ({ default: {} }));
vi.mock('@/components/MkAbuseReportWindow.vue', () => ({ default: {} }));

const target = { type: 'article' as const, article: { id: 'article', title: 'Article', user: { id: 'author' } } as entities.Page };

function renderButton() {
	return render(MkAbuseReportButton, {
		props: { target: null, iconOnly: true },
		global: { directives: { tooltip: () => {} } },
	});
}

beforeEach(() => {
	mocks.account = null;
	mocks.popup.mockClear();
});
afterEach(cleanup);

test('the article sidebar prompts guests to sign in both before and after the article loads', async () => {
	const view = renderButton();
	expect(view.queryByRole('button')).toBeNull();
	await view.rerender({ showToGuests: true });
	const report = view.getByRole('button', { name: i18n.ts.reportAbuse });
	await Promise.all([fireEvent.click(report), fireEvent.click(report)]);
	await waitFor(() => expect(mocks.popup).toHaveBeenCalledOnce());
	expect(mocks.popup.mock.lastCall?.[1]).toMatchObject({ initialMode: 'signin', autoSet: true });
	mocks.popup.mock.lastCall?.[2].closed();

	await view.rerender({ target });
	await fireEvent.click(report);
	await waitFor(() => expect(mocks.popup).toHaveBeenCalledTimes(2));
	mocks.popup.mock.lastCall?.[2].closed();
});

test('the author sees no report button with either a cached or loaded article', async () => {
	mocks.account = { id: 'author' };
	const view = renderButton();
	await view.rerender({ showToGuests: true, authorId: 'author' });
	expect(view.queryByRole('button')).toBeNull();
	await view.rerender({ target });
	expect(view.queryByRole('button')).toBeNull();
});

test('another signed-in reader opens the report for the loaded article', async () => {
	mocks.account = { id: 'reader' };
	const view = renderButton();
	await view.rerender({ showToGuests: true, target });
	await fireEvent.click(view.getByRole('button', { name: i18n.ts.reportAbuse }));
	expect(mocks.popup).toHaveBeenCalledOnce();
	expect(mocks.popup.mock.lastCall?.[1]).toMatchObject({ user: { id: 'author' }, reportTarget: { reportType: 'article', targetId: 'article' } });
});

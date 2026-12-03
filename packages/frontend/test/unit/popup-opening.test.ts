/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { afterEach, expect, test, vi } from 'vitest';
import { defineComponent } from 'vue';
import { popupAsyncWithDialog, popups } from '@/os.js';

vi.mock('@/components/MkWaitingDialog.vue', () => ({ default: {} }));
vi.mock('@/components/MkPageWindow.vue', () => ({ default: {} }));
vi.mock('@/components/MkToast.vue', () => ({ default: {} }));
vi.mock('@/components/MkDialog.vue', () => ({ default: {} }));
vi.mock('@/components/MkPopupMenu.vue', () => ({ default: {} }));
vi.mock('@/components/MkContextMenu.vue', () => ({ default: {} }));
vi.mock('@/router.js', () => ({ mainRouter: {} }));
vi.mock('@/utility/please-login.js', () => ({ pleaseLogin: vi.fn() }));
vi.mock('@/utility/show-moved-dialog.js', () => ({ showMovedDialog: vi.fn() }));

const dialog = defineComponent({});
afterEach(() => { popups.value = []; });

test('opening a lazy dialog adds only its own surface, after the component is ready', async () => {
	const fetch = Promise.withResolvers<typeof dialog>();
	const opened = popupAsyncWithDialog(fetch.promise, {}, {}, undefined, { admin: true });
	expect(popups.value).toHaveLength(0);
	fetch.resolve(dialog);
	await opened;
	expect(popups.value).toMatchObject([{ component: dialog, admin: true }]);
});

test('cancelling a pending open leaves no dialog', async () => {
	const fetch = Promise.withResolvers<typeof dialog>();
	const controller = new AbortController();
	const opened = popupAsyncWithDialog(fetch.promise, {}, {}, controller.signal);
	controller.abort();
	fetch.resolve(dialog);
	await expect(opened).rejects.toHaveProperty('name', 'AbortError');
	expect(popups.value).toHaveLength(0);
});

test('a failed component request opens only the error dialog', async () => {
	await expect(popupAsyncWithDialog<typeof dialog>(Promise.reject(new Error('offline')), {})).rejects.toThrow('offline');
	expect(popups.value).toMatchObject([{ props: { type: 'error', text: 'CODE: ASYNC_COMP_LOAD_FAIL' } }]);
});

/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { beforeEach, describe, expect, test, vi } from 'vitest';
import { nextTick } from 'vue';
import { apiWithDialog, chooseFileFromPc, launchUploader, popups, promiseDialog, selectUser, success, toast } from '@/os.js';
import { i18n } from '@/i18n.js';
import { markAccountSessionErrorHandled } from '@/utility/account-session-error.js';

const mocks = vi.hoisted(() => ({ api: vi.fn() }));
vi.mock('@/utility/misskey-api.js', () => ({ misskeyApi: mocks.api }));
vi.mock('@/preferences.js', () => ({ prefer: { s: {} } }));
vi.mock('@/utility/please-login.js', () => ({ pleaseLogin: vi.fn() }));
vi.mock('@/utility/show-moved-dialog.js', () => ({ showMovedDialog: vi.fn() }));
vi.mock('@/components/MkPostFormDialog.vue', () => ({ default: { name: 'PostFormDialog' } }));
vi.mock('@/components/MkWaitingDialog.vue', () => ({ default: { name: 'WaitingDialog' } }));
vi.mock('@/components/MkPageWindow.vue', () => ({ default: { name: 'PageWindow' } }));
vi.mock('@/components/MkToast.vue', () => ({ default: { name: 'Toast' } }));
vi.mock('@/components/MkDialog.vue', () => ({ default: { name: 'Dialog' } }));
vi.mock('@/components/MkPopupMenu.vue', () => ({ default: { name: 'PopupMenu' } }));
vi.mock('@/components/MkContextMenu.vue', () => ({ default: { name: 'ContextMenu' } }));
vi.mock('@/components/MkUploaderDialog.vue', () => ({ default: { name: 'UploaderDialog' } }));
vi.mock('@/router.js', () => ({ mainRouter: { pushByPath: vi.fn() } }));

describe('API dialog feedback', () => {
	beforeEach(() => {
		vi.clearAllMocks();
		popups.value = [];
	});

	test('native file cancellation settles and a new chooser can return a file', async () => {
		const inputs: HTMLInputElement[] = [];
		const click = vi.spyOn(HTMLInputElement.prototype, 'click').mockImplementation(function (this: HTMLInputElement) {
			inputs.push(this);
		});
		const browser = window as typeof window & { __misskey_input_ref__: HTMLInputElement | null };
		try {
			const canceled = chooseFileFromPc({ multiple: false, accept: 'image/*' });
			expect(inputs[0].accept).toBe('image/*');
			inputs[0].dispatchEvent(new Event('cancel'));
			await expect(canceled).resolves.toEqual([]);
			expect(browser.__misskey_input_ref__).toBeNull();

			const selected = chooseFileFromPc({ multiple: false });
			const local = new File(['avatar'], 'avatar.png', { type: 'image/png' });
			expect(inputs[1]).not.toBe(inputs[0]);
			Object.defineProperty(inputs[1], 'files', { configurable: true, value: [local] });
			inputs[1].dispatchEvent(new Event('change'));
			await expect(selected).resolves.toEqual([local]);
			expect(browser.__misskey_input_ref__).toBeNull();
		} finally {
			click.mockRestore();
		}
	});

	test.each(['canceled', 'closed'] as const)('uploader %s releases the caller and permits a later successful upload', async cancelEvent => {
		const local = new File(['avatar'], 'avatar.png', { type: 'image/png' });
		const canceled = launchUploader([local], { multiple: false });
		await vi.waitFor(() => expect(popups.value.some(item => item.component.name === 'UploaderDialog')).toBe(true));
		const first = popups.value.find(item => item.component.name === 'UploaderDialog')!;
		first.events[cancelEvent]();
		await expect(canceled).resolves.toEqual([]);
		first.events.closed();
		await nextTick();
		expect(popups.value).toEqual([]);

		const completed = launchUploader([local], { multiple: false });
		await vi.waitFor(() => expect(popups.value.some(item => item.component.name === 'UploaderDialog')).toBe(true));
		const second = popups.value.find(item => item.component.name === 'UploaderDialog')!;
		const uploaded = [{ id: 'avatar', type: 'image/png', url: 'https://example.com/avatar.png' }];
		second.events.done(uploaded);
		second.events.closed();
		await expect(completed).resolves.toBe(uploaded);
		await nextTick();
		expect(popups.value).toEqual([]);
	});

	test('keeps the original single-user result and resolves cancelable selection without a user', async () => {
		const user = { id: 'selected' } as never;
		const single = selectUser({ localOnly: true });
		expect(popups.value[0].props).toEqual({ localOnly: true });
		popups.value[0].events.ok(user);
		await expect(single).resolves.toBe(user);
		popups.value[0].events.closed();
		await nextTick();
		const controller = new AbortController();
		const canceled = selectUser({ title: '邀请用户', localOnly: true, excludeUserIds: ['existing'], signal: controller.signal });
		expect(popups.value[0].props).toEqual({ title: '邀请用户', localOnly: true, excludeUserIds: ['existing'] });
		popups.value[0].events.cancel();
		popups.value[0].events.ok(user);
		await expect(canceled).resolves.toBeNull();
		popups.value[0].events.closed();
		await nextTick();
		expect(popups.value).toEqual([]);
	});

	test.each(['notes/show', 'notes/likes/create', 'notes/likes/delete'] as const)('does not open a blank dialog before or after %s', async endpoint => {
		let finish!: (value: unknown) => void;
		const request = new Promise(resolve => { finish = resolve; });
		mocks.api.mockReturnValue(request);
		const result = apiWithDialog(endpoint, { noteId: 'note' });
		expect(result).toBe(request);
		expect(popups.value).toEqual([]);
		finish({ id: 'note' });
		await result;
		await nextTick();
		expect(popups.value).toEqual([]);
	});

	test('aborting a user selection removes the popup and resolves cancellation', async () => {
		const controller = new AbortController();
		const selected = selectUser({ title: '邀请用户', signal: controller.signal });
		const events = popups.value[0].events;
		controller.abort();
		events.ok({ id: 'too-late' } as never);
		await expect(selected).resolves.toBeNull();
		await nextTick();
		expect(popups.value).toEqual([]);
		await expect(selectUser({ signal: controller.signal })).resolves.toBeNull();
		expect(popups.value).toEqual([]);
	});

	test('closing a selection releases the pending caller without requiring a signal', async () => {
		const selected = selectUser();
		popups.value[0].events.closed();
		await expect(selected).resolves.toBeNull();
		await nextTick();
		expect(popups.value).toEqual([]);
	});

	test('preserves error messages and rejects the request without a waiting popup', async () => {
		const error = { code: 'RATE_LIMIT_EXCEEDED', id: 'limited', message: 'Too many requests' };
		mocks.api.mockRejectedValue(error);
		await expect(apiWithDialog('notes/show', { noteId: 'note' })).rejects.toBe(error);
		await nextTick();
		expect(popups.value).toHaveLength(1);
		expect(popups.value[0].props).toMatchObject({ status: 'error', message: `${i18n.ts.cannotPerformTemporary}\n${i18n.ts.cannotPerformTemporaryDescription}` });
	});

	test('shows network failures even when they have no API error code', async () => {
		const error = new TypeError('Failed to fetch');
		mocks.api.mockRejectedValue(error);
		await expect(apiWithDialog('notes/show', { noteId: 'note' })).rejects.toBe(error);
		await nextTick();
		expect(popups.value).toHaveLength(1);
		expect(popups.value[0].props).toMatchObject({ status: 'error', message: 'Failed to fetch' });
	});

	test('does not duplicate an authentication error already handled by session recovery', async () => {
		const error = { code: 'AUTHENTICATION_FAILED', id: 'revoked', message: 'Invalid token' };
		markAccountSessionErrorHandled(error);
		mocks.api.mockRejectedValue(error);
		await expect(apiWithDialog('notes/show', { noteId: 'note' })).rejects.toBe(error);
		await nextTick();
		expect(popups.value).toEqual([]);
	});

	test('still displays authentication errors for other tokens not handled by session recovery', async () => {
		const error = { code: 'AUTHENTICATION_FAILED', id: 'revoked', message: 'Invalid token' };
		mocks.api.mockRejectedValue(error);
		await expect(apiWithDialog('notes/show', { noteId: 'note' }, 'other-token')).rejects.toBe(error);
		await nextTick();
		expect(popups.value).toHaveLength(1);
		expect(popups.value[0].props).toMatchObject({ status: 'error', message: 'Invalid token\nrevoked' });
	});

	test('closes an explicit progress dialog without duplicating the session alert', async () => {
		const error = { code: 'AUTHENTICATION_FAILED', id: 'revoked', message: 'Invalid token' };
		markAccountSessionErrorHandled(error);
		const request = Promise.reject(error);
		promiseDialog(request, null, null, 'Saving');
		await expect(request).rejects.toBe(error);
		await nextTick();
		expect(popups.value).toHaveLength(1);
		expect(popups.value[0].props.showing).toBe(false);
	});

	test('retains custom error explanations', async () => {
		const error = { code: 'ACCESS_DENIED', id: 'denied', message: 'No access' };
		mocks.api.mockRejectedValue(error);
		await expect(apiWithDialog('notes/show', { noteId: 'note' }, undefined, { denied: { title: 'Permission', text: 'This post is unavailable.' } })).rejects.toBe(error);
		await nextTick();
		expect(popups.value[0].props).toMatchObject({ status: 'error', message: 'Permission\nThis post is unavailable.' });
	});

	test('displays an explicit progress message and closes it on completion', async () => {
		let finish!: (value: number) => void;
		const request = new Promise<number>(resolve => { finish = resolve; });
		const complete = vi.fn();
		promiseDialog(request, complete, null, 'Fetching the requested post');
		expect(popups.value).toHaveLength(1);
		expect(popups.value[0].props).toMatchObject({ text: 'Fetching the requested post', success: false, showing: true });
		finish(7);
		await request;
		await nextTick();
		expect(complete).toHaveBeenCalledExactlyOnceWith(7);
		expect(popups.value[0].props).toMatchObject({ showing: false, success: false });
		popups.value[0].events.closed();
		await nextTick();
		expect(popups.value).toEqual([]);
	});

	test('does not render whitespace-only progress messages', async () => {
		const request = Promise.resolve(7);
		promiseDialog(request, null, null, '  ');
		await request;
		expect(popups.value).toEqual([]);
	});

	test('replaces repeated toasts immediately without closing the latest toast from an old callback', async () => {
		toast('First message');
		const previous = popups.value[0];
		toast('Latest message', 'warning');
		const replacement = popups.value[0];
		toast('Latest message', 'warning');
		const latest = popups.value[0];
		expect(popups.value).toHaveLength(1);
		expect(latest.id).not.toBe(replacement.id);
		expect(latest.props).toMatchObject({ message: 'Latest message', status: 'warning' });
		previous.events.closed();
		replacement.events.closed();
		await nextTick();
		expect(popups.value.map(item => item.id)).toEqual([latest.id]);
		latest.events.closed();
		await nextTick();
		expect(popups.value).toEqual([]);
	});

	test('finishes replaced success feedback while preserving other dialogs and the latest success', async () => {
		const selected = selectUser();
		const selection = popups.value[0];
		const firstFinished = vi.fn();
		const latestFinished = vi.fn();
		const first = success('First saved').then(firstFinished);
		const previous = popups.value[1];
		const latest = success('Latest saved').then(latestFinished);
		const current = popups.value[1];
		await first;
		expect(firstFinished).toHaveBeenCalledOnce();
		expect(latestFinished).not.toHaveBeenCalled();
		expect(popups.value).toHaveLength(2);
		expect(current.props).toMatchObject({ message: 'Latest saved', status: 'success' });
		previous.events.closed();
		await nextTick();
		expect(popups.value.map(item => item.id)).toEqual([selection.id, current.id]);
		current.events.closed();
		current.events.closed();
		await latest;
		expect(latestFinished).toHaveBeenCalledOnce();
		expect(popups.value).toHaveLength(1);
		const user = { id: 'selected' } as never;
		popups.value[0].events.ok(user);
		popups.value[0].events.closed();
		await expect(selected).resolves.toBe(user);
		await nextTick();
		expect(popups.value).toEqual([]);
	});
});

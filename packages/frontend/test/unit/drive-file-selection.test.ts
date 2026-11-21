/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { beforeEach, describe, expect, test, vi } from 'vitest';
import type * as Misskey from 'misskey-js';
import { chooseDriveFile, chooseFileFromPcAndUpload, selectFile } from '@/utility/drive.js';
import { navigationIcons } from '@/navigation-icons.js';

const mocks = vi.hoisted(() => ({ popup: vi.fn(), menu: vi.fn(), chooseLocal: vi.fn(), upload: vi.fn(), inputText: vi.fn() }));
vi.mock('@/os.js', () => ({ popupAsyncWithDialog: mocks.popup, popupMenu: mocks.menu, chooseFileFromPc: mocks.chooseLocal, launchUploader: mocks.upload, inputText: mocks.inputText }));
vi.mock('@/components/MkDriveFileSelectDialog.vue', () => ({ default: { name: 'DriveFileSelectDialog' } }));

type PickerEvents = {
	done: (files?: Misskey.entities.DriveFile[]) => void;
	closed: () => void;
};

const pickers: { events: PickerEvents; dispose: () => void }[] = [];
const file = { id: 'avatar', type: 'image/png', url: 'https://example.com/avatar.png' } as Misskey.entities.DriveFile;

beforeEach(() => {
	pickers.length = 0;
	mocks.menu.mockReset();
	mocks.chooseLocal.mockReset();
	mocks.upload.mockReset();
	mocks.inputText.mockReset();
	mocks.popup.mockReset().mockImplementation((_component: unknown, _props: unknown, events: PickerEvents) => {
		const dispose = vi.fn();
		pickers.push({ events, dispose });
		return Promise.resolve({ dispose });
	});
});

describe('drive file selection cancellation', () => {
	test('closing the avatar source menu finishes selection and permits another attempt', async () => {
		const first = selectFile({ anchorElement: null, multiple: false, includeUrl: false });
		const [items, , options] = mocks.menu.mock.lastCall!;
		expect(items.filter((item: { action?: unknown } | null) => item?.action).map((item: { icon: string }) => item.icon)).toEqual(['ti ti-upload', navigationIcons.drive]);
		options.onClosed();
		await expect(first).resolves.toBeUndefined();
		expect(mocks.popup).not.toHaveBeenCalled();

		const second = selectFile({ anchorElement: null, multiple: false, includeUrl: false });
		mocks.menu.mock.lastCall![0].find((item: { icon?: string } | null) => item?.icon === navigationIcons.drive).action();
		pickers[0].events.done([file]);
		pickers[0].events.closed();
		await expect(second).resolves.toBe(file);
	});

	test('closing the source menu after choosing drive does not cancel the pending picker', async () => {
		const finished = vi.fn();
		const selected = selectFile({ anchorElement: null, multiple: false }).then(value => { finished(value); return value; });
		const [items, , options] = mocks.menu.mock.lastCall!;
		items.find((item: { icon?: string } | null) => item?.icon === navigationIcons.drive).action();
		options.onClosed();
		await Promise.resolve();
		await Promise.resolve();
		expect(finished).not.toHaveBeenCalled();
		pickers[0].events.done([file]);
		pickers[0].events.closed();
		await expect(selected).resolves.toBe(file);
		expect(finished).toHaveBeenCalledExactlyOnceWith(file);
	});

	test('canceling local selection skips upload and leaves the next upload usable', async () => {
		mocks.menu.mockImplementation(items => items.find((item: { icon?: string } | null) => item?.icon === 'ti ti-upload').action());
		mocks.chooseLocal.mockResolvedValueOnce([]);
		await expect(selectFile({ anchorElement: null, multiple: false, includeUrl: false })).resolves.toBeUndefined();
		expect(mocks.upload).not.toHaveBeenCalled();

		const local = new File(['avatar'], 'avatar.png', { type: 'image/png' });
		mocks.chooseLocal.mockResolvedValueOnce([local]);
		mocks.upload.mockResolvedValueOnce([file]);
		await expect(selectFile({ anchorElement: null, multiple: false, includeUrl: false })).resolves.toBe(file);
		expect(mocks.upload).toHaveBeenCalledExactlyOnceWith([local], expect.objectContaining({ multiple: false }));
	});

	test.each(['chooser', 'uploader'])('propagates a %s failure instead of leaving file selection pending', async stage => {
		const error = new Error(`${stage} failed`);
		if (stage === 'chooser') {
			mocks.chooseLocal.mockRejectedValueOnce(error);
		} else {
			mocks.chooseLocal.mockResolvedValueOnce([new File(['avatar'], 'avatar.png', { type: 'image/png' })]);
			mocks.upload.mockRejectedValueOnce(error);
		}
		await expect(chooseFileFromPcAndUpload({ multiple: false })).rejects.toBe(error);
	});

	test('canceling a URL prompt also finishes the optional source selection', async () => {
		mocks.menu.mockImplementation(items => items.find((item: { icon?: string } | null) => item?.icon === 'ti ti-link').action());
		mocks.inputText.mockResolvedValueOnce({ canceled: true, result: null });
		await expect(selectFile({ anchorElement: null, multiple: false })).resolves.toBeUndefined();
	});

	test('single-file selection returns undefined on cancellation and preserves a later selected file', async () => {
		mocks.menu.mockImplementation(items => items.find((item: { icon?: string } | null) => item?.icon === navigationIcons.drive).action());
		const canceled = selectFile({ anchorElement: null, multiple: false });
		pickers[0].events.done();
		pickers[0].events.closed();
		await expect(canceled).resolves.toBeUndefined();

		const selected = selectFile({ anchorElement: null, multiple: false });
		pickers[1].events.done([file]);
		pickers[1].events.closed();
		await expect(selected).resolves.toBe(file);
	});

	test.each(['done', 'closed'] as const)('releases %s cancellation and allows another selection', async cancelEvent => {
		const first = chooseDriveFile({ multiple: false });
		const canceled = pickers[0];
		if (cancelEvent === 'done') canceled.events.done();
		else canceled.events.closed();
		await expect(first).resolves.toEqual([]);
		if (cancelEvent === 'done') canceled.events.closed();
		await Promise.resolve();
		expect(canceled.dispose).toHaveBeenCalledOnce();

		const second = chooseDriveFile({ multiple: false });
		const selected = pickers[1];
		const files = [file];
		selected.events.done(files);
		selected.events.closed();
		await expect(second).resolves.toBe(files);
		expect(selected.dispose).toHaveBeenCalledOnce();
		expect(mocks.popup).toHaveBeenCalledTimes(2);
	});

	test('preserves a normal selection when the dialog subsequently closes', async () => {
		const result = chooseDriveFile({ multiple: true, excludeSensitive: true });
		const picker = pickers[0];
		const files = [file];
		picker.events.done(files);
		picker.events.closed();
		await expect(result).resolves.toBe(files);
		expect(picker.dispose).toHaveBeenCalledOnce();
		expect(mocks.popup.mock.lastCall![1]).toEqual({ multiple: true, excludeSensitive: true });
	});

	test('rejects a popup loading failure and leaves the next selection usable', async () => {
		const error = new Error('Selector failed to load');
		mocks.popup.mockRejectedValueOnce(error);
		await expect(chooseDriveFile()).rejects.toBe(error);

		const result = chooseDriveFile();
		const picker = pickers[0];
		const files = [file];
		picker.events.done(files);
		picker.events.closed();
		await expect(result).resolves.toBe(files);
		expect(picker.dispose).toHaveBeenCalledOnce();
	});

	test('settles cancellation without options', async () => {
		const result = chooseDriveFile();
		const picker = pickers[0];
		picker.events.done();
		picker.events.closed();
		await expect(result).resolves.toEqual([]);
		expect(picker.dispose).toHaveBeenCalledOnce();
	});
});

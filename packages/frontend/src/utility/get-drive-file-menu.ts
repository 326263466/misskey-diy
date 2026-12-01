/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import * as Misskey from 'misskey-js';
import type { MenuItem } from '@/types/menu.js';
import { i18n } from '@/i18n.js';
import { copyToClipboard } from '@/utility/copy-to-clipboard.js';
import * as os from '@/os.js';
import { prefer } from '@/preferences.js';
import { globalEvents } from '@/events.js';
import { moveDriveFilesWithDialog } from '@/utility/drive-management.js';

function rename(file: Misskey.entities.DriveFile) {
	os.inputText({
		title: i18n.ts.renameFile,
		placeholder: i18n.ts.inputNewFileName,
		default: file.name,
		minLength: 1,
	}).then(({ canceled, result: name }) => {
		if (canceled || name === file.name || name.trim().length === 0) return;
		// 失败提示由 apiWithDialog 处理
		os.apiWithDialog('drive/files/update', {
			fileId: file.id,
			name: name,
		}).then(updated => {
			globalEvents.emit('driveFilesUpdated', [updated]);
			os.toast(i18n.ts.saved, 'success');
		}, () => {});
	});
}

async function describe(file: Misskey.entities.DriveFile) {
	const { dispose } = await os.popupAsyncWithDialog(import('@/components/MkFileCaptionEditWindow.vue').then(x => x.default), {
		default: file.comment ?? '',
		file: file,
	}, {
		done: caption => {
			// 失败提示由 apiWithDialog 处理
			os.apiWithDialog('drive/files/update', {
				fileId: file.id,
				comment: caption.length === 0 ? null : caption,
			}).then(updated => {
				globalEvents.emit('driveFilesUpdated', [updated]);
				os.toast(i18n.ts.saved, 'success');
			}, () => {});
		},
		closed: () => dispose(),
	});
}

function toggleSensitive(file: Misskey.entities.DriveFile) {
	// 失败提示由 apiWithDialog 处理
	os.apiWithDialog('drive/files/update', {
		fileId: file.id,
		isSensitive: !file.isSensitive,
	}).then(updated => {
		globalEvents.emit('driveFilesUpdated', [updated]);
		os.toast(updated.isSensitive ? i18n.ts.markedAsSensitive : i18n.ts.unmarkedAsSensitive, 'success');
	}, () => {});
}

function copyUrl(file: Misskey.entities.DriveFile) {
	copyToClipboard(file.url);
}

export async function deleteFile(file: Misskey.entities.DriveFile) {
	const { canceled } = await os.confirm({
		type: 'warning',
		title: i18n.tsx.driveFileDeleteConfirm({ name: file.name }),
		text: i18n.ts._dialog.deleteFileDescription,
		okText: i18n.ts.delete,
		cancelText: i18n.ts.cancel,
	});
	if (canceled) return false;

	try {
		await os.apiWithDialog('drive/files/delete', {
			fileId: file.id,
		});
		os.toast(i18n.ts.deleteSucceeded, 'success');

		globalEvents.emit('driveFilesDeleted', [file]);
		return true;
	} catch {
		// apiWithDialog 已显示失败原因，保留文件供重试。
		return false;
	}
}

/** 自分のドライブファイルを操作する際のメニュー */
export function getDriveFileMenu(file: Misskey.entities.DriveFile, onMove?: () => void): MenuItem[] {
	const menuItems: MenuItem[] = [];

	menuItems.push({
		type: 'link',
		to: `/my/drive/file/${file.id}`,
		text: i18n.ts._fileViewer.title,
		icon: 'ti ti-info-circle',
	}, { type: 'divider' }, {
		text: i18n.ts.rename,
		icon: 'ti ti-forms',
		action: () => rename(file),
	}, {
		text: i18n.ts.move,
		icon: 'ti ti-folder-symlink',
		action: onMove ?? (() => moveDriveFilesWithDialog([file])),
	}, {
		text: file.isSensitive ? i18n.ts.unmarkAsSensitive : i18n.ts.markAsSensitive,
		icon: file.isSensitive ? 'ti ti-eye' : 'ti ti-eye-exclamation',
		action: () => toggleSensitive(file),
	}, {
		text: i18n.ts.describeFile,
		icon: 'ti ti-text-caption',
		action: () => describe(file),
	});

	menuItems.push({ type: 'divider' }, {
		text: i18n.ts.createNoteFromTheFile,
		icon: 'ti ti-pencil',
		action: () => os.post({
			initialFiles: [file],
			instant: true,
		}),
	}, {
		text: i18n.ts.copyUrl,
		icon: 'ti ti-link',
		action: () => copyUrl(file),
	}, {
		type: 'a',
		href: file.url,
		target: '_blank',
		text: i18n.ts.download,
		icon: 'ti ti-download',
		download: file.name,
	}, { type: 'divider' }, {
		text: i18n.ts.delete,
		icon: 'ti ti-trash',
		danger: true,
		action: () => deleteFile(file),
	});

	if (prefer.s.devMode) {
		menuItems.push({ type: 'divider' }, {
			icon: 'ti ti-hash',
			text: i18n.ts.copyFileId,
			action: () => {
				copyToClipboard(file.id);
			},
		});
	}

	return menuItems;
}

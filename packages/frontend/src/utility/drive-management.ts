/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import type * as Misskey from 'misskey-js';
import * as os from '@/os.js';
import { i18n } from '@/i18n.js';
import { globalEvents } from '@/events.js';
import { selectDriveFolder } from '@/utility/drive.js';

export async function moveDriveFiles(files: Misskey.entities.DriveFile[], folder: Misskey.entities.DriveFolder | null): Promise<Misskey.entities.DriveFile[]> {
	const folderId = folder?.id ?? null;
	const filesToMove = [...new Map(files.map(file => [file.id, { ...file }])).values()]
		.filter(file => (file.folderId ?? null) !== folderId);
	const moved: Misskey.entities.DriveFile[] = [];
	for (let offset = 0; offset < filesToMove.length; offset += 100) {
		const batch = filesToMove.slice(offset, offset + 100);
		try {
			await os.apiWithDialog('drive/files/move-bulk', {
				fileIds: batch.map(file => file.id),
				folderId,
			});
		} catch {
			if (moved.length > 0) {
				os.toast(i18n.tsx._drive.partialMove({ moved: moved.length, failed: filesToMove.length - moved.length }), 'warning');
			}
			return moved;
		}
		const updated = batch.map(file => ({
			...file,
			folderId,
			folder,
		}));
		moved.push(...updated);
		globalEvents.emit('driveFilesUpdated', updated);
	}
	if (moved.length > 0) os.toast(i18n.ts.moved, 'success');
	return moved;
}

export async function moveDriveFilesWithDialog(files: Misskey.entities.DriveFile[], canMove: () => boolean = () => true): Promise<Misskey.entities.DriveFile[]> {
	const snapshot = [...new Map(files.map(file => [file.id, { ...file }])).values()];
	if (snapshot.length === 0 || !canMove()) return [];

	let selection: Awaited<ReturnType<typeof selectDriveFolder>>;
	try {
		selection = await selectDriveFolder(snapshot[0].folderId ?? null, {
			title: i18n.tsx._drive.moveFilesTitle({ count: snapshot.length }),
			okText: i18n.ts._drive.moveHere,
			canSelectFolder: folder => snapshot.some(file => (file.folderId ?? null) !== (folder?.id ?? null)),
		});
	} catch {
		// 选择器加载失败时由公共弹窗提示，保留文件供重试。
		return [];
	}
	if (selection.canceled || !canMove()) return [];
	return moveDriveFiles(snapshot, selection.folders[0] ?? null);
}

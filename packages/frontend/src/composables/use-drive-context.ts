/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { inject } from 'vue';
import type { ComputedRef, InjectionKey } from 'vue';
import type * as Misskey from 'misskey-js';
import type { DateGroupedTimelineItem } from '@/utility/timeline-date-separate.js';
import type { PagedPaginator } from '@/utility/paged-paginator.js';

export type DriveContext = {
	folder: Misskey.entities.DriveFolder | null;
	files: Misskey.entities.DriveFile[];
	folders: Misskey.entities.DriveFolder[];
	filesPaginator: PagedPaginator<'drive/files'>;
	foldersPaginator: PagedPaginator<'drive/folders'>;
	foldersOnly: boolean;
	fetching: boolean;
	shouldBeGroupedByDate: boolean;
	filesTimeline: DateGroupedTimelineItem<Misskey.entities.DriveFile>[];
	selectedFileIds: ReadonlySet<string>;
	selectedFolderIds: ReadonlySet<string>;
	isFolderSelectionMode: boolean;
	canSelectMultiple: boolean;
	isFileSelectionMode: boolean;
	excludeSensitive: boolean;
	isBusy: boolean;
	collapsedMonths: ReadonlySet<string>;
	monthKey: (date: Date) => string;
	toggleMonth: (date: Date) => void;
	getSelectionState: (files: Misskey.entities.DriveFile[]) => 'true' | 'false' | 'mixed';
	toggleFileGroup: (files: Misskey.entities.DriveFile[]) => void;
	onFileClick: (event: MouseEvent | KeyboardEvent, file: Misskey.entities.DriveFile) => void;
	onFileContextmenu: (event: PointerEvent, file: Misskey.entities.DriveFile) => void;
	onMoveFiles: (files: Misskey.entities.DriveFile[], folder: Misskey.entities.DriveFolder | null) => Promise<void>;
	onFileDragstart: (file: Misskey.entities.DriveFile, event: DragEvent) => void;
	onFileDragend: () => void;
	onFolderClick: (folder: Misskey.entities.DriveFolder) => void;
	onFolderChoose: (folder: Misskey.entities.DriveFolder) => void;
	onFolderUnchoose: (folder: Misskey.entities.DriveFolder) => void;
	onFolderUpload: (files: File[], folder: Misskey.entities.DriveFolder) => void;
	onFolderDragstart: () => void;
};

export const driveContextKey: InjectionKey<ComputedRef<DriveContext>> = Symbol('drive-context');

export function useDriveContext(): ComputedRef<DriveContext> {
	const context = inject(driveContextKey);
	if (context == null) throw new Error('未提供网盘上下文');
	return context;
}

/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import * as Misskey from 'misskey-js';
import { apiUrl } from '@@/js/config.js';
import type { UploaderFeatures } from '@/composables/use-uploader.js';
import * as os from '@/os.js';
import { useStream } from '@/stream.js';
import { i18n } from '@/i18n.js';
import { navigationIcons } from '@/navigation-icons.js';
import { prefer } from '@/preferences.js';
import { $i } from '@/i.js';
import { instance } from '@/instance.js';
import { globalEvents } from '@/events.js';
import { genId } from '@/utility/id.js';

type UploadReturnType = {
	filePromise: Promise<Misskey.entities.DriveFile>;
	abort: () => void;
};

export class UploadAbortedError extends Error {
	constructor() {
		super('Upload aborted');
	}
}

export function uploadFile(file: File | Blob, options: {
	name?: string;
	folderId?: string | null;
	isSensitive?: boolean;
	caption?: string | null;
	onProgress?: (ctx: { total: number; loaded: number; }) => void;
} = {}): UploadReturnType {
	const xhr = new XMLHttpRequest();
	const abortController = new AbortController();
	const { signal } = abortController;

	const filePromise = new Promise<Misskey.entities.DriveFile>((resolve, reject) => {
		if ($i == null) return reject();

		// こっち側で検出するMIME typeとサーバーで検出するMIME typeは異なる場合があるため、こっち側ではやらないことにする
		// https://github.com/misskey-dev/misskey/issues/16091
		//const allowedMimeTypes = $i.policies.uploadableFileTypes;
		//const isAllowedMimeType = allowedMimeTypes.some(mimeType => {
		//	if (mimeType === '*' || mimeType === '*/*') return true;
		//	if (mimeType.endsWith('/*')) return file.type.startsWith(mimeType.slice(0, -1));
		//	return file.type === mimeType;
		//});
		//if (!isAllowedMimeType) {
		//	os.alert({
		//		type: 'error',
		//		title: i18n.ts.failedToUpload,
		//		text: i18n.ts.cannotUploadBecauseUnallowedFileType,
		//	});
		//	return reject();
		//}

		if ((file.size > instance.maxFileSize) || (file.size > ($i.policies.maxFileSizeMb * 1024 * 1024))) {
			os.alert({
				type: 'error',
				title: i18n.ts.failedToUpload,
				text: i18n.ts.cannotUploadBecauseExceedsFileSizeLimit,
			});
			return reject();
		}

		signal.addEventListener('abort', () => {
			reject(new UploadAbortedError());
		}, { once: true });

		xhr.open('POST', apiUrl + '/drive/files/create', true);
		xhr.onerror = () => reject(new Error('Upload failed because of a network error'));
		xhr.ontimeout = () => reject(new Error('Upload timed out'));
		xhr.onload = ((ev: ProgressEvent<XMLHttpRequest>) => {
			if (xhr.status !== 200 || ev.target == null || ev.target.response == null) {
				if (xhr.status === 413) {
					os.alert({
						type: 'error',
						title: i18n.ts.failedToUpload,
						text: i18n.ts.cannotUploadBecauseExceedsFileSizeLimit,
					});
				} else if (ev.target?.response) {
					const res = JSON.parse(ev.target.response);
					if (res.error?.id === 'bec5bd69-fba3-43c9-b4fb-2894b66ad5d2') {
						os.alert({
							type: 'error',
							title: i18n.ts.failedToUpload,
							text: i18n.ts.cannotUploadBecauseInappropriate,
						});
					} else if (res.error?.id === 'd08dbc37-a6a9-463a-8c47-96c32ab5f064') {
						os.alert({
							type: 'error',
							title: i18n.ts.failedToUpload,
							text: i18n.ts.cannotUploadBecauseNoFreeSpace,
						});
					} else if (res.error?.id === '4becd248-7f2c-48c4-a9f0-75edc4f9a1ea') {
						os.alert({
							type: 'error',
							title: i18n.ts.failedToUpload,
							text: i18n.ts.cannotUploadBecauseUnallowedFileType,
						});
					} else if (res.error?.id === 'b9adda75-abe9-4c6d-bf12-b5575833960d') {
						os.alert({
							type: 'error',
							title: i18n.ts.failedToUpload,
							text: i18n.ts.cannotUploadBecauseNoSuchFolder,
						});
					} else {
						os.alert({
							type: 'error',
							title: i18n.ts.failedToUpload,
							text: `${res.error?.message}\n${res.error?.code}\n${res.error?.id}`,
						});
					}
				} else {
					os.alert({
						type: 'error',
						title: i18n.ts.failedToUpload,
						text: `${JSON.stringify(ev.target?.response)}, ${JSON.stringify(xhr.response)}`,
					});
				}

				reject();
				return;
			}

			const driveFile = JSON.parse(ev.target.response);
			globalEvents.emit('driveFileCreated', driveFile);
			resolve(driveFile);
		}) as (ev: ProgressEvent<EventTarget>) => void;

		if (options.onProgress) {
			xhr.upload.onprogress = ev => {
				if (ev.lengthComputable && options.onProgress != null) {
					options.onProgress({
						total: ev.total,
						loaded: ev.loaded,
					});
				}
			};
		}

		const formData = new FormData();
		formData.append('i', $i.token);
		formData.append('force', 'true');
		formData.append('file', file);
		formData.append('name', options.name ?? (file instanceof File ? file.name : 'untitled'));
		formData.append('isSensitive', options.isSensitive ? 'true' : 'false');
		if (options.caption != null) formData.append('comment', options.caption);
		if (options.folderId) formData.append('folderId', options.folderId);

		xhr.send(formData);
	});

	const abort = () => {
		xhr.abort();
		abortController.abort();
	};

	return { filePromise, abort };
}

export async function chooseFileFromPcAndUpload(
	options: {
		multiple?: boolean;
		features?: UploaderFeatures;
		folderId?: string | null;
	} = {},
): Promise<Misskey.entities.DriveFile[]> {
	const files = await os.chooseFileFromPc({ multiple: options.multiple });
	if (files.length === 0) return [];
	return os.launchUploader(files, {
		multiple: options.multiple,
		folderId: options.folderId,
		features: options.features,
	});
}

export function chooseDriveFile(options: {
	multiple?: boolean;
	excludeSensitive?: boolean;
	signal?: AbortSignal;
} = {}): Promise<Misskey.entities.DriveFile[]> {
	if (options.signal?.aborted) return Promise.resolve([]);
	return new Promise((resolve, rej) => {
		let dispose: (() => void) | undefined;
		let closed = false;
		const close = () => {
			if (closed) return;
			closed = true;
			options.signal?.removeEventListener('abort', close);
			resolve([]);
			dispose?.();
		};
		options.signal?.addEventListener('abort', close, { once: true });
		os.popupAsyncWithDialog(import('@/components/MkDriveFileSelectDialog.vue').then(x => x.default), {
			multiple: options.multiple ?? false,
			excludeSensitive: options.excludeSensitive ?? false,
		}, {
			done: files => {
				if (!closed) {
					resolve(files ?? []);
				}
			},
			closed: close,
		}, options.signal).then(d => {
			dispose = d.dispose;
			if (closed) dispose();
		}, error => { options.signal?.removeEventListener('abort', close); rej(error); });
	});
}

export function chooseFileFromUrl(): Promise<Misskey.entities.DriveFile | undefined> {
	return new Promise((res, rej) => {
		os.inputText({
			title: i18n.ts.uploadFromUrl,
			type: 'url',
			placeholder: i18n.ts.uploadFromUrlDescription,
		}).then(({ canceled, result: url }) => {
			if (canceled || url == null) {
				res(undefined);
				return;
			}

			const marker = genId();

			// TODO: no websocketモード対応
			const connection = useStream().useChannel('main');
			connection.on('urlUploadFinished', urlResponse => {
				if (urlResponse.marker === marker) {
					res(urlResponse.file);
					connection.dispose();
				}
			});

			// 失败提示由 apiWithDialog 处理，失败时不再提示已提交
			os.apiWithDialog('drive/files/upload-from-url', {
				url: url,
				folderId: prefer.s.uploadFolder,
				marker,
			}).then(() => {
				os.alert({
					title: i18n.ts.uploadFromUrlRequested,
					text: i18n.ts.uploadFromUrlMayTakeTime,
				});
			}, () => {
				connection.dispose();
			});
		});
	});
}

function select(anchorElement: HTMLElement | EventTarget | null, label: string | null, multiple: boolean, features?: UploaderFeatures, includeUrl = true): Promise<Misskey.entities.DriveFile[]> {
	return new Promise((res, rej) => {
		let actionStarted = false;
		const run = (action: () => Promise<Misskey.entities.DriveFile[]>) => {
			actionStarted = true;
			action().then(res, rej);
		};
		os.popupMenu([label ? {
			text: label,
			type: 'label',
		} : null, {
			text: i18n.ts.upload,
			icon: 'ti ti-upload',
			action: () => run(() => chooseFileFromPcAndUpload({ multiple, features })),
		}, {
			text: i18n.ts.fromDrive,
			icon: navigationIcons.drive,
			action: () => run(() => chooseDriveFile({ multiple })),
		}, includeUrl ? {
			text: i18n.ts.fromUrl,
			icon: 'ti ti-link',
			action: () => run(() => chooseFileFromUrl().then(file => file ? [file] : [])),
		} : null], anchorElement, {
			onClosed: () => {
				if (!actionStarted) res([]);
			},
		});
	});
}

type SelectFileOptions<M extends boolean> = {
	anchorElement: HTMLElement | EventTarget | null;
	multiple: M;
	label?: string | null;
	features?: UploaderFeatures;
	includeUrl?: boolean;
};

type SelectFileResult<M extends boolean> = M extends true ? Misskey.entities.DriveFile[] : Misskey.entities.DriveFile | undefined;

export async function selectFile<M extends boolean>(opts: SelectFileOptions<M>): Promise<SelectFileResult<M>> {
	const files = await select(opts.anchorElement, opts.label ?? null, opts.multiple ?? false, opts.features, opts.includeUrl ?? true);
	return (opts.multiple ? files : files[0]) as SelectFileResult<M>;
}

export async function selectDriveFolder(initialFolder: Misskey.entities.DriveFolder['id'] | null, options: {
	title?: string;
	okText?: string;
	canSelectFolder?: (folder: Misskey.entities.DriveFolder | null) => boolean;
} = {}): Promise<{
	canceled: false;
	folders: (Misskey.entities.DriveFolder | null)[];
} | {
	canceled: true;
	folders: undefined;
}> {
	return new Promise((resolve, reject) => {
		let dispose: (() => void) | undefined;
		let closed = false;
		os.popupAsyncWithDialog(import('@/components/MkDriveFolderSelectDialog.vue').then(x => x.default), {
			initialFolder,
			...options,
		}, {
			done: folders => {
				resolve(!folders?.length ? {
					canceled: true,
					folders: undefined,
				} : {
					canceled: false,
					folders,
				});
			},
			closed: () => {
				if (closed) return;
				closed = true;
				resolve({ canceled: true, folders: undefined });
				dispose?.();
			},
		}).then(dialog => {
			dispose = dialog.dispose;
			if (closed) dispose();
		}, reject);
	});
}

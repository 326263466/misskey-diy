<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<div
	:class="[$style.root, { [$style.draghover]: draghover, [$style.disabled]: isDisabled }]"
	role="button"
	:tabindex="isDisabled ? -1 : 0"
	:aria-label="folder.name"
	:aria-disabled="isDisabled"
	:draggable="canManage && !isDisabled"
	:title="title"
	@click="onClick"
	@keydown.enter.self.prevent="onClick"
	@keydown.space.self.prevent="onClick"
	@contextmenu.stop="onContextmenu"
	@dragover.prevent.stop="onDragover"
	@dragenter.prevent="onDragenter"
	@dragleave="onDragleave"
	@drop.prevent.stop="onDrop"
	@dragstart="onDragstart"
	@dragend="onDragend"
>
	<div :class="$style.thumbnail">
		<svg :class="$style.shape" viewBox="0 0 200 150" aria-hidden="true">
			<path d="M190,25C195.523,25 200,29.477 200,35C200,58.415 200,116.585 200,140C200,145.523 195.523,150 190,150C155.86,150 44.14,150 10,150C4.477,150 0,145.523 0,140C0,112.727 0,37.273 0,10C0,4.477 4.477,0 10,-0C26.642,0 59.332,0 70.858,0C73.51,-0 76.054,1.054 77.929,2.929C82.74,7.74 92.26,17.26 97.071,22.071C98.946,23.946 101.49,25 104.142,25C118.808,25 168.535,25 190,25Z" style="fill:var(--MI_THEME-accentedBg);"/>
		</svg>
		<div :class="$style.name">{{ folder.name }}</div>
	</div>
	<div v-if="prefer.s.uploadFolder == folder.id" :class="$style.upload">
		{{ i18n.ts.uploadFolder }}
	</div>
	<button v-if="selectMode" type="button" class="_button" :class="$style.selectButton" :disabled="isDisabled" :aria-label="isSelected ? i18n.ts.unselectFolder : i18n.ts.selectFolder" :aria-pressed="isSelected" @click.prevent.stop="toggleSelection">
		<i v-if="isSelected" class="ti ti-check" :class="$style.selectionIcon" aria-hidden="true"></i>
		<span v-else>{{ i18n.ts.selectFolder }}</span>
	</button>
</div>
</template>

<script lang="ts" setup>
import { computed, ref } from 'vue';
import * as Misskey from 'misskey-js';
import type { MenuItem } from '@/types/menu.js';
import * as os from '@/os.js';
import { misskeyApi } from '@/utility/misskey-api.js';
import { i18n } from '@/i18n.js';
import { claimAchievement } from '@/utility/achievements.js';
import { copyToClipboard } from '@/utility/copy-to-clipboard.js';
import { prefer } from '@/preferences.js';
import { globalEvents } from '@/events.js';
import { checkDragDataType, getDragData, setDragData } from '@/drag-and-drop.js';
import { selectDriveFolder } from '@/utility/drive.js';
import { deviceKind } from '@/utility/device-kind.js';

const props = withDefaults(defineProps<{
	folder: Misskey.entities.DriveFolder;
	isSelected?: boolean;
	selectMode?: boolean;
	isDisabled?: boolean;
	canManage?: boolean;
}>(), {
	isSelected: false,
	selectMode: false,
	isDisabled: false,
	canManage: true,
});

const emit = defineEmits<{
	(ev: 'click', clickEvent: MouseEvent | KeyboardEvent): void;
	(ev: 'chosen', v: Misskey.entities.DriveFolder): void;
	(ev: 'unchose', v: Misskey.entities.DriveFolder): void;
	(ev: 'upload', files: File[], folder: Misskey.entities.DriveFolder): void;
	(ev: 'moveFiles', files: Misskey.entities.DriveFile[], folder: Misskey.entities.DriveFolder | null): void;
	(ev: 'dragstart'): void;
	(ev: 'dragend'): void;
}>();

const draghover = ref(false);
const isDragging = ref(false);

const title = computed(() => props.folder.name);

function onClick(ev: MouseEvent | KeyboardEvent) {
	if (props.isDisabled) return;
	emit('click', ev);
}

function toggleSelection() {
	if (props.isDisabled) return;
	if (props.isSelected) {
		emit('unchose', props.folder);
	} else {
		emit('chosen', props.folder);
	}
}

function onDragover(ev: DragEvent) {
	if (!ev.dataTransfer) return;
	if (props.isDisabled || !props.canManage) {
		ev.dataTransfer.dropEffect = 'none';
		return;
	}

	// 自分自身がドラッグされている場合
	if (isDragging.value) {
		// 自分自身にはドロップさせない
		ev.dataTransfer.dropEffect = 'none';
		return;
	}

	const isFile = ev.dataTransfer.items[0]?.kind === 'file';
	if (isFile || checkDragDataType(ev, ['driveFiles', 'driveFolders'])) {
		switch (ev.dataTransfer.effectAllowed) {
			case 'all':
			case 'uninitialized':
			case 'copy':
			case 'copyLink':
			case 'copyMove':
				ev.dataTransfer.dropEffect = 'copy';
				break;
			case 'linkMove':
			case 'move':
				ev.dataTransfer.dropEffect = 'move';
				break;
			default:
				ev.dataTransfer.dropEffect = 'none';
				break;
		}
	} else {
		ev.dataTransfer.dropEffect = 'none';
	}
}

function onDragenter() {
	if (props.isDisabled || !props.canManage) return;
	if (!isDragging.value) draghover.value = true;
}

function onDragleave() {
	draghover.value = false;
}

function onDrop(ev: DragEvent) {
	draghover.value = false;

	if (props.isDisabled || !props.canManage || !ev.dataTransfer) return;
	const targetFolder = props.folder;

	// ファイルだったら
	if (ev.dataTransfer.files.length > 0) {
		emit('upload', Array.from(ev.dataTransfer.files), targetFolder);
		return;
	}

	//#region ドライブのファイル
	{
		const droppedData = getDragData(ev, 'driveFiles');
		if (droppedData != null) {
			emit('moveFiles', droppedData, targetFolder);
		}
	}
	//#endregion

	//#region ドライブのフォルダ
	{
		const droppedData = getDragData(ev, 'driveFolders');
		if (droppedData != null) {
			const droppedFolder = droppedData[0];

			// 移動先が自分自身ならreject
			if (droppedFolder.id === targetFolder.id) return;

			misskeyApi('drive/folders/update', {
				folderId: droppedFolder.id,
				parentId: targetFolder.id,
			}).then(() => {
				globalEvents.emit('driveFoldersUpdated', [droppedFolder].map(x => ({
					...x,
					parentId: targetFolder.id,
					parent: targetFolder,
				})));
			}).catch(err => {
				switch (err.code) {
					case 'RECURSIVE_NESTING':
						claimAchievement('driveFolderCircularReference');
						os.alert({
							type: 'error',
							title: i18n.ts.unableToProcess,
							text: i18n.ts.circularReferenceFolder,
						});
						break;
					default:
						os.alert({
							type: 'error',
							text: i18n.ts.somethingHappened,
						});
				}
			});
		}
	}
	//#endregion
}

function onDragstart(ev: DragEvent) {
	if (props.isDisabled || !props.canManage) {
		ev.preventDefault();
		return;
	}
	if (!ev.dataTransfer) return;

	ev.dataTransfer.effectAllowed = 'move';
	setDragData(ev, 'driveFolders', [props.folder]);
	isDragging.value = true;

	// 親ブラウザに対して、ドラッグが開始されたフラグを立てる
	// (=あなたの子供が、ドラッグを開始しましたよ)
	emit('dragstart');
}

function onDragend() {
	isDragging.value = false;
	emit('dragend');
}

function rename(folder = props.folder) {
	if (props.isDisabled || !props.canManage) return;
	os.inputText({
		title: i18n.ts.renameFolder,
		placeholder: i18n.ts.inputNewFolderName,
		default: folder.name,
		minLength: 1,
		maxLength: 200,
	}).then(({ canceled, result: name }) => {
		if (canceled || name === folder.name || name.trim().length === 0) return;
		os.apiWithDialog('drive/folders/update', {
			folderId: folder.id,
			name: name,
		}).then(updated => {
			globalEvents.emit('driveFoldersUpdated', [updated]);
			os.toast(i18n.ts.saved, 'success');
		}, () => {});
	});
}

async function move(folder = props.folder) {
	if (props.isDisabled || !props.canManage) return;
	const canSelectFolder = (destination: Misskey.entities.DriveFolder | null) => {
		if ((destination?.id ?? null) === (folder.parentId ?? null)) return false;
		for (let ancestor = destination; ancestor != null; ancestor = ancestor.parent ?? null) {
			if (ancestor.id === folder.id) return false;
		}
		return true;
	};
	try {
		const { canceled, folders } = await selectDriveFolder(folder.parentId ?? null, {
			title: i18n.ts.move,
			okText: i18n.ts._drive.moveHere,
			canSelectFolder,
		});
		if (canceled || props.isDisabled || !props.canManage) return;
		const destination = folders[0] ?? null;
		if (!canSelectFolder(destination)) return;
		const updated = await os.apiWithDialog('drive/folders/update', {
			folderId: folder.id,
			parentId: destination?.id ?? null,
		}, undefined, {
			dbeb024837894013aed44279f9199740: {
				text: i18n.ts.circularReferenceFolder,
			},
		});
		globalEvents.emit('driveFoldersUpdated', [updated]);
		os.toast(i18n.ts.moved, 'success');
	} catch {
		// 公共弹窗已显示失败原因。
	}
}

async function deleteFolder(folder = props.folder) {
	if (props.isDisabled || !props.canManage) return;
	const { canceled } = await os.confirm({
		type: 'warning',
		title: i18n.tsx._drive.deleteFolderConfirm({ name: folder.name }),
		text: i18n.ts._dialog.deleteFolderDescription,
		okText: i18n.ts.delete,
		cancelText: i18n.ts.cancel,
	});
	if (canceled) return;

	misskeyApi('drive/folders/delete', {
		folderId: folder.id,
	}).then(() => {
		if (prefer.s.uploadFolder === folder.id) {
			prefer.commit('uploadFolder', null);
		}
		globalEvents.emit('driveFoldersDeleted', [folder]);
		os.toast(i18n.ts.deleteSucceeded, 'success');
	}).catch(err => {
		switch (err.id) {
			case 'b0fc8a17-963c-405d-bfbc-859a487295e1':
				os.alert({
					type: 'error',
					title: i18n.ts.unableToDelete,
					text: i18n.ts.hasChildFilesOrFolders,
				});
				break;
			default:
				os.alert({
					type: 'error',
					text: i18n.ts.unableToDelete,
				});
		}
	});
}

function getMenu(folder = props.folder): MenuItem[] {
	let menu: MenuItem[] = [];
	if (deviceKind !== 'smartphone' && window.innerWidth > 500) menu.push({
		text: i18n.ts.openInWindow,
		icon: 'ti ti-app-window',
		action: async () => {
			const { dispose } = await os.popupAsyncWithDialog(import('@/components/MkDriveWindow.vue').then(x => x.default), {
				initialFolder: folder,
			}, {
				closed: () => dispose(),
			});
		},
	}, { type: 'divider' });
	menu.push({
		text: i18n.ts.rename,
		icon: 'ti ti-forms',
		action: () => rename(folder),
	}, {
		text: i18n.ts.move,
		icon: 'ti ti-folder-symlink',
		action: () => move(folder),
	}, { type: 'divider' }, {
		text: i18n.ts.delete,
		icon: 'ti ti-trash',
		danger: true,
		action: () => deleteFolder(folder),
	});
	if (prefer.s.devMode) {
		menu = menu.concat([{ type: 'divider' }, {
			icon: 'ti ti-hash',
			text: i18n.ts.copyFolderId,
			action: () => {
				copyToClipboard(folder.id);
			},
		}]);
	}
	return menu;
}

function onContextmenu(ev: PointerEvent) {
	if (props.isDisabled || !props.canManage) return;
	os.contextMenu(getMenu(), ev);
}
</script>

<style lang="scss" module>
.root {
	position: relative;
	padding: 8px 0 6px;
	border-radius: 8px;
	box-sizing: border-box;
	cursor: pointer;
	outline-offset: -2px;

	&:hover:not(.disabled) {
		background: var(--MI_THEME-panelHighlight);
	}

	&:focus-visible {
		outline: 2px solid var(--MI_THEME-focus);
	}

	&.disabled {
		cursor: not-allowed;
		opacity: 0.5;
	}

	&.draghover {
		&::after {
			content: "";
			pointer-events: none;
			position: absolute;
			top: -4px;
			right: -4px;
			bottom: -4px;
			left: -4px;
			border: 2px dashed var(--MI_THEME-focus);
			border-radius: 4px;
		}
	}
}

.thumbnail {
	position: relative;
	display: grid;
	place-items: center;
	width: 110px;
	height: 110px;
	margin: auto;
	pointer-events: none;
}

.shape {
	width: 110px;
	height: 82.5px;
}

.selectButton {
	position: absolute;
	top: 0;
	right: 0;
	display: grid;
	place-items: center;
	min-width: 44px;
	min-height: 44px;
	padding: 8px;
	box-sizing: border-box;
	font-size: 0.8em;

	&:focus-visible {
		outline: 2px solid var(--MI_THEME-focus);
		outline-offset: -2px;
	}
}

.selectionIcon {
	color: var(--MI_THEME-accent);
	font-size: 18px;
}

.name {
	position: absolute;
	bottom: 24px;
	left: 8px;
	right: 8px;
	display: -webkit-box;
	-webkit-box-orient: vertical;
	-webkit-line-clamp: 2;
	font-size: 82%;
	line-height: 1.3;
	text-align: center;
	word-break: break-all;
	color: var(--MI_THEME-fg);
	overflow: hidden;
	text-overflow: ellipsis;
}

.upload {
	margin-top: 4px;
	font-size: 0.8em;
	text-align: center;
}
</style>

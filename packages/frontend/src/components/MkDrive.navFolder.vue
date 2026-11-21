<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<button
	type="button"
	class="_button"
	:class="[$style.root, { [$style.draghover]: draghover }]"
	:disabled="isDisabled"
	@dragover.prevent.stop="onDragover"
	@dragenter="onDragenter"
	@dragleave="onDragleave"
	@drop.prevent.stop="onDrop"
>
	<i v-if="folder == null" :class="navigationIcons.drive" aria-hidden="true"></i>
	<span>{{ folder == null ? i18n.ts.drive : folder.name }}</span>
</button>
</template>

<script lang="ts" setup>
import { ref } from 'vue';
import * as Misskey from 'misskey-js';
import * as os from '@/os.js';
import { i18n } from '@/i18n.js';
import { navigationIcons } from '@/navigation-icons.js';
import { globalEvents } from '@/events.js';
import { checkDragDataType, getDragData } from '@/drag-and-drop.js';

const props = withDefaults(defineProps<{
	folder?: Misskey.entities.DriveFolder;
	parentFolder: Misskey.entities.DriveFolder | null;
	isDisabled?: boolean;
	canManage?: boolean;
}>(), {
	isDisabled: false,
	canManage: true,
});

const emit = defineEmits<{
	(ev: 'upload', files: File[], folder?: Misskey.entities.DriveFolder | null): void;
	(ev: 'moveFiles', files: Misskey.entities.DriveFile[], folder: Misskey.entities.DriveFolder | null): void;
}>();

const draghover = ref(false);

function onDragover(ev: DragEvent) {
	if (!ev.dataTransfer) return;
	if (props.isDisabled || !props.canManage) {
		ev.dataTransfer.dropEffect = 'none';
		return;
	}

	const isDriveData = checkDragDataType(ev, ['driveFiles', 'driveFolders']);
	if (isDriveData && (props.folder?.id ?? null) === (props.parentFolder?.id ?? null)) {
		ev.dataTransfer.dropEffect = 'none';
		return;
	}

	const isFile = ev.dataTransfer.items[0]?.kind === 'file';
	if (isFile || isDriveData) {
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

	return false;
}

function onDragenter() {
	if (props.isDisabled || !props.canManage) return;
	if (props.folder || props.parentFolder) draghover.value = true;
}

function onDragleave() {
	draghover.value = false;
}

function onDrop(ev: DragEvent) {
	draghover.value = false;

	if (props.isDisabled || !props.canManage || !ev.dataTransfer) return;
	const targetFolder = props.folder ?? null;
	const targetFolderId = targetFolder?.id ?? null;

	// ファイルだったら
	if (ev.dataTransfer.files.length > 0) {
		emit('upload', Array.from(ev.dataTransfer.files), targetFolder);
		return;
	}
	if (targetFolderId === (props.parentFolder?.id ?? null)) return;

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
			if (droppedFolder.id === targetFolderId) return;
			os.apiWithDialog('drive/folders/update', {
				folderId: droppedFolder.id,
				parentId: targetFolderId,
			}, undefined, {
				dbeb024837894013aed44279f9199740: {
					text: i18n.ts.circularReferenceFolder,
				},
			}).then(updated => {
				globalEvents.emit('driveFoldersUpdated', [updated]);
			}, () => {});
		}
	}
	//#endregion
}
</script>

<style lang="scss" module>
.root {
	display: inline-flex;
	align-items: center;
	gap: var(--MI-iconTextGap);
	line-height: 1;
	&:focus-visible { outline: 2px solid var(--MI_THEME-focus); outline-offset: -2px; }
	&.draghover {
		background: var(--MI_THEME-panelHighlight);
	}
}
</style>

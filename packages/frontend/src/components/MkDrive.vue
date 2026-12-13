<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<MkStickyContainer :data-page-header-frame="autoHeight || undefined" :class="[$style.root, { [$style.contentCard]: contentCard, [$style.autoHeight]: autoHeight, _panel: contentCard }]">
	<template #header>
		<nav :class="$style.nav">
			<button v-if="folder != null || canGoBack" type="button" class="_button" :class="$style.navMenu" :aria-label="i18n.ts.goBack" :disabled="isBusy" @click="goBack"><i class="ti ti-arrow-left" aria-hidden="true"></i></button>
			<div :class="$style.navPathScroller">
				<div :class="$style.navPath">
					<XNavFolder
						:class="[$style.navPathItem, { [$style.navCurrent]: folder == null }]"
						:parentFolder="folder"
						:isDisabled="isBusy"
						:canManage="select !== 'folder'"
						@click="navigate(null)"
						@upload="onUploadRequested"
						@moveFiles="moveFiles"
					/>
					<template v-for="f in hierarchyFolders" :key="f.id">
						<span :class="[$style.navPathItem, $style.navSeparator]"><i class="ti ti-chevron-right"></i></span>
						<XNavFolder
							:folder="f"
							:parentFolder="folder"
							:isDisabled="isBusy"
							:canManage="select !== 'folder'"
							:class="[$style.navPathItem]"
							@click="navigate(f)"
							@upload="onUploadRequested"
							@moveFiles="moveFiles"
						/>
					</template>
					<span v-if="folder != null" :class="[$style.navPathItem, $style.navSeparator]"><i class="ti ti-chevron-right"></i></span>
					<span v-if="folder != null" :class="[$style.navPathItem, $style.navCurrent]">{{ folder.name }}</span>
				</div>
			</div>
			<div :class="$style.navToolbar">
				<MkSelect v-if="contentCard && select !== 'folder'" v-model="sortModeSelect" :items="sortOptions" inline :class="[$style.sortSelect, $style.headerSort]" :disabled="fetching || isBusy" :aria-label="i18n.ts.sort">
					<template #prefix><i class="ti ti-arrows-sort" aria-hidden="true"></i></template>
				</MkSelect>
				<MkButton v-if="select !== 'folder'" :class="$style.navAction" small :aria-label="i18n.ts._drive.upload" :disabled="fetching || isBusy" @click="showUploadOptions">
					<i class="ti ti-upload" aria-hidden="true"></i>
					<span :class="$style.navToolbarLabel">{{ i18n.ts._drive.upload }}</span>
					<i class="ti ti-chevron-down" aria-hidden="true"></i>
				</MkButton>
				<MkButton :class="$style.navAction" small :aria-label="i18n.ts.createFolder" :disabled="fetching || isBusy" @click="createFolder">
					<i class="ti ti-folder-plus" aria-hidden="true"></i>
					<span :class="$style.navToolbarLabel">{{ i18n.ts.createFolder }}</span>
				</MkButton>
			</div>
		</nav>
		<div v-if="select !== 'folder' && (!contentCard || (select == null && selectedFiles.length > 0))" :class="$style.selectionBar">
			<MkSelect v-if="!contentCard" v-model="sortModeSelect" :items="sortOptions" inline :class="$style.sortSelect" :disabled="fetching || isBusy" :aria-label="i18n.ts.sort">
				<template #prefix><i class="ti ti-arrows-sort" aria-hidden="true"></i></template>
			</MkSelect>
			<MkButton v-if="select == null && selectedFiles.length > 0" :class="$style.navAction" small :disabled="isBusy" @click="moveFiles(selectedFiles)"><i class="ti ti-folder-symlink" aria-hidden="true"></i> {{ i18n.ts.move }}</MkButton>
			<MkButton v-if="select == null && selectedFiles.length > 0" :class="$style.navAction" small danger :disabled="isBusy" @click="deleteFilesBulk"><i class="ti ti-trash" aria-hidden="true"></i> {{ i18n.ts.delete }}</MkButton>
		</div>
	</template>

	<div :class="$style.body">
		<MkError v-if="loadFailed" @retry="cd(requestedFolderId)"/>
		<div
			v-else
			class="_pageScrollable"
			:class="[$style.main, { [$style.fetching]: fetching }]"
			@dragover.prevent.stop="onDragover"
			@dragenter="onDragenter"
			@dragleave="onDragleave"
			@drop.prevent.stop="onDrop"
			@contextmenu="onSelectionContextmenu"
		>
			<div v-if="select === 'folder' && multiple" :class="$style.folderSelection">
				<MkButton :disabled="fetching || isBusy" :aria-pressed="isCurrentFolderSelected" @click="toggleCurrentFolder">
					<i v-if="isCurrentFolderSelected" class="ti ti-check" aria-hidden="true"></i>
					{{ isCurrentFolderSelected ? i18n.ts.unselectFolder : i18n.ts.selectFolder }}
				</MkButton>
			</div>
			<slot name="content"><MkDriveContents/></slot>
		</div>
		<MkLoading v-if="fetching && !loadFailed" :class="$style.loading"/>
		<div v-if="draghover" :class="$style.dropzone"></div>
	</div>

</MkStickyContainer>
</template>

<script lang="ts" setup>
import { onActivated, onBeforeUnmount, onDeactivated, onMounted, ref, watch, computed, markRaw, provide, inject } from 'vue';
import * as Misskey from 'misskey-js';
import MkButton from './MkButton.vue';
import MkSelect from '@/components/MkSelect.vue';
import type { MenuItem } from '@/types/menu.js';
import XNavFolder from '@/components/MkDrive.navFolder.vue';
import MkDriveContents from '@/components/MkDriveContents.vue';
import * as os from '@/os.js';
import { misskeyApi } from '@/utility/misskey-api.js';
import { useStream } from '@/stream.js';
import { i18n } from '@/i18n.js';
import { claimAchievement } from '@/utility/achievements.js';
import { chooseFileFromPcAndUpload } from '@/utility/drive.js';
import { store } from '@/store.js';
import { makeDateGroupedTimelineComputedRef } from '@/utility/timeline-date-separate.js';
import { globalEvents, useGlobalEvent } from '@/events.js';
import { checkDragDataType, getDragData, setDragData } from '@/drag-and-drop.js';
import { getDriveFileMenu } from '@/utility/get-drive-file-menu.js';
import { PagedPaginator } from '@/utility/paged-paginator.js';
import { driveContextKey } from '@/composables/use-drive-context.js';
import type { DriveContext } from '@/composables/use-drive-context.js';
import { moveDriveFiles, moveDriveFilesWithDialog } from '@/utility/drive-management.js';
import { DI } from '@/di.js';

const props = withDefaults(defineProps<{
	initialFolder?: Misskey.entities.DriveFolder | Misskey.entities.DriveFolder['id'] | null;
	type?: string;
	multiple?: boolean;
	excludeSensitive?: boolean;
	select?: 'file' | 'folder' | null;
	contentCard?: boolean;
	autoHeight?: boolean;
	controlledNavigation?: boolean;
	canGoBack?: boolean;
}>(), {
	initialFolder: null,
	multiple: false,
	excludeSensitive: false,
	select: null,
	contentCard: false,
	autoHeight: false,
	controlledNavigation: false,
	canGoBack: false,
});

const emit = defineEmits<{
	(ev: 'changeSelectedFiles', v: Misskey.entities.DriveFile[]): void;
	(ev: 'changeSelectedFolders', v: (Misskey.entities.DriveFolder | null)[]): void;
	(ev: 'cd', v: Misskey.entities.DriveFolder | null): void;
	(ev: 'navigate', folderId: string | null): void;
	(ev: 'openFile', file: Misskey.entities.DriveFile): void;
	(ev: 'back'): void;
}>();

const folder = ref<Misskey.entities.DriveFolder | null>(null);
const hierarchyFolders = ref<Misskey.entities.DriveFolder[]>([]);

// ドロップされようとしているか
const draghover = ref(false);

// 自身の所有するアイテムがドラッグをスタートさせたか
// (自分自身の階層にドロップできないようにするためのフラグ)
const isDragSource = ref(false);

const isBusy = ref(false);
const pageActive = inject(DI.pageActive, ref(true));
const componentActive = ref(true);
const active = computed(() => pageActive.value && componentActive.value);
onActivated(() => { componentActive.value = true; });
onDeactivated(() => { componentActive.value = false; });

const selectedFiles = ref<Misskey.entities.DriveFile[]>([]);
const selectedFolders = ref<Misskey.entities.DriveFolder[]>([]);
const isRootSelected = ref(false);
const selectedFileIds = computed(() => new Set(selectedFiles.value.map(file => file.id)));
const isFileSelectionMode = computed(() => props.select === 'file' || (props.select == null && selectedFiles.value.length > 0));
const canSelectMultiple = computed(() => props.select === 'file' ? props.multiple : props.select == null);
const isCurrentFolderSelected = computed(() => folder.value == null ? isRootSelected.value : selectedFolders.value.some(f => f.id === folder.value?.id));
const folderHistory = ref<(Misskey.entities.DriveFolder | null)[]>([]);
const canGoBack = computed(() => props.controlledNavigation ? props.canGoBack : folderHistory.value.length > 0);
let lastSelectedFileId: string | null = null;

function clearSelection() {
	if (isBusy.value) return;
	selectedFiles.value = [];
	lastSelectedFileId = null;
}

function toggleCurrentFolder() {
	if (fetching.value || isBusy.value) return;
	if (folder.value == null) {
		isRootSelected.value = !isRootSelected.value;
	} else if (isCurrentFolderSelected.value) {
		unchoseFolder(folder.value);
	} else {
		chooseFolder(folder.value);
	}
}

watch(selectedFiles, () => {
	if (selectedFiles.value.length === 0) lastSelectedFileId = null;
	emit('changeSelectedFiles', selectedFiles.value);
}, { deep: true });

watch([selectedFolders, isRootSelected], () => {
	emit('changeSelectedFolders', isRootSelected.value ? [null, ...selectedFolders.value] : selectedFolders.value);
});

const initializing = ref(true);
const loadFailed = ref(false);
let requestedFolderId: string | null = props.initialFolder && typeof props.initialFolder === 'object' ? props.initialFolder.id : props.initialFolder ?? null;

const sortModeSelect = ref<NonNullable<Misskey.entities.DriveFilesRequest['sort']>>('+createdAt');
const sortOptions = computed(() => [
	{ value: '+createdAt' as const, label: `${i18n.ts.registeredDate} (${i18n.ts.descendingOrder})` },
	{ value: '-createdAt' as const, label: `${i18n.ts.registeredDate} (${i18n.ts.ascendingOrder})` },
	{ value: '+size' as const, label: `${i18n.ts.size} (${i18n.ts.descendingOrder})` },
	{ value: '-size' as const, label: `${i18n.ts.size} (${i18n.ts.ascendingOrder})` },
	{ value: '+name' as const, label: `${i18n.ts.name} (${i18n.ts.descendingOrder})` },
	{ value: '-name' as const, label: `${i18n.ts.name} (${i18n.ts.ascendingOrder})` },
]);

const fileParams = { folderId: null as string | null, type: props.type, sort: sortModeSelect.value };
const folderParams = { folderId: null as string | null };
const filesPaginator = markRaw(new PagedPaginator('drive/files', { pageSize: 30, params: fileParams }));
const foldersPaginator = markRaw(new PagedPaginator('drive/folders', { pageSize: 30, params: folderParams }));
const fetching = computed(() => initializing.value || filesPaginator.fetching.value || foldersPaginator.fetching.value);

watch([folder, fetching], () => {
	if (props.select !== 'folder' || props.multiple) return;
	selectedFolders.value = !fetching.value && folder.value != null ? [folder.value] : [];
	isRootSelected.value = !fetching.value && folder.value == null;
});
const selectableFiles = computed(() => filesPaginator.items.value.filter(file => !props.excludeSensitive || !file.isSensitive));
const allLoadedSelected = computed(() => getSelectionState(filesPaginator.items.value) === 'true');

function getSelectionState(files: Misskey.entities.DriveFile[]): 'true' | 'false' | 'mixed' {
	const selectable = files.filter(file => !props.excludeSensitive || !file.isSensitive);
	if (selectable.length === 0) return 'false';
	const selectedCount = selectable.filter(file => selectedFileIds.value.has(file.id)).length;
	return selectedCount === selectable.length ? 'true' : selectedCount === 0 ? 'false' : 'mixed';
}

function toggleFileGroup(files: Misskey.entities.DriveFile[]) {
	if (!canSelectMultiple.value || fetching.value || isBusy.value) return;
	const selectable = files.filter(file => !props.excludeSensitive || !file.isSensitive);
	if (selectable.length === 0) return;
	if (getSelectionState(selectable) === 'true') {
		const ids = new Set(selectable.map(file => file.id));
		selectedFiles.value = selectedFiles.value.filter(file => !ids.has(file.id));
	} else {
		selectedFiles.value = [...selectedFiles.value, ...selectable.filter(file => !selectedFileIds.value.has(file.id))];
	}
}

const filesTimeline = makeDateGroupedTimelineComputedRef(filesPaginator.items, 'month');
const collapsedMonths = ref(new Set<string>());

function monthKey(date: Date): string {
	return `${date.getFullYear()}/${date.getMonth() + 1}`;
}

function toggleMonth(date: Date) {
	const key = monthKey(date);
	const next = new Set(collapsedMonths.value);
	if (next.has(key)) next.delete(key);
	else next.add(key);
	collapsedMonths.value = next;
}

const shouldBeGroupedByDate = computed(() => ['+createdAt', '-createdAt'].includes(sortModeSelect.value));

watch(folder, () => emit('cd', folder.value));
watch(sortModeSelect, () => {
	initialize();
});

let initializationId = 0;

async function initialize() {
	const requestId = ++initializationId;
	loadFailed.value = false;
	initializing.value = true;
	fileParams.folderId = folder.value?.id ?? null;
	fileParams.type = props.type;
	fileParams.sort = sortModeSelect.value;
	folderParams.folderId = folder.value?.id ?? null;
	if (!active.value) return;
	await foldersPaginator.reset();
	if (requestId !== initializationId) return;
	if (foldersPaginator.error.value) {
		loadFailed.value = true;
		return;
	}
	if (props.select === 'folder') {
		initializing.value = false;
		return;
	}
	await filesPaginator.reset();
	if (requestId !== initializationId) return;
	if (filesPaginator.error.value) loadFailed.value = true;
	else initializing.value = false;
}

function onStreamDriveFileCreated(file: Misskey.entities.DriveFile) {
	if (file.folderId === (folder.value?.id ?? null)) {
		reloadFiles();
	}
}

function onFileDragstart(file: Misskey.entities.DriveFile, ev: DragEvent) {
	if (fetching.value || isBusy.value || (props.excludeSensitive && file.isSensitive)) {
		ev.preventDefault();
		return;
	}
	if (props.select == null && selectedFiles.value.length > 0) {
		if (!selectedFiles.value.some(f => f.id === file.id)) {
			selectedFiles.value.push(file);
		}

		if (ev.dataTransfer) {
			ev.dataTransfer.effectAllowed = 'move';
			setDragData(ev, 'driveFiles', selectedFiles.value);
		}
	}

	isDragSource.value = true;
}

function onDragover(ev: DragEvent) {
	if (!ev.dataTransfer || fetching.value || isBusy.value || props.select === 'folder') return;

	// ドラッグ元が自分自身の所有するアイテムだったら
	if (isDragSource.value) {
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

	return false;
}

function onDragenter() {
	if (!isDragSource.value && !fetching.value && !isBusy.value && props.select !== 'folder') draghover.value = true;
}

function onDragleave() {
	draghover.value = false;
}

function onDrop(ev: DragEvent): void | boolean {
	draghover.value = false;

	if (!ev.dataTransfer || fetching.value || isBusy.value || props.select === 'folder') return;
	const targetFolder = folder.value;
	const targetFolderId = targetFolder?.id ?? null;

	// ドロップされてきたものがファイルだったら
	if (ev.dataTransfer.files.length > 0) {
		os.launchUploader(Array.from(ev.dataTransfer.files), {
			folderId: targetFolderId,
		});
		return;
	}

	//#region ドライブのファイル
	{
		const droppedData = getDragData(ev, 'driveFiles');
		if (droppedData != null) {
			moveFiles(droppedData, targetFolder);
		}
	}
	//#endregion

	//#region ドライブのフォルダ
	{
		const droppedData = getDragData(ev, 'driveFolders');
		if (droppedData != null) {
			const droppedFolder = droppedData[0];
			// 移動先が自分自身ならreject
			if (droppedFolder.id === targetFolderId) return false;
			if (foldersPaginator.items.value.some(f => f.id === droppedFolder.id)) return false;
			misskeyApi('drive/folders/update', {
				folderId: droppedFolder.id,
				parentId: targetFolderId,
			}).then(() => {
				globalEvents.emit('driveFoldersUpdated', [droppedFolder].map(x => ({
					...x,
					parentId: targetFolderId,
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

function onUploadRequested(files: File[], folder?: Misskey.entities.DriveFolder | null) {
	if (fetching.value || isBusy.value) return;
	os.launchUploader(files, {
		folderId: folder?.id ?? null,
	});
}

function showUploadOptions(ev: PointerEvent) {
	if (fetching.value || isBusy.value) return;
	os.popupMenu([{
		text: i18n.ts.upload,
		icon: 'ti ti-device-desktop',
		action: () => chooseFileFromPcAndUpload({ multiple: true, folderId: folder.value?.id }),
	}, {
		text: i18n.ts.uploadFromUrl,
		icon: 'ti ti-link',
		action: urlUpload,
	}], ev.currentTarget as HTMLElement);
}

async function urlUpload() {
	if (fetching.value || isBusy.value) return;
	const targetFolderId = folder.value?.id;
	const { canceled, result: url } = await os.inputText({
		title: i18n.ts.uploadFromUrl,
		type: 'url',
		placeholder: i18n.ts.uploadFromUrlDescription,
	});
	if (canceled || !url) return;

	try {
		await os.apiWithDialog('drive/files/upload-from-url', { url, folderId: targetFolderId });
		os.alert({ title: i18n.ts.uploadFromUrlRequested, text: i18n.ts.uploadFromUrlMayTakeTime });
	} catch { /* 公共弹窗已显示失败原因。 */ }
}

async function createFolder() {
	if (fetching.value || isBusy.value) return;
	const parentId = folder.value?.id;
	const { canceled, result: name } = await os.inputText({
		title: i18n.ts.createFolder,
		placeholder: i18n.ts.folderName,
		minLength: 1,
		maxLength: 200,
	});
	if (canceled || name.trim().length === 0) return;

	try {
		const createdFolder = await os.apiWithDialog('drive/folders/create', { name, parentId });
		globalEvents.emit('driveFoldersUpdated', [createdFolder]);
	} catch { /* 公共弹窗已显示失败原因。 */ }
}

function onFileClick(ev: MouseEvent | KeyboardEvent, file: Misskey.entities.DriveFile) {
	if (fetching.value || isBusy.value || (props.excludeSensitive && file.isSensitive)) return;
	if (isFileSelectionMode.value || (props.select == null && (ev.shiftKey || ev.ctrlKey || ev.metaKey))) {
		if (!canSelectMultiple.value) {
			selectedFiles.value = [file];
		} else if (ev.shiftKey && lastSelectedFileId != null) {
			const start = filesPaginator.items.value.findIndex(item => item.id === lastSelectedFileId);
			const end = filesPaginator.items.value.findIndex(item => item.id === file.id);
			if (start >= 0 && end >= 0) {
				const range = filesPaginator.items.value.slice(Math.min(start, end), Math.max(start, end) + 1);
				selectedFiles.value = [...selectedFiles.value, ...range.filter(item => !selectedFileIds.value.has(item.id) && (!props.excludeSensitive || !item.isSensitive))];
			} else {
				toggleSelectedFile(file);
			}
		} else {
			toggleSelectedFile(file);
		}
		lastSelectedFileId = file.id;
	} else if (props.controlledNavigation && props.select == null) {
		emit('openFile', file);
	} else {
		os.popupMenu(getDriveFileMenu(file, () => moveFiles([file])), (ev.currentTarget ?? ev.target ?? undefined) as HTMLElement | undefined);
	}
}

function toggleSelectedFile(file: Misskey.entities.DriveFile) {
	selectedFiles.value = selectedFileIds.value.has(file.id)
		? selectedFiles.value.filter(item => item.id !== file.id)
		: [...selectedFiles.value, file];
	lastSelectedFileId = selectedFiles.value.length > 0 ? file.id : null;
}

function getSelectionMenu(): MenuItem[] {
	if (!canSelectMultiple.value) return [];
	const menu: MenuItem[] = [];
	if (selectableFiles.value.length > 0) menu.push({
		text: allLoadedSelected.value ? i18n.ts._drive.unselectAllLoaded : i18n.ts._drive.selectAllLoaded,
		icon: allLoadedSelected.value ? 'ti ti-square' : 'ti ti-checkbox',
		action: () => toggleFileGroup(filesPaginator.items.value),
	});
	if (selectedFiles.value.length > 0) menu.push({
		text: i18n.ts._drive.clearSelection,
		icon: 'ti ti-x',
		action: clearSelection,
	});
	return menu;
}

function onSelectionContextmenu(ev: PointerEvent) {
	if (fetching.value || isBusy.value || !canSelectMultiple.value) return;
	os.contextMenu(getSelectionMenu(), ev);
}

function onFileContextmenu(ev: PointerEvent, file: Misskey.entities.DriveFile) {
	if (fetching.value || isBusy.value || (props.excludeSensitive && file.isSensitive)) return;
	const selectionMenu = getSelectionMenu();
	if (canSelectMultiple.value) selectionMenu.unshift({
		text: selectedFileIds.value.has(file.id) ? i18n.ts._drive.unselectFile : i18n.ts.selectFile,
		icon: selectedFileIds.value.has(file.id) ? 'ti ti-x' : 'ti ti-check',
		action: () => toggleSelectedFile(file),
	});
	os.contextMenu([...selectionMenu, ...(selectionMenu.length > 0 ? [{ type: 'divider' } as const] : []), ...getDriveFileMenu(file, () => moveFiles([file]))], ev);
}

function chooseFolder(folderToChoose: Misskey.entities.DriveFolder) {
	selectedFolders.value = selectedFolders.value.some(f => f.id === folderToChoose.id)
		? selectedFolders.value.filter(f => f.id !== folderToChoose.id)
		: [...selectedFolders.value, folderToChoose];
}

function unchoseFolder(folderToUnchose: Misskey.entities.DriveFolder) {
	selectedFolders.value = selectedFolders.value.filter(f => f.id !== folderToUnchose.id);
}

let cdId = 0;

function navigate(target?: Misskey.entities.DriveFolder | Misskey.entities.DriveFolder['id' | 'parentId']) {
	if (isBusy.value) return;
	const targetId = target && typeof target === 'object' ? target.id : target ?? null;
	if (props.controlledNavigation) emit('navigate', targetId);
	else {
		if (!fetching.value && targetId === requestedFolderId) return;
		folderHistory.value.push(folder.value);
		cd(target);
	}
}

function goBack() {
	if (isBusy.value) return;
	if (props.controlledNavigation) emit('back');
	else if (folderHistory.value.length > 0) cd(folderHistory.value.pop());
	else cd(folder.value?.parentId ?? null);
}

function cd(target?: Misskey.entities.DriveFolder | Misskey.entities.DriveFolder['id' | 'parentId']) {
	const requestId = ++cdId;
	initializationId++;
	filesPaginator.invalidate();
	foldersPaginator.invalidate();
	loadFailed.value = false;
	requestedFolderId = target && typeof target === 'object' ? target.id : target ?? null;
	if (props.select == null) {
		selectedFiles.value = [];
		lastSelectedFileId = null;
	}
	collapsedMonths.value = new Set();
	initializing.value = true;
	if (!active.value) return;
	if (!target) {
		goRoot();
		return;
	} else if (typeof target === 'object') {
		target = target.id;
	}

	os.apiWithDialog('drive/folders/show', {
		folderId: target,
	}).then(folderToMove => {
		if (requestId !== cdId) return;
		folder.value = folderToMove;
		hierarchyFolders.value = [];

		const dive = (folderToDive: Misskey.entities.DriveFolder) => {
			hierarchyFolders.value.unshift(folderToDive);
			if (folderToDive.parent) dive(folderToDive.parent);
		};

		if (folderToMove.parent) dive(folderToMove.parent);

		initialize();
	}, () => {
		if (requestId === cdId) {
			loadFailed.value = true;
			initializing.value = true;
		}
	});
}

async function moveFiles(files: Misskey.entities.DriveFile[], destination?: Misskey.entities.DriveFolder | null) {
	if (fetching.value || isBusy.value || files.length === 0 || !active.value || props.select === 'folder') return;
	const requestId = cdId;
	isBusy.value = true;
	try {
		const moved = destination === undefined
			? await moveDriveFilesWithDialog(files, () => requestId === cdId && active.value)
			: await moveDriveFiles(files, destination);
		if (requestId === cdId && active.value) removeSelectedFiles(moved);
	} finally {
		isBusy.value = false;
	}
}

async function deleteFilesBulk() {
	if (isBusy.value || selectedFiles.value.length === 0 || !active.value) return;
	const files = [...selectedFiles.value];
	const requestId = cdId;
	isBusy.value = true;
	try {
		const { canceled } = await os.confirm({
			type: 'warning',
			title: i18n.tsx._drive.deleteFilesConfirm({ count: files.length }),
			text: i18n.ts._dialog.deleteFileDescription,
			okText: i18n.ts.delete,
			cancelText: i18n.ts.cancel,
		});
		if (canceled || requestId !== cdId || !active.value) return;
		let deletedCount = 0;
		for (let offset = 0; offset < files.length; offset += 5) {
			const batch = files.slice(offset, offset + 5);
			const results = await Promise.allSettled(batch.map(file => misskeyApi('drive/files/delete', { fileId: file.id })));
			const deleted = batch.filter((_, index) => results[index].status === 'fulfilled');
			deletedCount += deleted.length;
			removeSelectedFiles(deleted);
			if (deleted.length > 0) globalEvents.emit('driveFilesDeleted', deleted);
		}
		if (deletedCount === files.length) {
			os.toast(i18n.ts.deleteSucceeded, 'success');
		} else {
			await os.alert({
				type: 'error',
				title: i18n.ts.unableToDelete,
				text: i18n.tsx._drive.partialDelete({ deleted: deletedCount, failed: files.length - deletedCount }),
			});
		}
	} finally {
		isBusy.value = false;
	}
}

function removeSelectedFiles(files: Misskey.entities.DriveFile[]) {
	const ids = new Set(files.map(file => file.id));
	selectedFiles.value = selectedFiles.value.filter(file => !ids.has(file.id));
}

function goRoot() {
	// 既にrootにいるなら何もしない
	if (folder.value == null && !fetching.value) return;

	folder.value = null;
	hierarchyFolders.value = [];
	initialize();
}

function reloadFiles() {
	if (!initializing.value && active.value && props.select !== 'folder') void filesPaginator.reload();
}

function reloadFolders() {
	if (!initializing.value && active.value) void foldersPaginator.reload();
}

useGlobalEvent('driveFileCreated', (file) => {
	if (file.folderId === (folder.value?.id ?? null)) {
		reloadFiles();
	}
});

useGlobalEvent('driveFilesUpdated', (files) => {
	const updated = new Map(files.map(file => [file.id, file]));
	selectedFiles.value = selectedFiles.value.flatMap(file => {
		const replacement = updated.get(file.id);
		if (!replacement) return [file];
		if (props.select == null && replacement.folderId !== (folder.value?.id ?? null)) return [];
		if (props.excludeSensitive && replacement.isSensitive) return [];
		return [replacement];
	});
	// 移出当前目录的文件可能不在当前页，总数仍需刷新。
	reloadFiles();
});

useGlobalEvent('driveFilesDeleted', (files) => {
	removeSelectedFiles(files);
	reloadFiles();
});

useGlobalEvent('driveFoldersUpdated', (folders) => {
	for (const f of folders) {
		if (folder.value?.id === f.id) folder.value = f;
		hierarchyFolders.value = hierarchyFolders.value.map(parent => parent.id === f.id ? f : parent);
	}
	reloadFolders();
});

useGlobalEvent('driveFoldersDeleted', (folders) => {
	const deletedIds = new Set(folders.map(f => f.id));
	selectedFolders.value = selectedFolders.value.filter(f => !deletedIds.has(f.id));
	reloadFolders();
});

let connection: Misskey.IChannelConnection<Misskey.Channels['drive']> | null = null;

watch(() => props.initialFolder, target => cd(target));

provide(driveContextKey, computed<DriveContext>(() => ({
	folder: folder.value,
	files: filesPaginator.items.value,
	folders: foldersPaginator.items.value,
	filesPaginator,
	foldersPaginator,
	foldersOnly: props.select === 'folder',
	fetching: fetching.value,
	shouldBeGroupedByDate: shouldBeGroupedByDate.value,
	filesTimeline: filesTimeline.value,
	selectedFileIds: selectedFileIds.value,
	selectedFolderIds: new Set(selectedFolders.value.map(f => f.id)),
	isFolderSelectionMode: props.select === 'folder' && props.multiple,
	canSelectMultiple: canSelectMultiple.value,
	isFileSelectionMode: isFileSelectionMode.value,
	excludeSensitive: props.excludeSensitive,
	isBusy: isBusy.value,
	collapsedMonths: collapsedMonths.value,
	monthKey,
	toggleMonth,
	getSelectionState,
	toggleFileGroup,
	onFileClick,
	onFileContextmenu,
	onMoveFiles: moveFiles,
	onFileDragstart,
	onFileDragend: () => { isDragSource.value = false; },
	onFolderClick: navigate,
	onFolderChoose: chooseFolder,
	onFolderUnchoose: unchoseFolder,
	onFolderUpload: onUploadRequested,
	onFolderDragstart: () => { isDragSource.value = true; },
})));

onMounted(() => {
	if (store.s.realtimeMode) {
		connection = useStream().useChannel('drive');
		connection.on('fileCreated', onStreamDriveFileCreated);
	}

	if (!active.value) return;
	if (props.initialFolder) {
		cd(props.initialFolder);
	} else {
		initialize();
	}
});

watch(active, value => {
	if (!value) {
		cdId++;
		initializationId++;
		filesPaginator.invalidate();
		foldersPaginator.invalidate();
		return;
	}
	if (initializing.value || loadFailed.value || requestedFolderId !== (folder.value?.id ?? null)) {
		cd(requestedFolderId);
	} else {
		reloadFolders();
		reloadFiles();
	}
});

onBeforeUnmount(() => {
	cdId++;
	initializationId++;
	filesPaginator.invalidate();
	foldersPaginator.invalidate();
	if (connection != null) {
		connection.dispose();
	}
});

defineExpose({ cd });
</script>

<style lang="scss" module>
:global(._dialogSurface) .root {
	background: transparent;
	.nav, .selectionBar { background: color-mix(in srgb, var(--MI_THEME-panel) 45%, transparent); }
	.main { background: transparent; }
}

.root {
	display: flex;
	flex-direction: column;
	height: 100%;
	min-height: 0;
	container-type: inline-size;
	background: var(--MI_THEME-bg);

	> :nth-child(2) {
		flex: 1 1 0;
		min-height: 0;
	}
}

.contentCard {
	background: var(--MI_THEME-panel);

	.nav {
		--MI-toolbarFontSize: 1em;
		background: var(--MI_THEME-panel);
		flex-wrap: nowrap;
		font-size: 1em;
	}

	.navToolbar {
		flex: 0 1 auto;
		min-width: 0;
		max-width: 100%;
		flex-wrap: nowrap;
		overflow-x: auto;
		scrollbar-width: none;

		> * { flex-shrink: 0; }
	}

	.navAction,
	.headerSort {
		--MI-controlHeight: 32px;
		min-height: 32px;
		height: 32px;
	}
}

.body {
	position: relative;
	height: 100%;
	min-height: 0;
}

.autoHeight {
	height: auto;

	> :nth-child(2) {
		flex: 0 1 auto;
	}

	.body {
		display: grid;
		height: auto;
	}

	.main,
	.loading {
		grid-area: 1 / 1;
	}

	.main {
		overflow: visible;
	}

	.loading {
		position: relative;
		inset: auto;
	}
}

.folderSelection {
	padding: var(--MI-margin);
}

.selectionBar {
	display: flex;
	flex-wrap: wrap;
	align-items: center;
	gap: 8px;
	padding: 8px var(--MI-margin);
	font-size: 0.9em;
	background: var(--MI_THEME-panel);
	border-bottom: var(--MI-divider);
}

.sortSelect {
	--MI-controlHeight: 36px;
	width: 200px;
	max-width: 100%;
	height: 36px;
}

.nav {
	--MI-driveNavHeight: var(--MI-pageHeaderHeight);
	display: flex;
	flex-wrap: wrap;
	align-items: center;
	gap: 8px;
	width: 100%;
	padding: 0 8px;
	box-sizing: border-box;
	min-height: var(--MI-driveNavHeight);
	font-size: 0.9em;
	background: color(from var(--MI_THEME-bg) srgb r g b / 0.75);
	-webkit-backdrop-filter: var(--MI-blur, blur(15px));
	backdrop-filter: var(--MI-blur, blur(15px));
	border-bottom: var(--MI-divider);
}

.navPathScroller {
	flex: 1;
	min-width: 0;
	overflow-x: auto;
	scrollbar-width: none;

	&::-webkit-scrollbar {
		display: none;
	}
}

.navPath {
	display: inline-flex;
	align-items: center;
	white-space: nowrap;
}

.navPathItem {
	display: inline-flex;
	align-items: center;
	margin: 0;
	padding: 0 8px;
	min-height: var(--MI-driveNavHeight);
	cursor: pointer;

	&:hover {
		text-decoration: underline;
	}

	&.navCurrent {
		font-weight: bold;
		cursor: default;

		&:hover {
			text-decoration: none;
		}
	}

	&.navSeparator {
		margin: 0;
		padding: 0;
		opacity: 0.5;
		cursor: default;
	}
}

.navMenu {
	display: grid;
	place-items: center;
	flex: 0 0 auto;
	width: var(--MI-headerActionSize);
	height: var(--MI-mobileTouchTarget);
	padding: 0;
	&:hover { color: var(--MI_THEME-accent); }
	&:focus-visible { outline: 2px solid var(--MI_THEME-focus); outline-offset: -2px; }
}

.navAction {
	min-width: var(--MI-mobileTouchTarget);
	min-height: 36px;
	height: 36px;
}

.navToolbar {
	display: flex;
	flex-wrap: wrap;
	flex: 0 0 auto;
	align-items: center;
	gap: 6px;
}

.navToolbarLabel {
	margin-left: 4px;
}

.main {
	min-height: 0;
	background: var(--MI_THEME-panel);
	border-radius: 0;
	user-select: none;

	&.fetching {
		cursor: wait !important;
		opacity: 0.5;
		pointer-events: none;
	}
}

@container (max-width: 640px) {
	.nav {
		gap: 8px;
		padding: 0 8px;
	}

	.navPathItem {
		padding: 0 4px;
	}

	.navToolbar {
		gap: 4px;
	}

	.navAction,
	.sortSelect {
		--MI-controlHeight: var(--MI-mobileTouchTarget);
		height: var(--MI-mobileTouchTarget);
		min-height: var(--MI-mobileTouchTarget);
	}

	.navToolbarLabel {
		display: none;
	}

	.contentCard .headerSort {
		width: 160px;
	}
}

.loading {
	position: absolute;
	inset: 0;
	pointer-events: none;
}

.dropzone {
	position: absolute;
	inset: 0;
	border: dashed 2px var(--MI_THEME-focus);
	pointer-events: none;
}
</style>

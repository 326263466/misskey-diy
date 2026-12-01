<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<div :class="$style.root" :aria-busy="drive.fetching">
	<div v-if="!drive.foldersOnly" :class="$style.tipContainer">
		<MkTip k="drive"><div v-html="i18n.ts.driveAboutTip"></div></MkTip>
	</div>
	<section v-show="drive.folders.length > 0 || drive.foldersPaginator.error.value" :class="$style.section">
		<h2 :class="$style.sectionTitle"><i class="ti ti-folder" aria-hidden="true"></i>{{ i18n.ts.folder }}</h2>
		<MkPagination :paginator="drive.foldersPaginator" :autoLoad="false" :disabled="drive.fetching || drive.isBusy" :pullToRefresh="false" :paged="inModal || inWindow ? false : undefined" :compactLoadMore="inModal || inWindow">
			<template #default="{ items }">
				<div :class="$style.files">
					<MkDriveFolder
						v-for="folder in items"
						:key="folder.id"
						:folder="folder"
						:selectMode="drive.isFolderSelectionMode"
						:isSelected="drive.selectedFolderIds.has(folder.id)"
						:isDisabled="drive.fetching || drive.isBusy"
						:canManage="!drive.foldersOnly"
						@click="drive.onFolderClick(folder)"
						@chosen="drive.onFolderChoose"
						@unchose="drive.onFolderUnchoose"
						@upload="drive.onFolderUpload"
						@moveFiles="drive.onMoveFiles"
						@dragstart="drive.onFolderDragstart"
						@dragend="drive.onFileDragend"
					/>
				</div>
			</template>
		</MkPagination>
	</section>
	<section v-if="!drive.foldersOnly" v-show="drive.files.length > 0 || drive.filesPaginator.error.value" :class="$style.section">
		<h2 :class="$style.sectionTitle"><i class="ti ti-files" aria-hidden="true"></i>{{ i18n.ts.files }}</h2>
		<MkPagination :paginator="drive.filesPaginator" :autoLoad="false" :disabled="drive.fetching || drive.isBusy" :pullToRefresh="false" :paged="inModal || inWindow ? false : undefined" :compactLoadMore="inModal || inWindow">
			<template #default="{ items }">
				<template v-if="drive.shouldBeGroupedByDate">
					<div v-for="item in drive.filesTimeline" :key="drive.monthKey(item.date)">
						<div :class="$style.date">
							<button
								type="button"
								class="_button"
								:class="$style.dateToggle"
								:aria-expanded="!drive.collapsedMonths.has(drive.monthKey(item.date))"
								:aria-label="`${drive.monthKey(item.date)} ${drive.collapsedMonths.has(drive.monthKey(item.date)) ? i18n.ts._drive.expandGroup : i18n.ts._drive.collapse}`"
								@click="drive.toggleMonth(item.date)"
							>
								<i :class="drive.collapsedMonths.has(drive.monthKey(item.date)) ? 'ti ti-chevron-right' : 'ti ti-chevron-down'" aria-hidden="true"></i>
								<span>{{ drive.monthKey(item.date) }}</span>
								<span :class="$style.dateCount">{{ i18n.tsx._drive.fileCount({ count: item.items.length }) }}</span>
							</button>
							<button
								v-if="drive.canSelectMultiple"
								type="button"
								class="_button"
								:class="$style.dateSelect"
								role="checkbox"
								:aria-checked="drive.getSelectionState(item.items)"
								:aria-label="drive.getSelectionState(item.items) === 'true' ? i18n.tsx._drive.unselectDate({ date: drive.monthKey(item.date) }) : i18n.tsx._drive.selectDate({ date: drive.monthKey(item.date) })"
								:disabled="drive.fetching || drive.isBusy || item.items.every(file => drive.excludeSensitive && file.isSensitive)"
								@click="drive.toggleFileGroup(item.items)"
							>
								<i :class="drive.getSelectionState(item.items) === 'true' ? 'ti ti-checkbox' : drive.getSelectionState(item.items) === 'mixed' ? 'ti ti-square-minus' : 'ti ti-square'" aria-hidden="true"></i>
							</button>
						</div>
						<Transition
							:enterActiveClass="prefer.s.animation ? $style.groupToggleActive : ''"
							:leaveActiveClass="prefer.s.animation ? $style.groupToggleActive : ''"
							:enterFromClass="prefer.s.animation ? $style.groupToggleFrom : ''"
							:leaveToClass="prefer.s.animation ? $style.groupToggleFrom : ''"
						>
							<div v-show="!drive.collapsedMonths.has(drive.monthKey(item.date))" :class="$style.collapseBody">
								<div :class="$style.collapseInner">
									<TransitionGroup
										tag="div"
										:enterActiveClass="prefer.s.animation ? $style.filesTransition : ''"
										:leaveActiveClass="prefer.s.animation ? $style.filesTransition : ''"
										:enterFromClass="prefer.s.animation ? $style.filesTransitionFrom : ''"
										:leaveToClass="prefer.s.animation ? $style.filesTransitionFrom : ''"
										:moveClass="prefer.s.animation ? $style.filesTransition : ''"
										:class="$style.files"
									>
										<MkDriveFile
											v-for="file in item.items" :key="file.id"
											:data-scroll-anchor="file.id"
											:file="file"
											:selectMode="drive.isFileSelectionMode"
											:isSelected="drive.selectedFileIds.has(file.id)"
											:isDisabled="drive.fetching || drive.isBusy || (drive.excludeSensitive && file.isSensitive)"
											@click="drive.onFileClick($event, file)"
											@contextmenu="drive.onFileContextmenu($event, file)"
											@dragstart="drive.onFileDragstart(file, $event)"
											@dragend="drive.onFileDragend"
										/>
									</TransitionGroup>
								</div>
							</div>
						</Transition>
					</div>
				</template>
				<TransitionGroup
					v-else
					tag="div"
					:enterActiveClass="prefer.s.animation ? $style.filesTransition : ''"
					:leaveActiveClass="prefer.s.animation ? $style.filesTransition : ''"
					:enterFromClass="prefer.s.animation ? $style.filesTransitionFrom : ''"
					:leaveToClass="prefer.s.animation ? $style.filesTransitionFrom : ''"
					:moveClass="prefer.s.animation ? $style.filesTransition : ''"
					:class="$style.files"
				>
					<MkDriveFile
						v-for="file in items" :key="file.id"
						:data-scroll-anchor="file.id"
						:file="file"
						:selectMode="drive.isFileSelectionMode"
						:isSelected="drive.selectedFileIds.has(file.id)"
						:isDisabled="drive.fetching || drive.isBusy || (drive.excludeSensitive && file.isSensitive)"
						@click="drive.onFileClick($event, file)"
						@contextmenu="drive.onFileContextmenu($event, file)"
						@dragstart="drive.onFileDragstart(file, $event)"
						@dragend="drive.onFileDragend"
					/>
				</TransitionGroup>
			</template>
		</MkPagination>
	</section>
	<div v-if="drive.foldersOnly && !drive.fetching && !drive.foldersPaginator.error.value && drive.folders.length === 0" :class="$style.empty">
		{{ i18n.ts._drive.noFolders }}
	</div>
	<div v-else-if="!drive.foldersOnly && !drive.fetching && !drive.filesPaginator.error.value && !drive.foldersPaginator.error.value && drive.files.length === 0" :class="$style.empty">
		{{ drive.folders.length > 0 ? i18n.ts._drive.noFiles : drive.folder != null ? i18n.ts.emptyFolder : i18n.ts.emptyDrive }}
	</div>
</div>
</template>

<script lang="ts" setup>
import { Transition, TransitionGroup, inject } from 'vue';
import MkDriveFile from '@/components/MkDrive.file.vue';
import MkDriveFolder from '@/components/MkDrive.folder.vue';
import MkPagination from '@/components/MkPagination.vue';
import { useDriveContext } from '@/composables/use-drive-context.js';
import { i18n } from '@/i18n.js';
import { prefer } from '@/preferences.js';
import { DI } from '@/di.js';

const drive = useDriveContext();
const inModal = inject(DI.inModal, false);
const inWindow = inject('inWindow', false);
</script>

<style lang="scss" module>
.root {
	padding: var(--MI-margin);
}

.tipContainer:not(:empty) {
	margin-bottom: var(--MI-margin);
}

.section {
	display: flex;
	flex-direction: column;
	gap: 12px;

	+ .section {
		margin-top: var(--MI-margin);
	}
}

.sectionTitle {
	display: flex;
	align-items: center;
	gap: 6px;
	margin: 0;
	color: var(--MI_THEME-fgTransparentWeak);
	font-size: 0.9em;
}

.date {
	position: sticky;
	top: 0;
	z-index: 1;
	display: flex;
	flex-wrap: wrap;
	align-items: center;
	justify-content: space-between;
	gap: 8px;
	min-height: var(--MI-mobileTouchTarget);
	font-size: 0.9em;
	background: color(from var(--MI_THEME-panel) srgb r g b / 0.85);
	-webkit-backdrop-filter: var(--MI-blur, blur(8px));
	backdrop-filter: var(--MI-blur, blur(8px));
}

.dateToggle,
.dateSelect {
	display: inline-flex;
	align-items: center;
	gap: 6px;
	min-height: var(--MI-mobileTouchTarget);
	padding: 0 4px;
	border-radius: var(--MI-radius);

	&:focus-visible {
		outline: 2px solid var(--MI_THEME-focus);
		outline-offset: -2px;
	}
}

.dateSelect {
	color: var(--MI_THEME-accent);
	justify-content: center;
	min-width: var(--MI-mobileTouchTarget);
}

.dateCount {
	margin-left: 6px;
	color: var(--MI_THEME-fgTransparentWeak);
	font-size: 0.85em;
	font-weight: normal;
}

.files {
	display: grid;
	grid-template-columns: repeat(auto-fill, minmax(140px, 1fr));
	gap: 12px;
}

.filesTransition {
	transition: all 0.2s ease;
}

.filesTransitionFrom {
	opacity: 0;
}

.collapseBody {
	display: grid;
	grid-template-rows: 1fr;
}

.collapseInner {
	min-height: 0;
}

.groupToggleActive {
	overflow: clip;
	transition: grid-template-rows 0.25s;
}

.collapseBody.groupToggleFrom {
	grid-template-rows: 0fr;
}

.empty {
	padding: var(--MI-margin);
	text-align: center;
	color: var(--MI_THEME-fgTransparentWeak);
	font-size: var(--MI-emptyStateFontSize);
}
</style>

<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<PageWithHeader contentCard paginationFooter>
	<template #header-actions>
		<div class="_adminToolbar _adminHeaderToolbar">
			<div ref="editorActions" class="_adminToolbarActions">
				<MkButton small primary :disabled="paginator.fetching.value || paginator.error.value || editingAnnouncement != null || saving || announcementsStatus === 'archived'" @click="add"><i class="ti ti-plus" aria-hidden="true"></i> {{ i18n.ts.add }}</MkButton>
			</div>
		</div>
	</template>
	<div ref="pageContainer" class="_pageBody">
		<div class="_adminToolbar _adminListFilters" role="group" :aria-label="i18n.ts.filter">
			<MkSelect v-model="announcementsStatus" :items="announcementsStatusDef" class="_adminToolbarField">
				<template #label>{{ i18n.ts.filter }}</template>
			</MkSelect>
		</div>
		<div class="_gaps">
			<MkInfo>{{ i18n.ts._announcement.shouldNotBeUsedToPresentPermanentInfo }}</MkInfo>
			<MkInfo v-if="announcementsStatus === 'active' && (paginator.total.value ?? 0) > 5" warn>{{ i18n.ts._announcement.tooManyActiveAnnouncementDescription }}</MkInfo>

			<div class="_adminPanel">
				<MkPagination v-slot="{ items }" :paginator="paginator" pageEmpty inPageFooter>
					<MkAdminTable :columns="tableColumns">
						<tr v-for="announcement in items" :key="announcement.id">
							<td class="_adminTableMain">
								<div class="_adminTableIdentity">
									<i v-if="announcement.icon === 'info'" class="ti ti-info-circle" aria-hidden="true"></i>
									<i v-else-if="announcement.icon === 'warning'" class="ti ti-alert-triangle" style="color: var(--MI_THEME-warn);" aria-hidden="true"></i>
									<i v-else-if="announcement.icon === 'error'" class="ti ti-circle-x" style="color: var(--MI_THEME-error);" aria-hidden="true"></i>
									<i v-else-if="announcement.icon === 'success'" class="ti ti-check" style="color: var(--MI_THEME-success);" aria-hidden="true"></i>
									<strong class="_adminTableText">{{ announcement.title }}</strong>
								</div>
							</td>
							<td><span class="_adminTableText">{{ announcement.text }}</span></td>
							<td><span class="_adminTableStatus" :style="!announcement.isActive ? { '--admin-statusColor': 'var(--MI_THEME-fgTransparentWeak)' } : undefined">{{ announcement.isActive ? i18n.ts._announcement.published : i18n.ts.archived }}</span></td>
							<td>{{ announcement.display === 'normal' ? i18n.ts._announcement.normalDisplay : announcement.display === 'banner' ? i18n.ts.banner : i18n.ts.dialog }}</td>
							<td class="_adminTableNumber">{{ announcement.reads.toLocaleString() }}</td>
							<td class="_adminTableDate">
								<MkTime v-if="announcement.autoArchiveAt" :key="announcement.autoArchiveAt" :time="announcement.autoArchiveAt" mode="absolute"/>
								<span v-else class="_adminTableSecondary">{{ i18n.ts.notSet }}</span>
							</td>
							<td class="_adminTableActions">
								<div class="_adminTableTools">
									<button type="button" class="_button _textButton" :disabled="saving" @click="openEditor(announcement, $event)">{{ i18n.ts.edit }}</button>
									<button type="button" class="_button _textButton" :disabled="saving" @click="setActive(announcement)">{{ announcement.isActive ? i18n.ts.archive : i18n.ts.unarchive }}</button>
									<button type="button" class="_button _textButton" style="color: var(--MI_THEME-error);" :disabled="saving" @click="del(announcement)">{{ i18n.ts.delete }}</button>
								</div>
							</td>
						</tr>
					</MkAdminTable>
				</MkPagination>
			</div>
		</div>
	</div>
</PageWithHeader>
<Teleport to="#misskey-popups" defer>
	<MkModalWindow
		v-if="editingAnnouncement"
		ref="editorWindow"
		:width="680"
		:height="720"
		autoHeight
		closeButtonRight
		:closeOnBackdrop="false"
		:withCloseButton="!saving"
		headerIcon="ti ti-speakerphone"
		role="dialog"
		tabindex="-1"
		aria-modal="true"
		:aria-label="(editingAnnouncement.id == null ? i18n.ts.create : i18n.ts.edit) + ' · ' + i18n.ts.announcements"
		@close="closeEditor"
		@esc="closeEditor"
		@closed="onEditorClosed"
	>
		<template #header>{{ (editingAnnouncement.id == null ? i18n.ts.create : i18n.ts.edit) + ' · ' + i18n.ts.announcements }}</template>
		<div :class="$style.editor">
			<div class="_gaps">
				<MkInput v-model="editingAnnouncement.title" :counterMaxLength="Misskey.CONTENT_LIMITS.announcementTitle" :disabled="saving">
					<template #label>{{ i18n.ts.title }}</template>
				</MkInput>
				<MkTextarea v-model="editingAnnouncement.text" :counterMaxLength="Misskey.CONTENT_LIMITS.announcementText" :disabled="saving" mfmAutocomplete :mfmPreview="true">
					<template #label>{{ i18n.ts.text }}</template>
				</MkTextarea>
				<MkInput v-model="editingAnnouncement.imageUrl" type="url" :disabled="saving">
					<template #label>{{ i18n.ts.imageUrl }}</template>
				</MkInput>
				<MkInput v-model="editingAnnouncement.autoArchiveAt" type="datetime-local" :disabled="saving">
					<template #label>{{ i18n.ts._announcement.autoArchiveAt }}</template>
					<template #caption>{{ i18n.ts._announcement.autoArchiveAtDescription }}</template>
				</MkInput>
				<MkRadios
					v-model="editingAnnouncement.icon"
					:options="[
						{ value: 'info', icon: 'ti ti-info-circle', disabled: saving },
						{ value: 'warning', icon: 'ti ti-alert-triangle', iconStyle: 'color: var(--MI_THEME-warn);', disabled: saving },
						{ value: 'error', icon: 'ti ti-circle-x', iconStyle: 'color: var(--MI_THEME-error);', disabled: saving },
						{ value: 'success', icon: 'ti ti-check', iconStyle: 'color: var(--MI_THEME-success);', disabled: saving },
					]"
				>
					<template #label>{{ i18n.ts.icon }}</template>
				</MkRadios>
				<MkRadios
					v-model="editingAnnouncement.display"
					:options="[
						{ value: 'normal', label: i18n.ts._announcement.normalDisplay, disabled: saving },
						{ value: 'banner', label: i18n.ts.banner, disabled: saving },
						{ value: 'dialog', label: i18n.ts.dialog, disabled: saving },
					]"
				>
					<template #label>{{ i18n.ts.display }}</template>
				</MkRadios>
				<MkInfo v-if="editingAnnouncement.display === 'dialog'" warn>{{ i18n.ts._announcement.dialogAnnouncementUxWarn }}</MkInfo>
				<MkSwitch v-model="editingAnnouncement.forExistingUsers" :helpText="i18n.ts._announcement.forExistingUsersDescription" :disabled="saving">
					{{ i18n.ts._announcement.forExistingUsers }}
				</MkSwitch>
				<MkSwitch v-model="editingAnnouncement.silence" :helpText="i18n.ts._announcement.silenceDescription" :disabled="saving">
					{{ i18n.ts._announcement.silence }}
				</MkSwitch>
				<MkSwitch v-model="editingAnnouncement.needConfirmationToRead" :helpText="i18n.ts._announcement.needConfirmationToReadDescription" :disabled="saving">
					{{ i18n.ts._announcement.needConfirmationToRead }}
				</MkSwitch>
			</div>
		</div>
		<template #footer>
			<MkAdminDialogFooter :busy="saving" :disabled="!validContent(editingAnnouncement)" :submitLabel="editingAnnouncement.id == null ? i18n.ts.create : i18n.ts.save" @cancel="closeEditor" @save="save(editingAnnouncement)"/>
		</template>
	</MkModalWindow>
</Teleport>
</template>

<script lang="ts" setup>
import MkAdminTable from '@/components/MkAdminTable.vue';
import { ref, computed, markRaw, watch, onBeforeUnmount, onActivated, onDeactivated, inject, nextTick, useTemplateRef } from 'vue';
import * as Misskey from 'misskey-js';
import MkButton from '@/components/MkButton.vue';
import MkAdminDialogFooter from '@/components/MkAdminDialogFooter.vue';
import MkModalWindow from '@/components/MkModalWindow.vue';
import MkPagination from '@/components/MkPagination.vue';
import MkInput from '@/components/MkInput.vue';
import MkSelect from '@/components/MkSelect.vue';
import MkSwitch from '@/components/MkSwitch.vue';
import MkRadios from '@/components/MkRadios.vue';
import MkInfo from '@/components/MkInfo.vue';
import * as os from '@/os.js';
import { misskeyApi } from '@/utility/misskey-api.js';
import { i18n } from '@/i18n.js';
import { definePage } from '@/page.js';
import MkTextarea from '@/components/MkTextarea.vue';
import { useMkSelect } from '@/composables/use-mkselect.js';
import { formatDateTimeString } from '@/utility/format-time-string.js';
import { isAccountSessionErrorHandled } from '@/utility/account-session-error.js';
import { DI } from '@/di.js';
import { PagedPaginator } from '@/utility/paged-paginator.js';

const tableColumns = [
	{ label: i18n.ts.title },
	{ label: i18n.ts.text },
	{ label: i18n.ts.state },
	{ label: i18n.ts.display },
	{ label: i18n.ts._adminTable.reads, labelClassName: '_adminTableNumber' },
	{ label: i18n.ts._adminTable.archiveAt, labelClassName: '_adminTableDate' },
	{ label: i18n.ts.operations, labelClassName: '_adminTableActions' },
];

const {
	model: announcementsStatus,
	def: announcementsStatusDef,
} = useMkSelect({
	items: [
		{ label: i18n.ts._announcement.active, value: 'active' },
		{ label: i18n.ts.archived, value: 'archived' },
	],
	initialValue: 'active',
});

const paginator = markRaw(new PagedPaginator('admin/announcements/list', {
	computedParams: computed(() => ({ status: announcementsStatus.value })),
}));
const saving = ref(false);
let disposed = false;
let editorRevision = 0;

type Announcement = Misskey.entities.AdminAnnouncementsListResponse['items'][number];
type EditableAnnouncement = Omit<Announcement, 'id' | 'createdAt' | 'updatedAt' | 'reads' | 'isActive' | 'autoArchiveAt'> & {
	id: string | null;
	isActive: boolean;
	autoArchiveAt: string;
	originalAutoArchiveAt: Announcement['autoArchiveAt'];
};

const pageActive = inject(DI.pageActive, ref(true));
const componentActive = ref(true);

const editingAnnouncement = ref<EditableAnnouncement | null>(null);
const originalAnnouncement = ref<Announcement | null>(null);
const editorWindow = useTemplateRef('editorWindow');
const editorActions = useTemplateRef('editorActions');
const pageContainer = useTemplateRef('pageContainer');
let editorFocusTarget: HTMLElement | null = null;

function openEditor(announcement: Announcement, event?: PointerEvent) {
	if (disposed || saving.value || !pageActive.value || !componentActive.value) return;
	editorRevision++;
	editorFocusTarget = event?.currentTarget instanceof HTMLElement ? event.currentTarget : window.document.activeElement instanceof HTMLElement ? window.document.activeElement : null;
	originalAnnouncement.value = announcement;
	editingAnnouncement.value = toEditableAnnouncement(announcement);
}

function onEditorClosed() {
	editorRevision++;
	editingAnnouncement.value = null;
	originalAnnouncement.value = null;
	const target = editorFocusTarget;
	editorFocusTarget = null;
	if (!target || !pageActive.value || !componentActive.value) return;
	nextTick(() => {
		if (!pageActive.value || !componentActive.value) return;
		const nextTarget = target?.isConnected ? target : editorActions.value?.querySelector<HTMLButtonElement>('button') ?? pageContainer.value?.querySelector<HTMLButtonElement>('button');
		nextTarget?.focus({ preventScroll: true });
	});
}

function closeEditor() {
	if (!saving.value) editorWindow.value?.close();
}

function dismissEditor() {
	editorRevision++;
	editorFocusTarget = null;
	editingAnnouncement.value = null;
	originalAnnouncement.value = null;
}

watch(pageActive, value => {
	if (!value) dismissEditor();
}, { flush: 'sync' });
onActivated(() => { componentActive.value = true; });
onDeactivated(() => {
	componentActive.value = false;
	dismissEditor();
});

function validContent(announcement: EditableAnnouncement): boolean {
	const previous = originalAnnouncement.value;
	return (announcement.title === previous?.title || Array.from(announcement.title).length <= Misskey.CONTENT_LIMITS.announcementTitle) &&
		(announcement.text === previous?.text || Array.from(announcement.text).length <= Misskey.CONTENT_LIMITS.announcementText);
}

function toEditableAnnouncement(announcement: Announcement): EditableAnnouncement {
	return {
		id: announcement.id,
		isActive: announcement.isActive,
		title: announcement.title,
		text: announcement.text,
		imageUrl: announcement.imageUrl,
		icon: announcement.icon,
		display: announcement.display,
		forExistingUsers: announcement.forExistingUsers,
		silence: announcement.silence,
		needConfirmationToRead: announcement.needConfirmationToRead,
		userId: announcement.userId,
		autoArchiveAt: announcement.autoArchiveAt ? formatDateTimeString(new Date(announcement.autoArchiveAt), 'yyyy-MM-ddTHH:mm') : '',
		originalAutoArchiveAt: announcement.autoArchiveAt,
	};
}

function toAutoArchiveAt(value: string, originalValue: Announcement['autoArchiveAt']): number | null {
	if (originalValue != null && value === formatDateTimeString(new Date(originalValue), 'yyyy-MM-ddTHH:mm')) {
		return new Date(originalValue).getTime();
	}

	return value === '' ? null : new Date(value).getTime();
}

watch(announcementsStatus, dismissEditor);
onBeforeUnmount(() => {
	disposed = true;
	dismissEditor();
});

function add() {
	if (disposed || saving.value || editingAnnouncement.value != null || !pageActive.value || !componentActive.value || announcementsStatus.value !== 'active') return;
	editorRevision++;
	editorFocusTarget = window.document.activeElement instanceof HTMLElement ? window.document.activeElement : null;
	originalAnnouncement.value = null;
	editingAnnouncement.value = {
		id: null,
		isActive: true,
		title: i18n.ts._announcement.newTitle,
		text: '',
		imageUrl: null,
		icon: 'info',
		display: 'normal',
		forExistingUsers: false,
		silence: false,
		needConfirmationToRead: false,
		autoArchiveAt: '',
		originalAutoArchiveAt: null,
		userId: null,
	};
}

function isCurrentEditor(announcement: EditableAnnouncement | null, revision: number) {
	return !disposed && pageActive.value && componentActive.value && editorRevision === revision && editingAnnouncement.value === announcement;
}

async function runAction(announcement: EditableAnnouncement | null, action: () => Promise<void>) {
	const revision = editorRevision;
	if (saving.value || !isCurrentEditor(announcement, revision)) return;
	saving.value = true;
	try {
		await action();
	} catch (error) {
		if (!isCurrentEditor(announcement, revision) || isAccountSessionErrorHandled(error)) return;
		const { code, id } = (typeof error === 'object' && error !== null ? error : {}) as { code?: string; id?: string };
		let message = i18n.ts.somethingHappened;
		if (code === 'INVALID_AUTO_ARCHIVE_AT') {
			message = id === '2a892bd5-487d-46a2-a5fe-3d85ad51defe' ? i18n.ts._announcement.autoArchiveAtMustBeInFuture : i18n.ts._datePicker.invalid;
		} else if (code === 'INVALID_PARAM') {
			message = i18n.ts.invalidParamErrorDescription;
		} else if (code === 'ROLE_PERMISSION_DENIED' || code === 'PERMISSION_DENIED') {
			message = i18n.ts.permissionDeniedErrorDescription;
		} else if (code === 'RATE_LIMIT_EXCEEDED') {
			message = i18n.ts.cannotPerformTemporaryDescription;
		}
		os.toast(message, 'error');
	} finally {
		saving.value = false;
	}
}

function del(announcement: Announcement) {
	const revision = editorRevision;
	return runAction(null, async () => {
		const { canceled } = await os.confirm({
			admin: true,
			type: 'warning',
			text: i18n.tsx.deleteAreYouSure({ x: announcement.title }),
			okText: i18n.ts.delete,
		});
		if (canceled || !isCurrentEditor(null, revision)) return;
		await misskeyApi('admin/announcements/delete', { id: announcement.id });
		if (!disposed) void paginator.reload();
		if (isCurrentEditor(null, revision)) os.toast(i18n.ts.removed, 'success');
	});
}

function setActive(announcement: Announcement) {
	const revision = editorRevision;
	const isActive = !announcement.isActive;
	const label = isActive ? i18n.ts.unarchive : i18n.ts.archive;
	return runAction(null, async () => {
		const { canceled } = await os.confirm({ admin: true, type: 'question', title: label, text: announcement.title, okText: label });
		if (canceled || !isCurrentEditor(null, revision)) return;
		const expired = announcement.autoArchiveAt != null && Date.parse(announcement.autoArchiveAt) <= Date.now();
		await misskeyApi('admin/announcements/update', {
			id: announcement.id,
			imageUrl: announcement.imageUrl,
			isActive,
			autoArchiveAt: isActive && expired ? null : undefined,
		});
		if (!disposed) void paginator.reload();
		if (isCurrentEditor(null, revision)) os.toast(i18n.ts.saved, 'success');
	});
}

function save(announcement: EditableAnnouncement) {
	if (!validContent(announcement)) return;
	const revision = editorRevision;
	return runAction(announcement, async () => {
		const { id, isActive, autoArchiveAt, originalAutoArchiveAt, ...data } = announcement;
		const autoArchiveAtMs = toAutoArchiveAt(autoArchiveAt, originalAutoArchiveAt);
		if (id == null) {
			if (autoArchiveAtMs != null && (Number.isNaN(autoArchiveAtMs) || autoArchiveAtMs <= Date.now())) {
				os.toast(i18n.ts._announcement.autoArchiveAtMustBeInFuture, 'error');
				return;
			}

			await misskeyApi('admin/announcements/create', {
				...data,
				autoArchiveAt: autoArchiveAtMs,
			});
		} else {
			await misskeyApi('admin/announcements/update', {
				...data,
				id,
				isActive,
				autoArchiveAt: autoArchiveAtMs,
			});
		}
		if (!disposed && pageActive.value && componentActive.value) void paginator.reload();
		if (!isCurrentEditor(announcement, revision)) return;
		os.toast(i18n.ts.saved, 'success');
		editorWindow.value?.close();
	});
}

definePage(() => ({
	title: i18n.ts.announcements,
	icon: 'ti ti-speakerphone',
}));
</script>

<style lang="scss" module>
.editor {
	padding: var(--MI-cardPadding);
}

</style>

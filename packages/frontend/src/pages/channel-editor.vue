<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<PageWithHeader contentCard>
	<div class="_pageBody">
		<div v-if="channelId == null || channel != null" class="_gaps_m">
			<MkInfo v-if="channel?.isArchived">{{ i18n.ts.thisChannelArchived }}</MkInfo>
			<MkInput v-model="name" :counterMaxLength="CONTENT_LIMITS.channelName">
				<template #label>{{ i18n.ts.name }}</template>
			</MkInput>

			<MkTextarea v-model="description" :counterMaxLength="CONTENT_LIMITS.channelDescription" :class="$style.description" mfmAutocomplete>
				<template #label>{{ i18n.ts.description }}</template>
			</MkTextarea>

			<MkSelect v-model="listingType" :items="listingTypes" :disabled="!canSetAdmission">
				<template #label>{{ i18n.ts._homeCircles.listingType }}</template>
			</MkSelect>
			<MkInput v-if="listingType === 'paid'" v-model="admissionPrice" type="number" required :readonly="!canSetAdmission" :min="1" :max="1000000" :step="1">
				<template #label>{{ i18n.ts._homeCircles.admissionPrice }}</template>
			</MkInput>

			<MkSwitch v-model="isSensitive">
				<template #label>{{ i18n.ts.sensitive }}</template>
			</MkSwitch>

			<MkSwitch v-if="listingType === 'free'" v-model="allowRenoteToExternal">
				<template #label>{{ i18n.ts._channel.allowRenoteToExternal }}</template>
			</MkSwitch>

			<div>
				<MkButton v-if="bannerId == null" @click="setBannerImage"><i class="ti ti-plus"></i> {{ i18n.ts._channel.setBanner }}</MkButton>
				<div v-else-if="bannerUrl">
					<img :src="bannerUrl" style="width: 100%;"/>
					<MkButton @click="removeBannerImage()"><i class="ti ti-trash"></i> {{ i18n.ts._channel.removeBanner }}</MkButton>
				</div>
			</div>

			<MkFolder v-if="channel == null || channel.canRead" :defaultOpen="true">
				<template #label>{{ i18n.ts.pinnedNotes }}</template>

				<div class="_gaps">
					<MkButton primary rounded @click="addPinnedNote()"><i class="ti ti-plus"></i></MkButton>

					<MkDraggable
						:modelValue="pinnedNoteIds.map(id => ({ id }))"
						direction="vertical"
						manualDragStart
						@update:modelValue="v => pinnedNoteIds = v.map(x => x.id)"
					>
						<template #default="{ item, dragStart }">
							<div :class="$style.pinnedNote">
								<button class="_button _iconButton" :class="$style.pinnedNoteHandle" tabindex="-1" :draggable="true" @dragstart.stop="dragStart"><i class="ti ti-menu"></i></button>
								<div :class="$style.pinnedNoteBody">
									<div :class="$style.pinnedNoteTitle">
										<template v-if="pinnedNotes.get(item.id) != null">
											<span :class="$style.pinnedNoteAuthor"><MkUserName :user="pinnedNotes.get(item.id)!.user"/></span>
											<span :class="$style.pinnedNoteTime"><MkTime :time="pinnedNotes.get(item.id)!.createdAt"/></span>
										</template>
										<template v-else>{{ item.id }}</template>
									</div>
									<div :class="$style.pinnedNoteText">{{ pinnedNoteSummary(item.id) }}</div>
								</div>
								<button class="_button _iconButton" :class="$style.pinnedNoteRemove" @click="removePinnedNote(item.id)"><i class="ti ti-x"></i></button>
							</div>
						</template>
					</MkDraggable>
				</div>
			</MkFolder>

			<div class="_buttons" :aria-busy="saving">
				<MkButton primary :disabled="saving || !validContent" :wait="pendingAction === 'save'" @click="save()"><i class="ti ti-device-floppy"></i> {{ editingChannelId ? i18n.ts.save : i18n.ts.create }}</MkButton>
				<MkButton v-if="editingChannelId" :danger="!channel?.isArchived" :disabled="saving" :wait="pendingAction === 'archive'" @click="archive()"><i :class="channel?.isArchived ? 'ti ti-archive-off' : 'ti ti-archive'"></i> {{ channel?.isArchived ? i18n.ts.unarchive : i18n.ts.archive }}</MkButton>
			</div>
			<div v-if="actionStatus" role="status" :class="[$style.actionStatus, { [$style.actionError]: actionStatus === 'error' }]"><i :class="actionStatus === 'error' ? 'ti ti-alert-circle' : 'ti ti-check'"></i> {{ actionStatus === 'error' ? i18n.ts.error : actionStatus === 'archived' ? i18n.ts.archived : i18n.ts.saved }}</div>
		</div>
	</div>
</PageWithHeader>
</template>

<script lang="ts" setup>
import { computed, inject, onActivated, onBeforeUnmount, onDeactivated, ref, watch } from 'vue';
import lightTheme from '@@/themes/_light.json5';
import { CONTENT_LIMITS } from 'misskey-js';
import type * as Misskey from 'misskey-js';
import { themeManager } from '@/theme.js';
import MkButton from '@/components/MkButton.vue';
import MkInput from '@/components/MkInput.vue';
import MkSelect from '@/components/MkSelect.vue';
import MkInfo from '@/components/MkInfo.vue';
import { selectFile } from '@/utility/drive.js';
import { misskeyApi } from '@/utility/misskey-api.js';
import * as os from '@/os.js';
import { definePage } from '@/page.js';
import { i18n } from '@/i18n.js';
import { navigationIcons } from '@/navigation-icons.js';
import MkFolder from '@/components/MkFolder.vue';
import MkSwitch from '@/components/MkSwitch.vue';
import MkTextarea from '@/components/MkTextarea.vue';
import MkDraggable from '@/components/MkDraggable.vue';
import MkUserName from '@/components/global/MkUserName.vue';
import MkTime from '@/components/global/MkTime.vue';
import { useRouter } from '@/router.js';
import { deepEqual } from '@/utility/deep-equal.js';
import { DI } from '@/di.js';
import { $i } from '@/i.js';

const router = useRouter();

const props = defineProps<{
	channelId?: string;
}>();

const channel = ref<Misskey.entities.Channel | null>(null);
const editingChannelId = computed(() => props.channelId ?? channel.value?.id);
const canSetAdmission = computed(() => editingChannelId.value == null || ($i != null && channel.value?.userId === $i.id));
const pageActive = inject(DI.pageActive, ref(true));
let active = true;
const name = ref<string>('');
const description = ref<string | null>(null);
const listingType = ref<Misskey.entities.Channel['listingType']>('free');
const admissionPrice = ref<number | null>(null);
const listingTypes: { value: Misskey.entities.Channel['listingType']; label: string }[] = [
	{ value: 'free', label: i18n.ts._homeCircles.free },
	{ value: 'exclusive', label: i18n.ts._homeCircles.exclusive },
	{ value: 'paid', label: i18n.ts._homeCircles.paid },
];
const bannerUrl = ref<string | null>(null);
const bannerId = ref<string | null>(null);
const validContent = computed(() => name.value.trim() !== '' &&
	(!canSetAdmission.value || listingType.value !== 'paid' || (admissionPrice.value != null && Number.isInteger(admissionPrice.value) && admissionPrice.value >= 1 && admissionPrice.value <= 1000000)) &&
	(name.value === channel.value?.name || Array.from(name.value).length <= CONTENT_LIMITS.channelName) &&
	(description.value === channel.value?.description || Array.from(description.value ?? '').length <= CONTENT_LIMITS.channelDescription));

// 新建频道的默认色跟随当前生效的主题，而非固定浅色主题。
// 颜色选择 UI 已移除：API 仍要求该字段，这里保留内部值——更新时原样带回，不改变既有频道的颜色。
function defaultAccent(): string {
	return themeManager.currentCompiledTheme?.accent ?? lightTheme.props.accent;
}

const color = ref(defaultAccent());

const isSensitive = ref(false);
const allowRenoteToExternal = ref(true);
const pinnedNoteIds = ref<Misskey.entities.Note['id'][]>([]);
const pinnedNotes = ref(new Map<Misskey.entities.Note['id'], Misskey.entities.Note>());
const pendingAction = ref<'save' | 'archive' | null>(null);
const saving = computed(() => pendingAction.value !== null);
const actionStatus = ref<'saved' | 'archived' | 'error' | null>(null);
let channelGeneration = 0;

watch(pageActive, value => { if (!value) channelGeneration++; }, { flush: 'sync' });
onActivated(() => {
	if (active) return;
	active = true;
	void fetchPinnedNotes();
});
onDeactivated(() => { active = false; channelGeneration++; });
onBeforeUnmount(() => { active = false; channelGeneration++; });

function getDraft() {
	return {
		name: name.value,
		listingType: listingType.value,
		admissionPrice: listingType.value === 'paid' ? admissionPrice.value : null,
		description: description.value,
		bannerId: bannerId.value,
		color: color.value,
		isSensitive: isSensitive.value,
		allowRenoteToExternal: allowRenoteToExternal.value,
		pinnedNoteIds: [...pinnedNoteIds.value],
	};
}

function applySavedChannel(result: Misskey.entities.Channel, submitted: ReturnType<typeof getDraft>) {
	if (name.value === submitted.name) name.value = result.name;
	if (listingType.value === submitted.listingType) listingType.value = result.listingType;
	if (admissionPrice.value === submitted.admissionPrice) admissionPrice.value = result.admissionPrice;
	if (description.value === submitted.description) description.value = result.description;
	if (bannerId.value === submitted.bannerId) {
		bannerId.value = result.bannerId;
		bannerUrl.value = result.bannerUrl;
	}
	if (color.value === submitted.color) color.value = result.color ?? defaultAccent();
	if (isSensitive.value === submitted.isSensitive) isSensitive.value = result.isSensitive;
	if (allowRenoteToExternal.value === submitted.allowRenoteToExternal) allowRenoteToExternal.value = result.allowRenoteToExternal;
	if (deepEqual(pinnedNoteIds.value, submitted.pinnedNoteIds)) pinnedNoteIds.value = [...result.pinnedNoteIds];
	channel.value = result;
	void fetchPinnedNotes();
	return !deepEqual(getDraft(), {
		name: result.name, listingType: result.listingType, admissionPrice: result.admissionPrice, description: result.description, bannerId: result.bannerId,
		color: result.color ?? defaultAccent(), isSensitive: result.isSensitive,
		allowRenoteToExternal: result.allowRenoteToExternal, pinnedNoteIds: result.pinnedNoteIds,
	});
}

watch([name, listingType, admissionPrice, description, color, bannerId, isSensitive, allowRenoteToExternal, pinnedNoteIds], () => {
	actionStatus.value = null;
}, { flush: 'sync', deep: true });

function applyChannel(result: Misskey.entities.Channel) {
	name.value = result.name;
	listingType.value = result.listingType;
	admissionPrice.value = result.admissionPrice;
	description.value = result.description;
	bannerId.value = result.bannerId;
	bannerUrl.value = result.bannerUrl;
	isSensitive.value = result.isSensitive;
	pinnedNoteIds.value = [...result.pinnedNoteIds];
	pinnedNotes.value = new Map();
	color.value = result.color ?? defaultAccent();
	allowRenoteToExternal.value = result.allowRenoteToExternal;
	fetchPinnedNotes();

	channel.value = result;
}

watch(() => props.channelId, async (channelId, _, onCleanup) => {
	channelGeneration++;
	actionStatus.value = null;
	let current = true;
	onCleanup(() => { current = false; });
	channel.value = null;
	if (channelId == null) {
		name.value = '';
		listingType.value = 'free';
		admissionPrice.value = null;
		description.value = null;
		bannerId.value = null;
		bannerUrl.value = null;
		color.value = defaultAccent();
		isSensitive.value = false;
		allowRenoteToExternal.value = true;
		pinnedNoteIds.value = [];
		pinnedNotes.value = new Map();
		return;
	}
	try {
		const result = await os.apiWithDialog('channels/show', { channelId });
		if (current) applyChannel(result);
	} catch {
		// apiWithDialog displays the loading error.
	}
}, { immediate: true });

async function addPinnedNote() {
	const generation = channelGeneration;
	const { canceled, result: value } = await os.inputText({
		title: i18n.ts.noteIdOrUrl,
	});
	if (canceled || value == null || generation !== channelGeneration || !active || !pageActive.value) return;
	const fromUrl = value.includes('/') ? value.split('/').pop() : null;
	try {
		const note = await os.apiWithDialog('notes/show', { noteId: fromUrl ?? value });
		if (generation !== channelGeneration || !active || !pageActive.value) return;
		if (!pinnedNoteIds.value.includes(note.id)) pinnedNoteIds.value.unshift(note.id);
		setPinnedNote(note);
	} catch {
		// apiWithDialog 已提示错误，保留置顶列表。
	}
}

function setPinnedNote(note: Misskey.entities.Note): void {
	pinnedNotes.value = new Map(pinnedNotes.value).set(note.id, note);
}

// 置顶列表只保存 ID；预览需要单独拉取帖子详情，失效时保留 ID 便于管理员确认和修正。
async function fetchPinnedNotes(): Promise<void> {
	const generation = channelGeneration;
	const ids = [...pinnedNoteIds.value];
	const missing = ids.filter(id => !pinnedNotes.value.has(id));
	if (missing.length === 0) return;

	const notes = await Promise.allSettled(missing.map(id => misskeyApi('notes/show', { noteId: id })));
	if (generation !== channelGeneration) return;
	for (const [index, result] of notes.entries()) {
		const id = missing[index];
		if (result.status === 'fulfilled' && pinnedNoteIds.value.includes(id)) setPinnedNote(result.value);
	}
}

function pinnedNoteSummary(id: string): string {
	const note = pinnedNotes.value.get(id);
	if (note == null) return i18n.ts.loading;
	if (note.text != null) return note.text.replace(/\s+/g, ' ').trim();
	if ((note.files?.length ?? 0) > 0) return i18n.ts.withFiles;
	if (note.poll != null) return i18n.ts.poll;
	return i18n.ts.renote;
}

function removePinnedNote(id: string) {
	pinnedNoteIds.value = pinnedNoteIds.value.filter(x => x !== id);
}

async function save() {
	if (saving.value || !validContent.value || !active || !pageActive.value) return;
	const channelId = editingChannelId.value;
	const propChannelId = props.channelId;
	const generation = channelGeneration;
	pendingAction.value = 'save';
	actionStatus.value = null;
	const submitted = getDraft();
	const { pinnedNoteIds: pins, ...params } = submitted;

	try {
		if (channelId != null) {
			const updated = await os.apiWithDialog('channels/update', {
				...params,
				channelId,
				listingType: canSetAdmission.value && params.listingType !== channel.value?.listingType ? params.listingType : undefined,
				admissionPrice: canSetAdmission.value && params.admissionPrice !== channel.value?.admissionPrice ? params.admissionPrice : undefined,
				...(channel.value?.canRead && !deepEqual(pins, channel.value.pinnedNoteIds) ? { pinnedNoteIds: pins } : {}),
			});
			if (propChannelId !== props.channelId) return;
			if (generation !== channelGeneration || !active || !pageActive.value) {
				channel.value = updated;
				return;
			}
			const changed = applySavedChannel(updated, submitted);
			actionStatus.value = changed ? null : 'saved';
			os.success(i18n.ts.saved);
		} else {
			const created = await os.apiWithDialog('channels/create', params);
			if (propChannelId !== props.channelId) return;
			// 创建结果保留为后续更新目标，稍后草稿不能再次创建频道。
			if (generation !== channelGeneration || !active || !pageActive.value) {
				channel.value = created;
				return;
			}
			// 创建接口不接收置顶 ID，留在当前稿中由后续保存提交。
			const changed = applySavedChannel(created, { ...submitted, pinnedNoteIds: [] });
			os.success(i18n.ts.saved);
			if (changed) return;
			router.push('/channels/:channelId', {
				params: {
					channelId: created.id,
				},
			});
		}
	} catch {
		// apiWithDialog displays the failure; preserve the user's edits for retry.
		if (generation === channelGeneration && propChannelId === props.channelId && active && pageActive.value) actionStatus.value = 'error';
	} finally {
		pendingAction.value = null;
	}
}

async function archive() {
	if (editingChannelId.value == null || saving.value || !active || !pageActive.value) return;
	const channelId = editingChannelId.value;
	const generation = channelGeneration;
	const isArchived = !channel.value?.isArchived;

	const { canceled } = await os.confirm({
		type: isArchived ? 'warning' : 'question',
		title: isArchived ? i18n.tsx.channelArchiveConfirmTitle({ name: name.value }) : i18n.ts.unarchive,
		text: isArchived ? i18n.ts.channelArchiveConfirmDescription : name.value,
		okText: isArchived ? i18n.ts.archive : i18n.ts.unarchive,
	});
	if (canceled) return;

	if (saving.value || generation !== channelGeneration || channelId !== editingChannelId.value || !active || !pageActive.value) return;
	pendingAction.value = 'archive';
	actionStatus.value = null;
	try {
		const updated = await os.apiWithDialog('channels/update', {
			channelId,
			isArchived,
		});
		if (channelId !== editingChannelId.value) return;
		if (generation !== channelGeneration || !active || !pageActive.value) {
			channel.value = updated;
			return;
		}
		channel.value = updated;
		actionStatus.value = isArchived ? 'archived' : 'saved';
		if (isArchived) {
			os.toast(i18n.ts.archived, 'success');
		} else {
			os.success(i18n.ts.saved);
		}
		const savedDraft = {
			name: updated.name, listingType: updated.listingType, admissionPrice: updated.admissionPrice, description: updated.description, bannerId: updated.bannerId,
			color: updated.color ?? defaultAccent(), isSensitive: updated.isSensitive,
			allowRenoteToExternal: updated.allowRenoteToExternal, pinnedNoteIds: updated.pinnedNoteIds,
		};
		if (deepEqual(getDraft(), savedDraft)) router.push('/channels/:channelId', { params: { channelId: updated.id } });
	} catch {
		// apiWithDialog displays the failure.
		if (generation === channelGeneration && channelId === editingChannelId.value && active && pageActive.value) actionStatus.value = 'error';
	} finally {
		pendingAction.value = null;
	}
}

function setBannerImage(evt: PointerEvent) {
	const generation = channelGeneration;
	selectFile({
		anchorElement: evt.currentTarget ?? evt.target,
		multiple: false,
	}).then(file => {
		if (!file || generation !== channelGeneration || !active || !pageActive.value) return;
		bannerId.value = file.id;
		bannerUrl.value = file.url;
	});
}

function removeBannerImage() {
	bannerId.value = null;
	bannerUrl.value = null;
}

definePage(() => ({
	title: editingChannelId.value ? i18n.ts._channel.edit : i18n.ts._channel.create,
	icon: navigationIcons.channels,
}));
</script>

<style lang="scss" module>
.description :global(textarea) {
	min-height: calc(3em + 26px);
	height: calc(3em + 26px);
	line-height: 1.5;
	resize: none;
}

.actionStatus {
	display: flex;
	align-items: center;
	gap: 6px;
	color: var(--MI_THEME-accent);
}

.actionError {
	color: var(--MI_THEME-error);
}

.pinnedNote {
	position: relative;
	display: flex;
	align-items: center;
	gap: 4px;
	min-width: 0;
	padding: 6px 0;
	color: var(--MI_THEME-navFg);
}

.pinnedNoteBody {
	flex: 1;
	min-width: 0;
}

.pinnedNoteTitle {
	display: flex;
	align-items: center;
	gap: 8px;
	min-width: 0;
	font-size: .9em;
}

.pinnedNoteAuthor {
	min-width: 0;
	overflow: hidden;
	text-overflow: ellipsis;
	white-space: nowrap;
	font-weight: 700;
}

.pinnedNoteTime {
	flex-shrink: 0;
	color: var(--MI_THEME-fgTransparentWeak);
	font-size: .9em;
}

.pinnedNoteText {
	overflow: hidden;
	text-overflow: ellipsis;
	white-space: nowrap;
	color: var(--MI_THEME-fgTransparentWeak);
	font-size: .9em;
}

.pinnedNoteRemove {
	flex-shrink: 0;
	width: 32px;
	height: 32px;
	color: #ff2a2a;
	opacity: 0.8;
}

.pinnedNoteHandle {
	cursor: move;
	flex-shrink: 0;
	width: 32px;
	height: 32px;
	margin-left: 8px;
	color: var(--MI_THEME-fgTransparentWeak);
}
</style>

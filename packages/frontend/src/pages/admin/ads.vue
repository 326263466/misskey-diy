<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<PageWithHeader contentCard paginationFooter>
	<div ref="pageContainer" class="_pageBody">
		<div class="_adminToolbar _adminListFilters" role="group" :aria-label="i18n.ts._adminMenu.ads">
			<MkSelect v-model="filterType" :items="filterTypeDef" class="_adminToolbarField">
				<template #label>{{ i18n.ts.state }}</template>
			</MkSelect>
			<div ref="editorActions" class="_adminToolbarActions">
				<MkButton v-if="iAmAdmin" small :disabled="editingAd != null || adSettingsOpen || saving || savingAdSettings" @click="openAdSettings"><i class="ti ti-settings" aria-hidden="true"></i> {{ i18n.ts._ad.adsSettings }}</MkButton>
				<MkButton small primary :disabled="editingAd != null || adSettingsOpen || saving" @click="add"><i class="ti ti-plus" aria-hidden="true"></i> {{ i18n.ts.add }}</MkButton>
			</div>
		</div>
		<div class="_adminPanel">
			<MkPagination v-slot="{ items }" :paginator="paginator" pageEmpty inPageFooter>
				<MkAdminTable :columns="tableColumns">
					<tr v-for="ad in items" :key="ad.id" :class="$style.adRow" @click="openFromRow(ad, $event)">
						<td class="_adminTableMain" :class="$style.adCell">
							<div class="_adminTableIdentity">
								<img v-if="ad.imageUrl" :src="ad.imageUrl" alt="" loading="lazy" decoding="async" draggable="false" :class="$style.thumbnail"/>
								<span v-else :class="[$style.thumbnail, $style.thumbnailEmpty]"><i class="ti ti-ad" aria-hidden="true"></i></span>
								<span class="_selectable _adminTableText">{{ ad.url || i18n.ts.draft }}</span>
							</div>
						</td>
						<td><span class="_adminTableText">{{ ad.memo || '-' }}</span></td>
						<td :class="$style.shape">
							{{ ad.place === 'square' ? i18n.ts._ad.placeSquare : ad.place === 'horizontal' ? i18n.ts._ad.placeHorizontal : i18n.ts._ad.placeHorizontalBig }}
						</td>
						<td>{{ ad.isSensitive ? i18n.ts.yes : i18n.ts.no }}</td>
						<td class="_adminTableNumber">{{ ad.ratio }}</td>
						<td class="_adminTableDate"><MkTime :key="ad.startsAt" :time="ad.startsAt" mode="absolute"/></td>
						<td class="_adminTableDate"><MkTime :key="ad.expiresAt" :time="ad.expiresAt" mode="absolute"/></td>
						<td>{{ daysOfWeek.filter((_, index) => (ad.dayOfWeek & (1 << index)) !== 0).join(', ') || i18n.ts.none }}</td>
						<td class="_adminTableActions">
							<div class="_adminTableTools">
								<button type="button" class="_button _textButton" :disabled="saving" @click="openEditor(ad, $event)">{{ i18n.ts.edit }}</button>
								<button type="button" class="_button _textButton" :class="$style.dangerAction" :disabled="saving" @click="remove(ad)">{{ i18n.ts.delete }}</button>
							</div>
						</td>
					</tr>
				</MkAdminTable>
			</MkPagination>
		</div>
	</div>
</PageWithHeader>
<Teleport to="#misskey-popups" defer>
	<MkModalWindow
		v-if="editingAd"
		ref="editorWindow"
		:width="720"
		:closeOnBackdrop="false"
		:withCloseButton="!saving"
		headerIcon="ti ti-ad"
		role="dialog"
		tabindex="-1"
		aria-modal="true"
		:aria-label="(!editingAd.id ? i18n.ts.create : i18n.ts.edit) + ' · ' + i18n.ts.ads"
		@close="closeEditor"
		@esc="closeEditor"
		@closed="onEditorClosed"
	>
		<template #header>{{ (!editingAd.id ? i18n.ts.create : i18n.ts.edit) + ' · ' + i18n.ts.ads }}</template>
		<div class="_gaps_m">
				<MkAd v-if="editingAd.url" :key="editingAd.id" :specify="editingAd"/>

				<MkInput v-model="editingAd.url" type="url" :disabled="saving">
					<template #label>URL</template>
				</MkInput>

				<MkInput v-model="editingAd.imageUrl" type="url" :disabled="saving">
					<template #label>{{ i18n.ts.imageUrl }}</template>
				</MkInput>

				<MkRadios
					v-model="editingAd.place"
					:options="[
						{ value: 'square', label: i18n.ts._ad.placeSquare, disabled: saving },
						{ value: 'horizontal', label: i18n.ts._ad.placeHorizontal, disabled: saving },
						{ value: 'horizontal-big', label: i18n.ts._ad.placeHorizontalBig, disabled: saving },
					]"
				>
					<template #label>{{ i18n.ts._ad.shape }}</template>
				</MkRadios>

				<FormSplit>
					<MkInput v-model="editingAd.ratio" type="number" :disabled="saving">
						<template #label>{{ i18n.ts.ratio }}</template>
					</MkInput>
					<MkInput v-model="editingAd.startsAt" type="datetime-local" :disabled="saving">
						<template #label>{{ i18n.ts.startingperiod }}</template>
					</MkInput>
					<MkInput v-model="editingAd.expiresAt" type="datetime-local" :disabled="saving">
						<template #label>{{ i18n.ts.expiration }}</template>
					</MkInput>
				</FormSplit>

				<MkSwitch v-model="editingAd.isSensitive" :disabled="saving">
					<template #label>{{ i18n.ts.sensitive }}</template>
				</MkSwitch>

				<FormSlot>
					<template #label>{{ i18n.ts._ad.schedule }}</template>
					<template #caption>{{ i18n.ts._ad.timezoneinfo }}</template>
					<div :class="$style.weekdays" role="group" :aria-label="i18n.ts._ad.schedule">
						<button
							v-for="(day, index) in daysOfWeek"
							:key="index"
							type="button"
							class="_button"
							:class="[$style.weekdayButton, { [$style.weekdayActive]: (editingAd.dayOfWeek & (1 << index)) !== 0 }]"
							:aria-pressed="(editingAd.dayOfWeek & (1 << index)) !== 0"
							:disabled="saving"
							@click="toggleDayOfWeek(editingAd, index)"
						>
							{{ day }}
						</button>
					</div>
				</FormSlot>

				<MkTextarea v-model="editingAd.memo" :disabled="saving">
					<template #label>{{ i18n.ts.memo }}</template>
				</MkTextarea>
		</div>
		<template #footer>
			<MkAdminDialogFooter :busy="saving" :submitLabel="!editingAd.id ? i18n.ts.create : i18n.ts.save" @cancel="closeEditor" @save="save(editingAd)"/>
		</template>
	</MkModalWindow>
	<MkModalWindow
		v-if="adSettingsOpen"
		ref="adSettingsWindow"
		:width="520"
		:closeOnBackdrop="false"
		:withCloseButton="!savingAdSettings"
		headerIcon="ti ti-settings"
		role="dialog"
		tabindex="-1"
		aria-modal="true"
		:aria-label="i18n.ts._ad.adsSettings"
		@close="closeAdSettings"
		@esc="closeAdSettings"
		@closed="onAdSettingsClosed"
	>
		<template #header>{{ i18n.ts._ad.adsSettings }}</template>
		<div class="_gaps_s">
				<MkInput v-model="notesPerOneAd" :min="0" type="number" :disabled="savingAdSettings">
					<template #label>{{ i18n.ts._ad.notesPerOneAd }}</template>
					<template #caption>{{ i18n.ts._ad.setZeroToDisable }}</template>
				</MkInput>

				<MkInfo v-if="notesPerOneAd > 0 && notesPerOneAd < 20" :warn="true">
					{{ i18n.ts._ad.adsTooClose }}
				</MkInfo>
		</div>
		<template #footer>
			<MkAdminDialogFooter :busy="savingAdSettings" :submitLabel="i18n.ts.save" @cancel="closeAdSettings" @save="saveAdSettings"/>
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
import MkTextarea from '@/components/MkTextarea.vue';
import MkRadios from '@/components/MkRadios.vue';
import FormSlot from '@/components/form/slot.vue';
import MkSelect from '@/components/MkSelect.vue';
import MkInfo from '@/components/MkInfo.vue';
import FormSplit from '@/components/form/split.vue';
import MkSwitch from '@/components/MkSwitch.vue';
import * as os from '@/os.js';
import { misskeyApi } from '@/utility/misskey-api.js';
import { iAmAdmin } from '@/i.js';
import { i18n } from '@/i18n.js';
import { definePage } from '@/page.js';
import { fetchInstance } from '@/instance.js';
import { useMkSelect } from '@/composables/use-mkselect.js';

import { DI } from '@/di.js';
import { PagedPaginator } from '@/utility/paged-paginator.js';
import { formatDateTimeString } from '@/utility/format-time-string.js';

const tableColumns = [
	{ label: i18n.ts.ads },
	{ label: i18n.ts.memo },
	{ label: i18n.ts._ad.shape },
	{ label: i18n.ts.sensitive },
	{ label: i18n.ts.ratio, labelClassName: '_adminTableNumber' },
	{ label: i18n.ts._adminTable.startsAt, labelClassName: '_adminTableDate' },
	{ label: i18n.ts._adminTable.endsAt, labelClassName: '_adminTableDate' },
	{ label: i18n.ts._ad.schedule },
	{ label: i18n.ts.operations, labelClassName: '_adminTableActions' },
];

type Ad = Misskey.entities.Ad & {
	place: 'square' | 'horizontal' | 'horizontal-big';
};

const pageActive = inject(DI.pageActive, ref(true));
const componentActive = ref(true);
const saving = ref(false);
let disposed = false;
let editorRevision = 0;

const editingAd = ref<Ad | null>(null);
const originalAd = ref<Misskey.entities.Ad | null>(null);
const editorWindow = useTemplateRef('editorWindow');
const adSettingsOpen = ref(false);
const savingAdSettings = ref(false);
const notesPerOneAd = ref(0);
const adSettingsWindow = useTemplateRef('adSettingsWindow');
const editorActions = useTemplateRef('editorActions');
const pageContainer = useTemplateRef('pageContainer');
let editorFocusTarget: HTMLElement | null = null;

function openFromRow(ad: Misskey.entities.Ad, event: MouseEvent) {
	if (!(event.target instanceof Element) || event.target.closest('a, button, input, textarea, select') || window.getSelection()?.isCollapsed === false) return;
	openEditor(ad, event);
	if (event.currentTarget instanceof HTMLElement) editorFocusTarget = event.currentTarget.querySelector('button');
}

function openEditor(ad: Misskey.entities.Ad, event?: MouseEvent) {
	if (disposed || saving.value || !pageActive.value || !componentActive.value) return;
	editorRevision++;
	editorFocusTarget = event?.currentTarget instanceof HTMLElement ? event.currentTarget : window.document.activeElement instanceof HTMLElement ? window.document.activeElement : null;
	originalAd.value = ad;
	editingAd.value = toEditableAd(ad);
}

function onEditorClosed() {
	editorRevision++;
	editingAd.value = null;
	originalAd.value = null;
	const target = editorFocusTarget;
	editorFocusTarget = null;
	if (!target || !pageActive.value || !componentActive.value) return;
	nextTick(() => {
		if (!pageActive.value || !componentActive.value) return;
		if (target.isConnected && target.matches('button:enabled')) {
			target.focus({ preventScroll: true });
		} else {
			const fallback = editorActions.value?.querySelector<HTMLButtonElement>('button:enabled')
				?? pageContainer.value?.querySelector<HTMLElement>('button:enabled, [role="button"][tabindex="0"]:not([aria-disabled="true"])');
			fallback?.focus();
		}
	});
}

function closeEditor() {
	if (!saving.value) editorWindow.value?.close();
}

function dismissEditor() {
	editorRevision++;
	editorFocusTarget = null;
	editingAd.value = null;
	originalAd.value = null;
	adSettingsOpen.value = false;
}

async function openAdSettings() {
	if (disposed || saving.value || savingAdSettings.value || adSettingsOpen.value || editingAd.value != null || !pageActive.value || !componentActive.value) return;
	savingAdSettings.value = true;
	try {
		const meta = await misskeyApi('admin/meta');
		if (disposed || !pageActive.value || !componentActive.value) return;
		notesPerOneAd.value = meta.notesPerOneAd;
		adSettingsOpen.value = true;
	} finally {
		savingAdSettings.value = false;
	}
}

function closeAdSettings() {
	if (!savingAdSettings.value) adSettingsWindow.value?.close();
}

function onAdSettingsClosed() {
	adSettingsOpen.value = false;
}

async function saveAdSettings() {
	if (savingAdSettings.value || disposed || !pageActive.value || !componentActive.value) return;
	savingAdSettings.value = true;
	try {
		await os.apiWithDialog('admin/update-meta', {
			notesPerOneAd: Number(notesPerOneAd.value) || 0,
		});
		void fetchInstance(true).catch(() => {});
		os.toast(i18n.ts.saved, 'success');
		if (!disposed && pageActive.value && componentActive.value) {
			adSettingsWindow.value?.close();
		}
	} catch { /* 失败提示由 apiWithDialog 处理 */ } finally {
		savingAdSettings.value = false;
	}
}

watch(pageActive, value => {
	if (!value) dismissEditor();
}, { flush: 'sync' });
onActivated(() => { componentActive.value = true; });
onDeactivated(() => {
	componentActive.value = false;
	dismissEditor();
});

const daysOfWeek: string[] = [i18n.ts._weekday.sunday, i18n.ts._weekday.monday, i18n.ts._weekday.tuesday, i18n.ts._weekday.wednesday, i18n.ts._weekday.thursday, i18n.ts._weekday.friday, i18n.ts._weekday.saturday];
const {
	model: filterType,
	def: filterTypeDef,
} = useMkSelect({
	items: [
		{ label: i18n.ts.all, value: 'all' },
		{ label: i18n.ts._ad.publishing, value: 'publishing' },
		{ label: i18n.ts._ad.notPublishing, value: 'expired' },
	],
	initialValue: 'all',
});
const publishing = computed(() => filterType.value === 'all' ? null : filterType.value === 'publishing');
const paginator = markRaw(new PagedPaginator('admin/ad/list', {
	computedParams: computed(() => ({ publishing: publishing.value })),
}));

watch(filterType, dismissEditor);
onBeforeUnmount(() => { disposed = true; dismissEditor(); });

function toEditableAd(ad: Misskey.entities.Ad): Ad {
	return {
		...(ad as Ad),
		expiresAt: formatDateTimeString(new Date(ad.expiresAt), 'yyyy-MM-ddTHH:mm'),
		startsAt: formatDateTimeString(new Date(ad.startsAt), 'yyyy-MM-ddTHH:mm'),
	};
}

function toTimestamp(value: string, original?: string): number {
	// 未修改日期时保留秒和毫秒，避免只编辑其他字段也改变投放时间。
	return original != null && value === formatDateTimeString(new Date(original), 'yyyy-MM-ddTHH:mm')
		? new Date(original).getTime()
		: new Date(value).getTime();
}

function toggleDayOfWeek(ad: Misskey.entities.Ad, index: number) {
	ad.dayOfWeek ^= 1 << index;
}

function add() {
	if (editingAd.value != null) return;
	openEditor({
		id: '',
		memo: '',
		place: 'square',
		priority: 'middle',
		ratio: 1,
		url: '',
		imageUrl: '',
		expiresAt: new Date().toISOString(),
		startsAt: new Date().toISOString(),
		dayOfWeek: 0,
		isSensitive: false,
	});
}

function isCurrentEditor(ad: Ad, revision: number) {
	return !disposed && pageActive.value && componentActive.value && editorRevision === revision && editingAd.value === ad;
}

// 失败提示由 apiWithDialog 处理
async function save(ad: Ad) {
	const revision = editorRevision;
	if (saving.value || !isCurrentEditor(ad, revision)) return;
	saving.value = true;
	try {
		const data = {
			...ad,
			expiresAt: toTimestamp(ad.expiresAt, originalAd.value?.expiresAt),
			startsAt: toTimestamp(ad.startsAt, originalAd.value?.startsAt),
		};
		if (ad.id === '') await os.apiWithDialog('admin/ad/create', data);
		else await os.apiWithDialog('admin/ad/update', data);
		void fetchInstance(true).catch(() => {});
		if (!disposed && pageActive.value && componentActive.value) void paginator.reload();
		if (!isCurrentEditor(ad, revision)) return;
		editorWindow.value?.close();
	} catch { /* 保留编辑器，错误由 API 弹窗显示。 */ } finally {
		saving.value = false;
	}
}

async function remove(ad: Misskey.entities.Ad) {
	const revision = editorRevision;
	const isCurrent = () => !disposed && componentActive.value && pageActive.value && editorRevision === revision;
	if (saving.value || !isCurrent()) return;
	saving.value = true;
	try {
		const { canceled } = await os.confirm({
			admin: true,
			type: 'warning',
			text: i18n.tsx.deleteAreYouSure({ x: ad.url }),
		});
		if (canceled || !isCurrent()) return;
		if (ad.id !== '') {
			await os.apiWithDialog('admin/ad/delete', { id: ad.id });
			void fetchInstance(true).catch(() => {});
			if (!disposed) void paginator.reload();
			if (!isCurrent()) return;
		}
		if (editingAd.value === ad) editorWindow.value?.close();
	} catch { /* 保留编辑器，错误由 API 弹窗显示。 */ } finally {
		saving.value = false;
	}
}

definePage(() => ({
	title: i18n.ts._adminMenu.ads,
	icon: 'ti ti-ad',
}));
</script>

<style lang="scss" module>
.thumbnail {
	display: block;
	flex: 0 0 auto;
	width: 96px;
	height: 48px;
	border-radius: 0;
	background: var(--MI_THEME-bg);
	object-fit: contain;
}

.thumbnailEmpty {
	display: grid;
	place-items: center;
	color: var(--MI_THEME-fgTransparentWeak);
	font-size: 1.4em;
}

.adCell {
	min-width: 220px;
	max-width: 320px;
}

.adRow {
	cursor: pointer;
}

.dangerAction {
	color: var(--MI_THEME-error);
}

.shape {
	white-space: nowrap;
}

.weekdays {
	display: flex;
	flex-wrap: wrap;
	gap: 8px;
}

.weekdayButton {
	min-width: 56px;
	padding: 6px 12px;
	border: 1px solid var(--admin-border, var(--MI_THEME-divider));
	border-radius: var(--admin-radius, 4px);
	background: var(--admin-surface, var(--MI_THEME-panel));
	color: var(--MI_THEME-fg);
	font-size: 0.9em;
	transition: border-color 0.15s ease, background-color 0.15s ease, color 0.15s ease;

	&:hover:not(:disabled) {
		border-color: var(--MI_THEME-accent);
	}
}

.weekdayActive {
	border-color: var(--MI_THEME-accent);
	background: var(--MI_THEME-accentedBg);
	color: var(--MI_THEME-accent);
	font-weight: 600;
}
</style>

<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<PageWithHeader contentCard paginationFooter>
	<template #header-actions>
		<div class="_adminToolbar _adminHeaderToolbar">
			<MkSelect v-model="filterType" :items="filterTypeDef" class="_adminToolbarField">
				<template #label>{{ i18n.ts.state }}</template>
			</MkSelect>
			<div ref="editorActions" class="_adminToolbarActions">
				<MkButton small :disabled="editingAd != null || saving" @click="add"><i class="ti ti-plus" aria-hidden="true"></i> {{ i18n.ts.add }}</MkButton>
			</div>
		</div>
	</template>
	<div ref="pageContainer" class="_pageBody">
		<div class="_adminPanel">
			<MkPagination v-slot="{ items }" :paginator="paginator" pageEmpty inPageFooter>
				<div class="_adminTableContainer">
					<table class="_adminTable">
						<thead>
							<tr>
								<th scope="col">{{ i18n.ts.ads }}</th>
								<th scope="col">{{ i18n.ts.memo }}</th>
								<th scope="col">{{ i18n.ts._ad.shape }}</th>
								<th scope="col">{{ i18n.ts.sensitive }}</th>
								<th scope="col" class="_adminTableNumber">{{ i18n.ts.ratio }}</th>
								<th scope="col" class="_adminTableDate">{{ i18n.ts._adminTable.startsAt }}</th>
								<th scope="col" class="_adminTableDate">{{ i18n.ts._adminTable.endsAt }}</th>
								<th scope="col">{{ i18n.ts._ad.schedule }}</th>
								<th scope="col" class="_adminTableActions">{{ i18n.ts.operations }}</th>
							</tr>
						</thead>
						<tbody>
							<tr v-for="ad in items" :key="ad.id" :class="$style.adRow" @click="openFromRow(ad, $event)">
								<td class="_adminTableMain" :class="$style.adCell">
									<div class="_adminTableIdentity">
										<img v-if="ad.imageUrl" :src="ad.imageUrl" alt="" loading="lazy" decoding="async" draggable="false" :class="$style.thumbnail"/>
										<span v-else :class="[$style.thumbnail, $style.thumbnailEmpty]"><i class="ti ti-ad" aria-hidden="true"></i></span>
										<span class="_selectable _adminTableText" :title="ad.url">{{ ad.url || i18n.ts.draft }}</span>
									</div>
								</td>
								<td><span class="_adminTableText" :title="ad.memo">{{ ad.memo || '-' }}</span></td>
								<td :class="$style.shape">
									{{ ad.place === 'square' ? i18n.ts._ad.placeSquare : ad.place === 'horizontal' ? i18n.ts._ad.placeHorizontal : i18n.ts._ad.placeHorizontalBig }}
								</td>
								<td>{{ ad.isSensitive ? i18n.ts.yes : i18n.ts.no }}</td>
								<td class="_adminTableNumber">{{ ad.ratio }}</td>
								<td class="_adminTableDate"><MkTime :key="ad.startsAt" :time="ad.startsAt" mode="absolute"/></td>
								<td class="_adminTableDate"><MkTime :key="ad.expiresAt" :time="ad.expiresAt" mode="absolute"/></td>
								<td>{{ daysOfWeek.filter((_, index) => (ad.dayOfWeek & (1 << index)) !== 0).join(', ') || i18n.ts.none }}</td>
								<td class="_adminTableActions">
									<button type="button" class="_button _textButton" @click="openEditor(ad, $event)">
										 {{ i18n.ts.edit }}
									</button>
								</td>
							</tr>
						</tbody>
					</table>
				</div>
			</MkPagination>
		</div>
	</div>
</PageWithHeader>
<Teleport to="#misskey-popups" defer>
	<MkModalWindow
		v-if="editingAd"
		ref="editorWindow"
		:class="$style.editorWindow"
		:width="680"
		:height="700"
		autoHeight
		:closeOnBackdrop="false"
		:withCloseButton="!saving"
		headerIcon="ti ti-ad"
		role="dialog"
		tabindex="-1"
		aria-modal="true"
		:aria-label="i18n.ts.edit"
		@close="closeEditor"
		@esc="closeEditor"
		@closed="onEditorClosed"
	>
		<template #header>{{ i18n.ts.edit }} · {{ i18n.ts.ads }}</template>
		<div :class="$style.editor">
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

				<MkFolder>
					<template #label>{{ i18n.ts._ad.schedule }}</template>
					<div class="_gaps_s">
						<div>{{ i18n.ts._ad.timezoneinfo }}</div>
						<MkSwitch
							v-for="(day, index) in daysOfWeek" :key="index"
							:modelValue="(editingAd.dayOfWeek & (1 << index)) !== 0"
							:disabled="saving"
							@update:modelValue="toggleDayOfWeek(editingAd, index)"
						>{{ day }}</MkSwitch>
					</div>
				</MkFolder>

				<MkTextarea v-model="editingAd.memo" :disabled="saving">
					<template #label>{{ i18n.ts.memo }}</template>
				</MkTextarea>

				<div class="_buttons">
					<MkButton inline primary :wait="saving" :disabled="saving" @click="save(editingAd)">
						<i class="ti ti-device-floppy"></i> {{ i18n.ts.save }}
					</MkButton>
					<MkButton inline danger :disabled="saving" @click="remove(editingAd)">
						<i class="ti ti-trash"></i> {{ i18n.ts.delete }}
					</MkButton>
				</div>
			</div>
		</div>
	</MkModalWindow>
</Teleport>
</template>

<script lang="ts" setup>
import { ref, computed, markRaw, watch, onBeforeUnmount, onActivated, onDeactivated, inject, nextTick, useTemplateRef } from 'vue';
import * as Misskey from 'misskey-js';
import MkButton from '@/components/MkButton.vue';
import MkModalWindow from '@/components/MkModalWindow.vue';
import MkPagination from '@/components/MkPagination.vue';
import MkInput from '@/components/MkInput.vue';
import MkTextarea from '@/components/MkTextarea.vue';
import MkRadios from '@/components/MkRadios.vue';
import MkFolder from '@/components/MkFolder.vue';
import MkSelect from '@/components/MkSelect.vue';
import FormSplit from '@/components/form/split.vue';
import MkSwitch from '@/components/MkSwitch.vue';
import * as os from '@/os.js';
import { i18n } from '@/i18n.js';
import { definePage } from '@/page.js';
import { fetchInstance } from '@/instance.js';
import { useMkSelect } from '@/composables/use-mkselect.js';

import { DI } from '@/di.js';
import { PagedPaginator } from '@/utility/paged-paginator.js';
import { formatDateTimeString } from '@/utility/format-time-string.js';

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
	editingAd.value = null;
	originalAd.value = null;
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
		os.toast(i18n.ts.saved, 'success');
		editorWindow.value?.close();
	} catch { /* 保留编辑器，错误由 API 弹窗显示。 */ } finally {
		saving.value = false;
	}
}

async function remove(ad: Ad) {
	const revision = editorRevision;
	if (saving.value || !isCurrentEditor(ad, revision)) return;
	const { canceled } = await os.confirm({
		type: 'warning',
		text: i18n.tsx.deleteAreYouSure({ x: ad.url }),
	});
	if (canceled || saving.value || !isCurrentEditor(ad, revision)) return;
	if (ad.id === '') {
		editorWindow.value?.close();
		return;
	}
	saving.value = true;
	try {
		await os.apiWithDialog('admin/ad/delete', { id: ad.id });
		void fetchInstance(true).catch(() => {});
		if (!disposed && pageActive.value && componentActive.value) void paginator.reload();
		if (!isCurrentEditor(ad, revision)) return;
		os.toast(i18n.ts.deleteSucceeded, 'success');
		editorWindow.value?.close();
	} catch { /* 保留编辑器，错误由 API 弹窗显示。 */ } finally {
		saving.value = false;
	}
}

definePage(() => ({
	title: i18n.ts.ads,
	icon: 'ti ti-ad',
}));
</script>

<style lang="scss" module>
@use './table.scss' as admin-table;

.editorWindow {
	@include admin-table.surface;
}

.editor {
	padding: var(--MI-cardPadding);
}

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

.shape {
	white-space: nowrap;
}
</style>

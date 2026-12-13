<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<SearchMarker markerId="serverRules" :keywords="['rules']">
	<div class="_gaps">
		<div class="_adminToolbar">
			<p :class="$style.description"><SearchText>{{ i18n.ts._serverRules.description }}</SearchText></p>
			<div class="_adminToolbarActions">
				<MkButton small primary :disabled="saving" @click="openAdd"><i class="ti ti-plus" aria-hidden="true"></i> {{ i18n.ts.add }}</MkButton>
			</div>
		</div>
		<div class="_adminPanel">
			<MkAdminTable :columns="tableColumns" :empty="serverRules.length === 0">
				<tr v-for="(rule, index) in serverRules" :key="`${index}-${rule}`">
					<td class="_adminTableNumber" :class="$style.indexCell">{{ index + 1 }}</td>
					<td class="_adminTableMain" :class="$style.ruleCell">{{ rule }}</td>
					<td class="_adminTableActions">
						<div class="_adminTableTools">
							<button type="button" class="_button _textButton" :disabled="saving || index === 0" :aria-label="`${index + 1} ↑`" @click="move(index, -1)"><i class="ti ti-arrow-up" aria-hidden="true"></i></button>
							<button type="button" class="_button _textButton" :disabled="saving || index === serverRules.length - 1" :aria-label="`${index + 1} ↓`" @click="move(index, 1)"><i class="ti ti-arrow-down" aria-hidden="true"></i></button>
							<button type="button" class="_button _textButton" :disabled="saving" @click="openEdit(index)">{{ i18n.ts.edit }}</button>
							<button type="button" class="_button _textButton" :class="$style.dangerAction" :disabled="saving" @click="remove(index)">{{ i18n.ts.delete }}</button>
						</div>
					</td>
				</tr>
			</MkAdminTable>
		</div>
	</div>
</SearchMarker>
<Teleport to="#misskey-popups" defer>
	<MkModalWindow
		v-if="editorOpen"
		ref="editorWindow"
		:width="520"
		:closeOnBackdrop="false"
		:withCloseButton="!saving"
		headerIcon="ti ti-gavel"
		role="dialog"
		tabindex="-1"
		aria-modal="true"
		:aria-label="(editingIndex === null ? i18n.ts.create : i18n.ts.edit) + ' · ' + i18n.ts.serverRules"
		@close="closeEditor"
		@esc="closeEditor"
		@closed="onEditorClosed"
	>
		<template #header>{{ (editingIndex === null ? i18n.ts.create : i18n.ts.edit) + ' · ' + i18n.ts.serverRules }}</template>
		<MkTextarea v-model="draftText" :disabled="saving" :placeholder="i18n.ts.serverRules" :aria-label="i18n.ts.serverRules" autofocus/>
		<template #footer>
			<MkAdminDialogFooter :busy="saving" :disabled="draftText.trim() === ''" :submitLabel="editingIndex === null ? i18n.ts.create : i18n.ts.save" @cancel="closeEditor" @save="submitEditor"/>
		</template>
	</MkModalWindow>
</Teleport>
</template>

<script lang="ts" setup>
import { ref, useTemplateRef } from 'vue';
import * as os from '@/os.js';
import { fetchInstance, instance } from '@/instance.js';
import { i18n } from '@/i18n.js';
import MkAdminTable from '@/components/MkAdminTable.vue';
import MkAdminDialogFooter from '@/components/MkAdminDialogFooter.vue';
import MkButton from '@/components/MkButton.vue';
import MkModalWindow from '@/components/MkModalWindow.vue';
import MkTextarea from '@/components/MkTextarea.vue';

const tableColumns = [
	{ label: '#', labelClassName: '_adminTableNumber' },
	{ label: i18n.ts.serverRules },
	{ label: i18n.ts.operations, labelClassName: '_adminTableActions' },
];

const serverRules = ref<string[]>([...instance.serverRules]);
const saving = ref(false);
const editorOpen = ref(false);
const editingIndex = ref<number | null>(null);
const draftText = ref('');
const editorWindow = useTemplateRef('editorWindow');

async function persist(nextRules: string[]): Promise<boolean> {
	if (saving.value) return false;
	saving.value = true;
	try {
		await os.apiWithDialog('admin/update-meta', {
			serverRules: nextRules,
		});
		serverRules.value = nextRules;
		os.toast(i18n.ts.saved, 'success');
		void fetchInstance(true).catch(() => {});
		return true;
	} catch {
		return false;
	} finally {
		saving.value = false;
	}
}

function openAdd() {
	if (saving.value) return;
	editingIndex.value = null;
	draftText.value = '';
	editorOpen.value = true;
}

function openEdit(index: number) {
	if (saving.value) return;
	editingIndex.value = index;
	draftText.value = serverRules.value[index] ?? '';
	editorOpen.value = true;
}

function closeEditor() {
	if (!saving.value) editorWindow.value?.close();
}

function onEditorClosed() {
	editorOpen.value = false;
	editingIndex.value = null;
	draftText.value = '';
}

async function submitEditor() {
	const text = draftText.value.trim();
	if (text === '') return;
	const nextRules = [...serverRules.value];
	if (editingIndex.value === null) {
		nextRules.push(text);
	} else {
		nextRules[editingIndex.value] = text;
	}
	if (await persist(nextRules)) {
		editorWindow.value?.close();
	}
}

async function move(index: number, delta: -1 | 1) {
	const target = index + delta;
	if (target < 0 || target >= serverRules.value.length) return;
	const nextRules = [...serverRules.value];
	[nextRules[index], nextRules[target]] = [nextRules[target], nextRules[index]];
	await persist(nextRules);
}

async function remove(index: number) {
	const rule = serverRules.value[index];
	if (rule == null) return;
	const { canceled } = await os.confirm({
		admin: true,
		type: 'warning',
		text: i18n.tsx.deleteAreYouSure({ x: rule }),
	});
	if (canceled) return;
	const nextRules = serverRules.value.filter((_, idx) => idx !== index);
	await persist(nextRules);
}
</script>

<style lang="scss" module>
.description {
	margin: 0;
	color: var(--MI_THEME-fgTransparentWeak);
}

.indexCell {
	width: 56px;
	color: var(--MI_THEME-fgTransparentWeak);
}

.ruleCell {
	white-space: pre-wrap;
	word-break: break-word;
}

.dangerAction {
	color: var(--MI_THEME-error);
}
</style>

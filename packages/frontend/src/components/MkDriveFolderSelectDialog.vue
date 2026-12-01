<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<MkModalWindow
	ref="dialog"
	:width="800"
	:height="500"
	autoHeight
	@close="cancel()"
	@closed="emit('closed')"
>
	<template #header>
		{{ title ?? (multiple ? i18n.ts.selectFolders : i18n.ts.selectFolder) }}
		<span v-if="multiple && selected.length > 0" style="margin-left: 8px; opacity: 0.5;">({{ selected.length }})</span>
	</template>
	<template #headerActions>
		<MkButton primary small rounded :disabled="!canConfirm" @click="ok()">{{ okText ?? i18n.ts._dialog.confirmSelection }}</MkButton>
	</template>
	<MkDrive :multiple="multiple" select="folder" :initialFolder="initialFolder" autoHeight @changeSelectedFolders="onChangeSelection"/>
</MkModalWindow>
</template>

<script lang="ts" setup>
import { computed, ref, useTemplateRef } from 'vue';
import * as Misskey from 'misskey-js';
import MkButton from '@/components/MkButton.vue';
import MkDrive from '@/components/MkDrive.vue';
import MkModalWindow from '@/components/MkModalWindow.vue';
import { i18n } from '@/i18n.js';

const props = withDefaults(defineProps<{
	initialFolder?: Misskey.entities.DriveFolder['id'] | null;
	multiple?: boolean;
	title?: string;
	okText?: string;
	canSelectFolder?: (folder: Misskey.entities.DriveFolder | null) => boolean;
}>(), {
	initialFolder: null,
	multiple: false,
});

const emit = defineEmits<{
	(ev: 'done', r?: (Misskey.entities.DriveFolder | null)[]): void;
	(ev: 'closed'): void;
}>();

const dialog = useTemplateRef('dialog');

const selected = ref<(Misskey.entities.DriveFolder | null)[]>([]);
const canConfirm = computed(() => selected.value.length > 0 && selected.value.every(folder => props.canSelectFolder?.(folder) ?? true));

function ok() {
	if (!canConfirm.value) return;
	emit('done', [...selected.value]);
	dialog.value?.close();
}

function cancel() {
	emit('done');
	dialog.value?.close();
}

function onChangeSelection(v: (Misskey.entities.DriveFolder | null)[]) {
	selected.value = v;
}
</script>

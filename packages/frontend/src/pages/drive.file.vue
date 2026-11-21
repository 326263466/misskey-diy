<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<PageWithHeader v-model:tab="tab" contentCard :actions="headerActions" :tabs="headerTabs">
	<template v-if="tab === 'notes'" #header-actions>
		<div ref="toolbarTarget"></div>
	</template>

	<div v-if="tab === 'info'" class="_pageBody">
		<XFileInfo :fileId="fileId"/>
	</div>

	<div v-else-if="tab === 'notes'" class="_pageBody">
		<XNotes :fileId="fileId" :toolbarTarget="toolbarTarget"/>
	</div>
</PageWithHeader>
</template>

<script lang="ts" setup>
import { computed, defineAsyncComponent, useTemplateRef } from 'vue';
import { i18n } from '@/i18n.js';
import { definePage } from '@/page.js';
import { useRouter } from '@/router.js';

const props = defineProps<{
	fileId: string;
	initialTab?: string;
}>();

const XFileInfo = defineAsyncComponent(() => import('./drive.file.info.vue'));
const XNotes = defineAsyncComponent(() => import('./drive.file.notes.vue'));

const router = useRouter();
const toolbarTarget = useTemplateRef<HTMLDivElement>('toolbarTarget');
const tab = computed({
	get: () => props.initialTab === 'notes' ? props.initialTab : 'info',
	set: (value: string) => {
		router.push('/my/drive/file/:fileId', {
			params: { fileId: props.fileId },
			query: value === 'info' ? {} : { tab: value },
		});
	},
});

const headerActions = computed(() => []);

const headerTabs = computed(() => [{
	key: 'info',
	title: i18n.ts.info,
	icon: 'ti ti-info-circle',
}, {
	key: 'notes',
	title: i18n.ts._fileViewer.attachedNotes,
	icon: 'ti ti-pencil',
}]);

definePage(() => ({
	title: i18n.ts._fileViewer.title,
	icon: 'ti ti-file',
}));
</script>

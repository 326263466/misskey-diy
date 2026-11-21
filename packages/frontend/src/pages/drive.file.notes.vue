<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<div class="_gaps">
	<MkInfo>{{ i18n.ts._fileViewer.thisPageCanBeSeenFromTheAuthor }}</MkInfo>
	<MkNotesTimeline :paginator="paginator" :controlTarget="toolbarTarget" pageEmpty noGap plain/>
</div>
</template>

<script lang="ts" setup>
import { computed, markRaw } from 'vue';
import { i18n } from '@/i18n.js';
import MkInfo from '@/components/MkInfo.vue';
import MkNotesTimeline from '@/components/MkNotesTimeline.vue';
import { Paginator } from '@/utility/paginator.js';

const props = withDefaults(defineProps<{
	fileId: string;
	toolbarTarget?: HTMLElement | null;
}>(), {
	toolbarTarget: null,
});

const paginator = markRaw(new Paginator('drive/files/attached-notes', {
	limit: 10,
	computedParams: computed(() => ({ fileId: props.fileId })),
}));
</script>

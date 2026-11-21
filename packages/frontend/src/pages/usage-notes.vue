<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<MkDocument :title="i18n.ts.basicNotesBeforeCreateAccount" version="1.0" updatedAt="2026-11-09">
	<MkMarkdown previewId="usage-notes" :text="content"/>
</MkDocument>
</template>

<script lang="ts" setup>
import { i18n } from '@/i18n.js';
import { definePage } from '@/page.js';
import MkDocument from '@/components/MkDocument.vue';
import MkMarkdown from '@/components/MkMarkdown.vue';
import content from '@/content/usage-notes.md?raw';

definePage(() => ({
	title: i18n.ts.basicNotesBeforeCreateAccount,
	icon: 'ti ti-info-circle',
}));
</script>

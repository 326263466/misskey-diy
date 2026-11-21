<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<MkDocument :title="i18n.ts.privacyPolicy">
	<MkMarkdown :text="content"/>
</MkDocument>
</template>

<script lang="ts" setup>
import MkDocument from '@/components/MkDocument.vue';
import MkMarkdown from '@/components/MkMarkdown.vue';
import { i18n } from '@/i18n.js';
import { definePage } from '@/page.js';
import content from '@/content/privacy-policy.md?raw';

definePage(() => ({ title: i18n.ts.privacyPolicy, icon: 'ti ti-shield-lock' }));
</script>

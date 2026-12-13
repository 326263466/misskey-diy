<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<MkDocument :title="i18n.ts.privacyPolicy" :version="publishedUrl ? undefined : '1.1'" :updatedAt="publishedUrl ? undefined : '2026-12-08'" :headings="publishedUrl ? undefined : headings">
	<MkLink v-if="publishedUrl" :url="publishedUrl">{{ i18n.tsx.readPublishedDocument({ title: i18n.ts.privacyPolicy }) }}</MkLink>
	<MkMarkdown v-else previewId="privacy-policy" :text="content" @catalog="headings = $event"/>
	<template #footer>
		<MkA to="/about#contact" class="_link">{{ i18n.ts.contact }}</MkA>
		<MkA to="/terms-of-service" class="_link">{{ i18n.ts._signup.userAgreement }}</MkA>
		<button v-if="!$i" type="button" class="_textButton _link" @click="openAuthentication('signin')">{{ i18n.ts.login }}</button>
	</template>
</MkDocument>
</template>

<script lang="ts" setup>
import { computed, shallowRef } from 'vue';
import MkDocument from '@/components/MkDocument.vue';
import MkLink from '@/components/MkLink.vue';
import MkMarkdown from '@/components/MkMarkdown.vue';
import type { MarkdownHeading } from '@/components/MkMarkdown.vue';
import { i18n } from '@/i18n.js';
import { definePage } from '@/page.js';
import { $i } from '@/i.js';
import { instance } from '@/instance.js';
import { openAuthentication } from '@/utility/authentication-dialog.js';
import { getPublishedDocumentUrl } from '@/utility/public-document-link.js';
import content from '@/content/privacy-policy.md?raw';

const headings = shallowRef<MarkdownHeading[]>([]);
const publishedUrl = computed(() => getPublishedDocumentUrl(instance.privacyPolicyUrl, '/privacy-policy'));
definePage(() => ({ title: i18n.ts.privacyPolicy, icon: 'ti ti-shield-lock' }));
</script>

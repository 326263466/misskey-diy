<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<MkDocument :title="i18n.ts._signup.userAgreement" :version="publishedUrl ? undefined : '1.1'" :updatedAt="publishedUrl ? undefined : '2026-12-08'" :headings="publishedUrl ? undefined : headings">
	<template #extraContents>
		<li><a href="#community-guidelines">{{ i18n.ts._communityGuidelines.title }}</a></li>
	</template>
	<div class="_gaps_m">
		<MkLink v-if="publishedUrl" :url="publishedUrl">{{ i18n.tsx.readPublishedDocument({ title: i18n.ts._signup.userAgreement }) }}</MkLink>
		<MkMarkdown v-else previewId="terms-of-service" :text="content" @catalog="headings = $event"/>
		<section id="community-guidelines" :class="$style.rules" aria-labelledby="community-title">
			<h2 id="community-title">{{ i18n.ts._communityGuidelines.title }}</h2>
			<template v-if="instance.serverRules.length">
				<p>{{ i18n.ts._communityGuidelines.description }}</p>
				<ol class="_gaps_s">
					<li v-for="(rule, index) in instance.serverRules" :key="index" v-html="rule"></li>
				</ol>
			</template>
			<p v-else>{{ i18n.ts._communityGuidelines.empty }}</p>
		</section>
	</div>
	<template #footer>
		<MkA to="/about" class="_link">{{ i18n.ts._aboutSite.title }}</MkA>
		<MkA to="/privacy-policy" class="_link">{{ i18n.ts.privacyPolicy }}</MkA>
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
import { instance } from '@/instance.js';
import { $i } from '@/i.js';
import { openAuthentication } from '@/utility/authentication-dialog.js';
import { getPublishedDocumentUrl } from '@/utility/public-document-link.js';
import content from '@/content/terms-of-service.md?raw';

const headings = shallowRef<MarkdownHeading[]>([]);
const publishedUrl = computed(() => getPublishedDocumentUrl(instance.tosUrl, '/terms-of-service'));
definePage(() => ({ title: i18n.ts._signup.userAgreement, icon: 'ti ti-license' }));
</script>

<style lang="scss" module>
.rules {
	padding-top: 24px;
	border-top: var(--MI-divider);
	scroll-margin-top: var(--MI-pageGap);
	line-height: 1.8;
	overflow-wrap: anywhere;
	> h2 { margin: 0 0 16px; font-size: 1.4em; }
	> ol { margin-bottom: 0; padding-inline-start: 1.5em; }
}
</style>

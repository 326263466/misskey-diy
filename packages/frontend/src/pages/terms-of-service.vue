<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<MkDocument :title="i18n.ts._signup.userAgreement" version="1.0" updatedAt="2026-11-28">
	<div class="_gaps_m">
		<MkMarkdown :text="content"/>
		<section id="community-guidelines" :class="$style.rules" aria-labelledby="community-title">
			<h2 id="community-title">{{ i18n.ts._communityGuidelines.title }}</h2>
			<p>{{ i18n.ts._communityGuidelines.description }}</p>
			<ol v-if="instance.serverRules.length" class="_gaps_s">
				<li v-for="(rule, index) in instance.serverRules" :key="index" v-html="rule"></li>
			</ol>
			<p v-else>{{ i18n.ts._communityGuidelines.empty }}</p>
		</section>
		<MkA to="/about" class="_link">{{ i18n.ts._aboutSite.title }}</MkA>
		<MkA to="/privacy-policy" class="_link">{{ i18n.ts.privacyPolicy }}</MkA>
		<MkA v-if="!$i" to="/?auth=signin" class="_link">{{ i18n.ts.login }}</MkA>
	</div>
</MkDocument>
</template>

<script lang="ts" setup>
import MkDocument from '@/components/MkDocument.vue';
import MkMarkdown from '@/components/MkMarkdown.vue';
import { i18n } from '@/i18n.js';
import { definePage } from '@/page.js';
import { instance } from '@/instance.js';
import { $i } from '@/i.js';
import content from '@/content/terms-of-service.md?raw';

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

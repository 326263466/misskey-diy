<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<MkDocument :title="i18n.ts.privacyPolicy" version="1.0" updatedAt="2026-11-28">
	<div class="_gaps_m">
		<MkMarkdown :text="content"/>
		<MkA to="/about#contact" class="_link">{{ i18n.ts.contact }}</MkA>
		<MkA to="/terms-of-service" class="_link">{{ i18n.ts._signup.userAgreement }}</MkA>
		<MkA v-if="!$i" to="/?auth=signin" class="_link">{{ i18n.ts.login }}</MkA>
	</div>
</MkDocument>
</template>

<script lang="ts" setup>
import MkDocument from '@/components/MkDocument.vue';
import MkMarkdown from '@/components/MkMarkdown.vue';
import { i18n } from '@/i18n.js';
import { definePage } from '@/page.js';
import { $i } from '@/i.js';
import content from '@/content/privacy-policy.md?raw';

definePage(() => ({ title: i18n.ts.privacyPolicy, icon: 'ti ti-shield-lock' }));
</script>

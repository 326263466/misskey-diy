<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<MkDocument>
	<div class="_gaps_m">
		<div :class="$style.identity">
			<img :src="instanceIconUrl" width="64" height="64" loading="eager" fetchpriority="high" data-image-fade="off" :class="$style.icon" alt=""/>
			<h1 :class="$style.name">{{ instance.name || host }}</h1>
			<div v-if="instance.name" :class="$style.host">{{ host }}</div>
		</div>
		<div v-if="instance.description" :class="$style.description" v-html="instance.description"></div>
		<p :class="$style.description">{{ i18n.ts._aboutSite.introduction }}</p>
		<ul :class="$style.features">
			<li><strong>{{ i18n.ts._aboutSite.shareTitle }}</strong><p>{{ i18n.ts._aboutSite.shareDescription }}</p></li>
			<li><strong>{{ i18n.ts._aboutSite.connectTitle }}</strong><p>{{ i18n.ts._aboutSite.connectDescription }}</p></li>
			<li><strong>{{ i18n.ts._aboutSite.manageTitle }}</strong><p>{{ i18n.ts._aboutSite.manageDescription }}</p></li>
		</ul>
		<section id="contact" :class="$style.section" aria-labelledby="contact-title">
			<h2 id="contact-title">{{ i18n.ts.contact }}</h2>
			<p>{{ i18n.ts._aboutSite.contactDescription }}</p>
			<dl v-if="instance.maintainerName || instance.maintainerEmail || instance.inquiryUrl" :class="$style.contacts">
				<template v-if="instance.maintainerName"><dt>{{ i18n.ts.administrator }}</dt><dd>{{ instance.maintainerName }}</dd></template>
				<template v-if="instance.maintainerEmail"><dt>{{ i18n.ts.emailAddress }}</dt><dd>{{ instance.maintainerEmail }}</dd></template>
				<template v-if="instance.inquiryUrl">
					<dt>{{ i18n.ts.inquiry }}</dt>
					<dd><MkLink v-if="supportUrl" :url="supportUrl" target="_blank">{{ instance.inquiryUrl }}</MkLink><span v-else>{{ instance.inquiryUrl }}</span></dd>
				</template>
			</dl>
			<p v-else>{{ i18n.ts._aboutSite.contactEmpty }}</p>
		</section>
		<nav :class="$style.links" :aria-label="i18n.ts._signup.userAgreement">
			<MkA to="/terms-of-service" class="_link">{{ i18n.ts._signup.userAgreement }}</MkA>
			<MkA to="/privacy-policy" class="_link">{{ i18n.ts.privacyPolicy }}</MkA>
			<MkA v-if="!$i" to="/?auth=signin" class="_link">{{ i18n.ts.login }}</MkA>
		</nav>
	</div>
</MkDocument>
</template>

<script lang="ts" setup>
import { computed } from 'vue';
import { host } from '@@/js/config.js';
import MkDocument from '@/components/MkDocument.vue';
import MkLink from '@/components/MkLink.vue';
import { instance } from '@/instance.js';
import { instanceIconUrl } from '@/utility/instance-branding.js';
import { $i } from '@/i.js';
import { i18n } from '@/i18n.js';
import { definePage } from '@/page.js';
import { resolveSupportContact } from '@/utility/support-contact.js';

const supportUrl = computed(() => resolveSupportContact(instance.inquiryUrl));

definePage(() => ({ title: i18n.ts._aboutSite.title, icon: 'ti ti-info-circle' }));
</script>

<style lang="scss" module>
.identity {
	text-align: center;
}

.icon {
	display: block;
	width: 64px;
	height: 64px;
	margin: 0 auto 16px;
	object-fit: contain;
	border-radius: var(--MI-radius);
}

.name {
	margin: 0;
	font-size: 1.75em;
}

.host {
	margin-top: 8px;
	color: var(--MI_THEME-fgTransparentWeak);
}

.description {
	margin: 0;
	line-height: 1.7;
}

.links {
	display: flex;
	flex-wrap: wrap;
	gap: 12px 24px;
	line-height: 1.7;
}

.section {
	padding-top: 24px;
	border-top: var(--MI-divider);
	scroll-margin-top: var(--MI-pageGap);
	line-height: 1.8;
	overflow-wrap: anywhere;

	> h2 { margin: 0 0 16px; font-size: 1.25em; }
	> p { margin: 0 0 16px; }
}

.features {
	display: grid;
	gap: 18px;
	margin: 0;
	padding: 0;
	list-style: none;
	line-height: 1.8;
	strong { font-size: 1.05em; }
	p { margin: 4px 0 0; }
}

.contacts {
	display: grid;
	grid-template-columns: auto minmax(0, 1fr);
	gap: 8px 20px;
	margin: 0;
	> dt { color: var(--MI_THEME-fgTransparentWeak); }
	> dd { margin: 0; }
}

</style>

<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<MkDocument>
	<div class="_gaps_m">
		<div :class="$style.identity">
			<img v-if="instance.iconUrl" :src="instance.iconUrl" :class="$style.icon" alt=""/>
			<h1 :class="$style.name">{{ instance.name || host }}</h1>
			<div v-if="instance.name" :class="$style.host">{{ host }}</div>
		</div>
		<div v-if="instance.description" :class="$style.description" v-html="instance.description"></div>
		<div class="_gaps_s">
			<FormLink to="/usage-notes"><template #icon><i class="ti ti-info-circle"></i></template>{{ i18n.ts.basicNotesBeforeCreateAccount }}</FormLink>
			<FormLink to="/privacy-policy"><template #icon><i class="ti ti-shield-lock"></i></template>{{ i18n.ts.privacyPolicy }}</FormLink>
			<FormLink to="/terms-of-service"><template #icon><i class="ti ti-license"></i></template>{{ i18n.ts.termsOfService }}</FormLink>
			<FormLink to="/contact"><template #icon><i class="ti ti-mail"></i></template>{{ i18n.ts.contact }}</FormLink>
			<MkFolder v-if="instance.serverRules.length > 0">
				<template #label>{{ i18n.ts.serverRules }}</template>
				<ol class="_gaps_s" :class="$style.rules">
					<li v-for="rule in instance.serverRules" :key="rule" v-html="rule"></li>
				</ol>
			</MkFolder>
		</div>
	</div>
</MkDocument>
</template>

<script lang="ts" setup>
import { host } from '@@/js/config.js';
import MkDocument from '@/components/MkDocument.vue';
import MkFolder from '@/components/MkFolder.vue';
import FormLink from '@/components/form/link.vue';
import { instance } from '@/instance.js';
import { i18n } from '@/i18n.js';
import { definePage } from '@/page.js';

definePage(() => ({ title: i18n.ts.about, icon: 'ti ti-info-circle' }));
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
	line-height: 1.7;
}

.rules {
	margin: 0;
	padding-inline-start: 1.5em;
	line-height: 1.6;
}

</style>

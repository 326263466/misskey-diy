<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<main class="mk-not-found" :data-page-status="status">
	<div>
		<img v-if="image" :src="image" alt="" data-image-fade="off"/>
		<div class="mk-not-found-code">{{ status }}</div>
		<h1>{{ message.title }}</h1>
		<p>{{ message.description }}</p>
		<a v-if="isRetryablePageStatus(status)" href="" @click.exact.prevent="reload">{{ i18n.ts.reload }}</a>
		<MkA to="/">{{ i18n.ts.backToHome }}</MkA>
	</div>
</main>
</template>

<script lang="ts" setup>
import { computed } from 'vue';
import { getPageStatusMessage, isRetryablePageStatus } from 'i18n/const';
import { locale } from '@@/js/locale.js';
import { i18n } from '@/i18n.js';
import { instance } from '@/instance.js';
import { definePage, notFoundPageMetadata } from '@/page.js';
import { pleaseLogin } from '@/utility/please-login.js';
import '/static-assets/misc/not-found.css';

const props = withDefaults(defineProps<{
	status?: number;
	showLoginPopup?: boolean;
}>(), { status: 404 });

const image = computed(() => props.status === 404 ? instance.notFoundImageUrl || '/client-assets/404-trail-map.png' : instance.serverErrorImageUrl);
const message = computed(() => getPageStatusMessage(props.status, locale));

function reload() {
	window.location.reload();
}

if (props.showLoginPopup) {
	pleaseLogin({ path: '/' });
}

definePage(() => ({ ...notFoundPageMetadata, title: String(props.status) }));
</script>

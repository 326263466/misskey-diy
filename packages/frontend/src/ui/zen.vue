<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<div class="_pageBackdrop">
	<div :class="$style.contents">
		<button v-if="showDeckNav" class="_buttonPrimary" :class="$style.deckNav" @click="goToDeck">{{ i18n.ts.goToDeck }}</button>

		<div style="flex: 1; min-height: 0;">
			<XStandaloneRoute/>
		</div>
	</div>

	<XCommon/>
</div>
</template>

<script lang="ts" setup>
import { provide, ref } from 'vue';
import { ui } from '@@/js/config.js';
import XCommon from './_common_/common.vue';
import XStandaloneRoute from './_common_/standalone-route.vue';
import type { PageMetadata } from '@/page.js';
import { provideDocumentMetadata } from '@/page.js';
import { i18n } from '@/i18n.js';
import { mainRouter } from '@/router.js';
import { DI } from '@/di.js';

const pageMetadata = ref<null | PageMetadata>(null);

const showDeckNav = !(new URLSearchParams(window.location.search)).has('zen') && ui === 'deck';

provide(DI.router, mainRouter);
provideDocumentMetadata(pageMetadata, mainRouter);

function goToDeck() {
	window.location.href = '/';
}
</script>

<style lang="scss" module>
.contents {
	display: flex;
	flex-direction: column;
	height: 100dvh;
}

.deckNav {
	padding: 4px;
}

.button {
	padding: 0;
	aspect-ratio: 1;
	width: 100%;
	max-width: 60px;
	margin: auto;
	border-radius: 100%;
	background: var(--MI_THEME-panel);
	color: var(--MI_THEME-fg);
	right: var(--MI-margin);
	bottom: calc(var(--MI-margin) + env(safe-area-inset-bottom, 0px));
}
</style>

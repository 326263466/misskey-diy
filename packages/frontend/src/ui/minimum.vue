<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<div class="_pageBackdrop" :class="$style.root">
	<XStandaloneRoute minimum/>

	<XCommon/>
</div>
</template>

<script lang="ts" setup>
import { provide, ref } from 'vue';
import XCommon from './_common_/common.vue';
import XStandaloneRoute from './_common_/standalone-route.vue';
import type { PageMetadata } from '@/page.js';
import { provideDocumentMetadata } from '@/page.js';
import { mainRouter } from '@/router.js';
import { DI } from '@/di.js';

const pageMetadata = ref<null | PageMetadata>(null);

provide(DI.router, mainRouter);
provideDocumentMetadata(pageMetadata, mainRouter);
</script>

<style lang="scss" module>
.root {
	position: relative;
	height: 100dvh;
}
</style>

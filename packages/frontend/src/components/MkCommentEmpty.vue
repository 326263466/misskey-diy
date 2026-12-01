<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<div :class="$style.root">
	<span :class="{ [$style.placeholder]: $slots.status }" :aria-hidden="$slots.status ? true : undefined">{{ i18n.ts._article.noComments }}</span>
	<div v-if="$slots.status" :class="$style.status"><slot name="status"></slot></div>
</div>
</template>

<script lang="ts" setup>
import { i18n } from '@/i18n.js';

defineSlots<{ status?: () => unknown }>();
</script>

<style lang="scss" module>
.root {
	display: grid;
	place-items: center;
	color: var(--MI_THEME-fgTransparentWeak);
	font-size: var(--MI-emptyStateFontSize);
	line-height: 1.5;
	text-align: center;

	> * { grid-area: 1 / 1; }
}
// 加载和重试沿用空文案的自然占位，窄屏换行时也不先撑高再缩短。
.placeholder { visibility: hidden; }
.status { display: flex; align-items: center; justify-content: center; gap: 8px; }
</style>

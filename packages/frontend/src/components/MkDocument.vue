<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<div class="_pageBody" :class="$style.root">
	<article :class="$style.document">
		<header v-if="title" :class="$style.header">
			<h1 :class="$style.title">{{ title }}</h1>
			<div v-if="version || updatedAt" :class="$style.metadata">
				<span v-if="version">{{ i18n.ts.version }} {{ version }}</span>
				<span v-if="updatedAt">{{ i18n.ts.updatedAt }} <time :datetime="updatedAt">{{ updatedAt }}</time></span>
			</div>
		</header>
		<slot></slot>
	</article>
</div>
</template>

<script lang="ts" setup>
import { i18n } from '@/i18n.js';

defineProps<{
	title?: string;
	version?: string;
	updatedAt?: string;
}>();
</script>

<style lang="scss" module>
.root {
	padding-bottom: max(var(--MI-pageGap), var(--MI-minBottomSpacing, 0px));
}

.document {
	box-sizing: border-box;
	width: 100%;
	padding: 40px 48px;
	background: var(--MI_THEME-panel);
	border-radius: var(--MI-cardRadius);
	word-break: break-word;

	@media (max-width: 600px) {
		padding: 24px 20px;
	}
}

.header {
	margin-bottom: 28px;
	padding-bottom: 24px;
	text-align: center;
	border-bottom: var(--MI-divider);
}

.title {
	margin: 0;
	font-size: 1.75em;
	line-height: 1.4;
}

.metadata {
	display: flex;
	flex-wrap: wrap;
	justify-content: center;
	gap: 8px 20px;
	margin-top: 12px;
	font-size: 0.85em;
	color: var(--MI_THEME-fgTransparentWeak);
}
</style>

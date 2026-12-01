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
				<span v-if="updatedAt">{{ i18n.ts.updatedAt }} <time :datetime="updatedAt">{{ formattedUpdatedAt }}</time></span>
			</div>
		</header>
		<slot></slot>
	</article>
</div>
</template>

<script lang="ts" setup>
import { computed } from 'vue';
import { dateOnlyFormat } from '@@/js/intl-const.js';
import { i18n } from '@/i18n.js';

const props = defineProps<{
	title?: string;
	version?: string;
	updatedAt?: string;
}>();

const formattedUpdatedAt = computed(() => {
	if (!props.updatedAt) return '';
	// A revision date without a time denotes a local calendar day.
	const calendarDate = /^\d{4}-\d{2}-\d{2}$/.test(props.updatedAt);
	const date = new Date(calendarDate ? `${props.updatedAt}T00:00:00` : props.updatedAt);
	if (Number.isNaN(date.getTime())) return props.updatedAt;
	if (calendarDate) {
		const [year, month, day] = props.updatedAt.split('-').map(Number);
		if (date.getFullYear() !== year || date.getMonth() + 1 !== month || date.getDate() !== day) return props.updatedAt;
	}
	return dateOnlyFormat.format(date);
});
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

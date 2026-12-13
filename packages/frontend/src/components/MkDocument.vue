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
		<nav v-if="headings?.length" :aria-label="i18n.ts._article.tableOfContents" :class="$style.contents">
			<details>
				<summary>{{ i18n.ts._article.tableOfContents }}</summary>
				<ul>
					<li v-for="heading in headings" :key="heading.id"><a :href="`#${heading.id}`">{{ heading.text }}</a></li>
					<slot name="extraContents"></slot>
				</ul>
			</details>
		</nav>
		<slot></slot>
		<nav v-if="$slots.footer" :aria-label="i18n.ts.document" :class="$style.footer"><slot name="footer"></slot></nav>
	</article>
</div>
</template>

<script lang="ts" setup>
import { computed } from 'vue';
import { dateOnlyFormat } from '@@/js/intl-const.js';
import type { MarkdownHeading } from '@/components/MkMarkdown.vue';
import { i18n } from '@/i18n.js';

const props = defineProps<{
	title?: string;
	version?: string;
	updatedAt?: string;
	headings?: MarkdownHeading[];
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

.contents {
	margin-block-end: var(--MI-cardGap);
	padding-block-end: var(--MI-cardPadding);
	border-bottom: var(--MI-divider);

	summary { width: fit-content; cursor: pointer; font-weight: 600; }
	ul {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(15rem, 100%), 1fr));
		gap: var(--MI-marginHalf) var(--MI-margin);
		margin: var(--MI-margin) 0 0;
		padding: 0;
		list-style: none;
	}
	a { color: var(--MI_THEME-link); }
}

.footer {
	display: flex;
	flex-wrap: wrap;
	justify-content: center;
	gap: var(--MI-marginHalf) var(--MI-margin);
	margin-top: var(--MI-cardGap);
	padding-top: var(--MI-cardPadding);
	border-top: var(--MI-divider);
}
</style>

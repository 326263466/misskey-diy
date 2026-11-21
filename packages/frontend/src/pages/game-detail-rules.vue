<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<div :class="$style.root">
	<h2 :class="$style.heading">{{ i18n.ts._gameDetail.rules }}</h2>
	<ol :class="$style.rules" role="list">
		<li v-for="(rule, index) in rules" :key="index">{{ rule }}</li>
	</ol>
	<div v-if="$slots.footer" :class="$style.footer">
		<slot name="footer"></slot>
	</div>
</div>
</template>

<script lang="ts" setup>
import { i18n } from '@/i18n.js';

defineProps<{
	rules: readonly string[];
}>();
</script>

<style lang="scss" module>
.root {
	display: flex;
	flex-direction: column;
	gap: 20px;
	min-width: 0;
}

.heading {
	margin: 0;
	font-size: 1.08em;
	font-weight: 700;
	line-height: 1.5;
}

.rules {
	display: flex;
	flex-direction: column;
	gap: 16px;
	margin: 0;
	padding: 0;
	list-style: none;
	counter-reset: step;

	li {
		display: grid;
		grid-template-columns: 28px minmax(0, 1fr);
		gap: 12px;
		align-items: start;
		font-size: .9em;
		line-height: 1.8;
		counter-increment: step;

		&::before {
			content: counter(step, decimal-leading-zero);
			padding-top: 1px;
			color: var(--MI_THEME-accent);
			font-size: .88em;
			font-weight: 700;
			font-variant-numeric: tabular-nums;
		}
	}
}

.footer {
	padding-top: 18px;
	border-top: var(--MI-divider);
}
</style>

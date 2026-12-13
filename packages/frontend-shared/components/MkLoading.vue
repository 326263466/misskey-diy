<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<div
	:class="[$style.root, { [$style.inline]: inline, [$style.colored]: colored, [$style.mini]: mini, [$style.em]: em }]"
	data-loading-visible
	role="status"
	:aria-label="i18n.ts.loading"
	aria-busy="true"
>
	<span :class="[$style.spinner, { [$style.still]: static }]" aria-hidden="true"></span>
	<span v-if="showLabel" :class="$style.label" aria-hidden="true">{{ i18n.ts.loading }}</span>
	<slot></slot>
</div>
</template>

<script lang="ts">
export type LoadingProps = {
	static?: boolean;
	inline?: boolean;
	colored?: boolean;
	mini?: boolean;
	em?: boolean;
	showLabel?: boolean;
};
</script>

<script lang="ts" setup>
import { i18n } from '@/i18n.js';

defineProps<LoadingProps>();
</script>

<style lang="scss" module>
.root {
	--size: 24px;
	display: flex;
	flex-direction: column;
	align-items: center;
	gap: 6px;
	padding: 32px;
	text-align: center;
	color: var(--MI_THEME-accent);
	cursor: wait;

	&.inline {
		display: inline-flex;
		padding: 0;
		--size: 20px;
	}

	&.em {
		display: inline-flex;
		vertical-align: middle;
		padding: 0;
		--size: 1em;
	}

	&.inline:not(.colored), &.em:not(.colored) {
		color: inherit;
	}
}

.mini {
	padding: 16px;
	--size: 20px;
}

.label {
	color: var(--MI_THEME-fgTransparentWeak);
	font-size: .9em;
	line-height: 1.4;
}

.spinner {
	display: inline-block;
	flex: none;
	position: relative;
	width: var(--size);
	height: var(--size);
	vertical-align: middle;

	&::before,
	&::after {
		content: '';
		position: absolute;
		inset: 0;
		box-sizing: border-box;
		border: max(1px, calc(var(--size) / 14)) solid currentColor;
		border-radius: 50%;
	}

	&::before { opacity: .2; }
	&::after { border-right-color: transparent; border-bottom-color: transparent; border-left-color: transparent; opacity: .85; }
}

@media (prefers-reduced-motion: no-preference) {
	.spinner:not(.still)::after { animation: spin .8s linear infinite; }
}

@keyframes spin {
	to { transform: rotate(360deg); }
}
</style>

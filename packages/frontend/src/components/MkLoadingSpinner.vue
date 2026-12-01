<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<span :class="[$style.root, { [$style.still]: static }]" aria-hidden="true"></span>
</template>

<script lang="ts" setup>
defineProps<{ static?: boolean }>();
</script>

<style lang="scss" module>
.root {
	display: inline-block;
	flex: none;
	position: relative;
	width: var(--size, 1em);
	height: var(--size, 1em);
	vertical-align: middle;

	&::before,
	&::after {
		content: '';
		position: absolute;
		inset: 0;
		box-sizing: border-box;
		border: max(1px, calc(var(--size, 1em) / 14)) solid currentColor;
		border-radius: 50%;
	}

	&::before { opacity: .2; }
	&::after { border-right-color: transparent; border-bottom-color: transparent; border-left-color: transparent; opacity: .85; }
}

@media (prefers-reduced-motion: no-preference) {
	.root:not(.still)::after { animation: spin .8s linear infinite; }
}

@keyframes spin {
	to { transform: rotate(360deg); }
}
</style>

<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<svg :class="[$style.bars, { [$style.still]: static }]" viewBox="0 0 24 30" aria-hidden="true" focusable="false">
	<line x1="2" y1="24" x2="2" y2="6"/>
	<line x1="12" y1="24" x2="12" y2="6"/>
	<line x1="22" y1="24" x2="22" y2="6"/>
</svg>
</template>

<script lang="ts" setup>
defineProps<{ static?: boolean }>();
</script>

<style lang="scss" module>
.bars {
	display: inline-block;
	flex: none;
	width: var(--size, 1em);
	height: auto;
	vertical-align: middle;
	fill: none;
	stroke: currentColor;
	stroke-width: 2.5;
	stroke-linecap: round;
	stroke-linejoin: round;

	> line {
		transform-box: fill-box;
		transform-origin: center;
		transform: scaleY(.28);
	}

	> line:nth-child(2) { transform: scaleY(1); }
}

@media (prefers-reduced-motion: no-preference) {
	.bars:not(.still) > line { animation: beat .75s ease-in-out infinite; animation-delay: -.5s; }
	.bars:not(.still) > line:nth-child(2) { animation-delay: -.25s; }
	.bars:not(.still) > line:nth-child(3) { animation-delay: 0s; }
}

@keyframes beat {
	0%, 100% { transform: scaleY(.28); }
	50% { transform: scaleY(1); }
}

@media (forced-colors: active) {
	.bars {
		forced-color-adjust: none;
		color: GrayText;
	}
}
</style>

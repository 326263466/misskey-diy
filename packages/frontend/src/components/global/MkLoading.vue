<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<div :class="[$style.root, { [$style.inModal]: inModal, [$style.inline]: inline, [$style.colored]: colored, [$style.mini]: mini, [$style.em]: em, [$style.page]: page, [$style.fillHeight]: page && fillHeight, [$style.static]: static || !prefer.s.animation }]" role="status" :aria-label="i18n.ts.loading" aria-busy="true">
	<div :class="$style.container" aria-hidden="true">
		<svg :class="[$style.spinner, $style.bg]" viewBox="0 0 168 168" fill="none" xmlns="http://www.w3.org/2000/svg">
			<g transform="matrix(1.125,0,0,1.125,12,12)">
				<circle cx="64" cy="64" r="64" fill="none" stroke="currentColor" stroke-width="12"/>
			</g>
		</svg>
		<svg :class="[$style.spinner, $style.fg]" viewBox="0 0 168 168" fill="none" xmlns="http://www.w3.org/2000/svg">
			<g transform="matrix(1.125,0,0,1.125,12,12)">
				<path d="M128,64C128,28.654 99.346,0 64,0C99.346,0 128,28.654 128,64Z" fill="none" stroke="currentColor" stroke-width="12"/>
			</g>
		</svg>
	</div>
	<span v-if="showLabel ?? (!inline && !em)" :class="$style.label" aria-hidden="true">{{ i18n.ts.loading }}</span>
	<slot></slot>
</div>
</template>

<script lang="ts" setup>
import { inject } from 'vue';
import { DI } from '@/di.js';
import { i18n } from '@/i18n.js';
import { prefer } from '@/preferences.js';

const inModal = inject(DI.inModal, false) || inject('inWindow', false);

withDefaults(defineProps<{
	static?: boolean;
	inline?: boolean;
	colored?: boolean;
	mini?: boolean;
	em?: boolean;
	page?: boolean;
	/** 整页加载占满内容区，局部加载保留容器尺寸。 */
	fillHeight?: boolean;
	showLabel?: boolean;
}>(), {
	static: false,
	inline: false,
	colored: false,
	mini: false,
	em: false,
	page: false,
	fillHeight: false,
	showLabel: undefined,
});
</script>

<style lang="scss" module>
@use "../../styles/page-state.scss";

@keyframes spinner {
	0% {
		transform: rotate(0deg);
	}
	100% {
		transform: rotate(360deg);
	}
}

.root {
	display: flex;
	flex-direction: column;
	align-items: center;
	gap: 6px;
	padding: 32px;
	text-align: center;
	color: var(--MI_THEME-accent);
	cursor: wait;

	--size: 24px;

	&.colored {
		color: var(--MI_THEME-accent);
	}

	&.inline {
		display: inline-flex;
		padding: 0;
		--size: 20px;
	}

	&.mini {
		padding: 16px;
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

.page {
	@include page-state.surface;
	gap: 6px;
	background: transparent;
	border-radius: 0;

	&.fillHeight {
		min-height: var(--MI-pageStateMinHeight, max(280px, calc(100cqh - var(--MI-stickyTop, 0px) - var(--MI-stickyBottom, 0px))));
	}
}

.root.inModal:not(.em):not(.inline) {
	padding: 12px;
	font-size: 13px;
	line-height: 1.5;
}

.label {
	color: var(--MI_THEME-fgTransparentWeak);
	font-size: 0.9em;
	line-height: 1.4;
}

.container {
	position: relative;
	width: var(--size);
	height: var(--size);
	margin: 0 auto;
}

.spinner {
	position: absolute;
	top: 0;
	left: 0;
	width: var(--size);
	height: var(--size);
	fill: none;
	fill-rule: evenodd;
	clip-rule: evenodd;
	stroke-linecap: round;
	stroke-linejoin: round;
	stroke-miterlimit: 1.5;
}

.bg {
	opacity: 0.2;
}

.fg {
	opacity: 0.85;
	animation: spinner 0.8s linear infinite;
}

.static {
	.fg {
		animation: none;
	}
}

@media (prefers-reduced-motion: reduce) {
	.fg {
		animation: none;
	}
}
</style>

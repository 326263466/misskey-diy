<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<div :class="[$style.root, { [$style.inModal]: inModal, [$style.inline]: inline, [$style.colored]: colored, [$style.mini]: mini, [$style.em]: em, [$style.page]: page, [$style.fillHeight]: page && fillHeight }]" data-loading-visible role="status" :aria-label="i18n.ts.loading" aria-busy="true">
	<MkLoadingSpinner v-if="variant === 'spinner'" :static="static || !prefer.s.animation"/>
	<LoadingPlaceholder v-else :static="static || !prefer.s.animation"/>
	<span v-if="showLabel ?? (!page && !inline && !em)" :class="$style.label" aria-hidden="true">{{ i18n.ts.loading }}</span>
	<slot></slot>
</div>
</template>

<script lang="ts" setup>
import { inject } from 'vue';
import LoadingPlaceholder from '@@/components/LoadingPlaceholder.vue';
import MkLoadingSpinner from '@/components/MkLoadingSpinner.vue';
import { DI } from '@/di.js';
import { i18n } from '@/i18n.js';
import { prefer } from '@/preferences.js';

const inModal = inject(DI.inModal, false) || inject('inWindow', false);

withDefaults(defineProps<{
	variant?: 'bars' | 'spinner';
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
	variant: 'bars',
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

:global(body:has(> #splash)) .root {
	visibility: hidden;
}

</style>

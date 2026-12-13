<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<SharedLoading
	v-bind="loadingProps"
	:static="paused || !prefer.s.animation"
	:class="{
		[$style.page]: page,
		[$style.fillHeight]: page && fillHeight,
		[$style.inModal]: inModal && !loadingProps.inline && !loadingProps.em,
	}"
>
	<slot></slot>
</SharedLoading>
</template>

<script lang="ts" setup>
import { inject } from 'vue';
import SharedLoading from '@@/components/MkLoading.vue';
import type { LoadingProps } from '@@/components/MkLoading.vue';
import { DI } from '@/di.js';
import { prefer } from '@/preferences.js';

const inModal = inject(DI.inModal, false) || inject('inWindow', false);

const { page, fillHeight, static: paused, ...loadingProps } = defineProps<LoadingProps & {
	page?: boolean;
	/** 整页加载占满内容区，局部加载保留容器尺寸。 */
	fillHeight?: boolean;
}>();
</script>

<style lang="scss" module>
@use "../../styles/page-state.scss";

.page[data-loading-visible] {
	@include page-state.surface;
	gap: 6px;
	background: transparent;
	border-radius: 0;

	&.fillHeight {
		min-height: var(--MI-pageStateMinHeight, calc(100cqh - var(--MI-stickyTop, 0px) - var(--MI-stickyBottom, 0px)));
	}
}

.inModal[data-loading-visible] {
	padding: 12px;
	font-size: 13px;
	line-height: 1.5;
}
</style>

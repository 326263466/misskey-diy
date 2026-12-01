<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<Transition :name="prefer.s.animation && !page && !static ? '_transition_zoom' : ''" :css="!static" :appear="!page && !static">
	<div v-if="inWidget && type === 'empty' && !loading" class="_cardEmpty">
		<span v-if="text">{{ text }}</span>
		<slot></slot>
	</div>
	<div v-else :class="[$style.root, { [$style.page]: page, [$style.loading]: type === 'empty' && loading, [$style.static]: static }]" :aria-busy="loading || undefined">
		<div v-if="type === 'empty' && loading" :class="[$style.loadingIcon, { [$style.imagePlaceholder]: !!instance.infoImageUrl }]">
			<MkLoading em colored :class="$style.spinner"/>
		</div>
		<img v-else-if="type === 'empty' && instance.infoImageUrl" :src="instance.infoImageUrl" draggable="false" :class="$style.img"/>
		<MkSystemIcon v-else-if="type === 'empty'" type="info" :class="$style.icon" style="color: var(--MI_THEME-fgTransparentWeak);"/>
		<img v-if="type === 'notFound' && instance.notFoundImageUrl" :src="instance.notFoundImageUrl" alt="" draggable="false" :class="$style.img"/>
		<MkSystemIcon v-else-if="type === 'notFound'" type="question" :class="$style.icon"/>
		<img v-if="type === 'error' && instance.serverErrorImageUrl" :src="instance.serverErrorImageUrl" draggable="false" :class="$style.img"/>
		<MkSystemIcon v-else-if="type === 'error'" type="error" :class="$style.icon"/>

		<template v-if="type !== 'empty' || !loading">
			<div v-if="text" :class="[$style.message, { _emptyStateText: type === 'empty' }]">{{ text }}</div>
			<slot></slot>
		</template>
	</div>
</Transition>
</template>

<script lang="ts" setup>
import { computed, inject } from 'vue';
import { DI } from '@/di.js';
import { instance } from '@/instance.js';
import { i18n } from '@/i18n.js';
import { prefer } from '@/preferences.js';

const props = defineProps<{
	type: 'empty' | 'notFound' | 'error';
	text?: string;
	page?: boolean;
	loading?: boolean;
	static?: boolean;
}>();

const inWidget = inject(DI.inWidget, false);
const text = computed(() => props.text ?? (props.type === 'empty' ? i18n.ts.nothing : props.type === 'notFound' ? i18n.ts.notFoundDescription : props.type === 'error' ? i18n.ts.somethingHappened : null));
</script>

<style lang="scss" module>
@use "../../styles/page-state.scss";

.root {
	position: relative;
	display: flex;
	flex-direction: column;
	justify-content: center;
	gap: 12px;
	box-sizing: border-box;
	text-align: center;
	padding: 32px;
}

.page {
	@include page-state.surface;

	.icon,
	.loadingIcon {
		width: clamp(40px, 12%, 72px);
	}

	.img,
	.loadingIcon.imagePlaceholder {
		width: clamp(72px, 28%, 128px);
		max-height: 128px;
	}

	&.loading {
		background: transparent;
		border-radius: 0;
	}
}

.message {
	color: var(--MI_THEME-fgTransparentWeak);
	line-height: 1.6;
}

.img {
	display: block;
	width: clamp(56px, 28%, 96px);
	height: auto;
	max-height: 96px;
	max-width: 100%;
	object-fit: contain;
	margin: 0 auto;
	border-radius: 16px;
}

// 局部静态占位在自定义图片加载前后保留同一个图示区域。
.static .img { aspect-ratio: 1; }

.icon,
.loadingIcon {
	width: clamp(32px, 12%, 52px);
	max-width: 100%;
	height: auto;
	aspect-ratio: 1;
	flex: none;
	margin: 0 auto;
}

.loadingIcon {
	display: grid;
	place-items: center;

	&.imagePlaceholder {
		width: clamp(56px, 28%, 96px);
	}
}

.spinner {
	font-size: 24px;
}

</style>

<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<div v-if="type !== 'empty'" :class="$style.root" class="_gaps">
	<img v-if="type === 'notFound' && instance.notFoundImageUrl" :src="instance.notFoundImageUrl" alt="" draggable="false" :class="$style.img"/>
	<MkSystemIcon v-else-if="type === 'notFound'" type="question" :class="$style.icon"/>
	<img v-if="type === 'error' && instance.serverErrorImageUrl" :src="instance.serverErrorImageUrl" draggable="false" :class="$style.img"/>
	<MkSystemIcon v-else-if="type === 'error'" type="error" :class="$style.icon"/>
	<div style="opacity: 0.7;">{{ props.text ?? (type === 'notFound' ? i18n.ts.notFound : i18n.ts.somethingHappened) }}</div>
	<slot></slot>
</div>
<Transition v-else :name="prefer.s.animation && !static ? '_transition_zoom' : ''" :css="!static" :appear="!static">
	<div v-if="inWidget && !loading" class="_cardEmpty">
		<span v-if="text">{{ text }}</span>
		<slot></slot>
	</div>
	<div v-else :class="[$style.root, $style.empty, { [$style.static]: static }]" :aria-busy="loading || undefined">
		<div v-if="loading" :class="[$style.loadingIcon, { [$style.imagePlaceholder]: !!instance.infoImageUrl }]">
			<MkLoading em colored :class="$style.spinner"/>
		</div>
		<img v-else-if="instance.infoImageUrl" :src="instance.infoImageUrl" draggable="false" :class="$style.emptyImg"/>
		<MkSystemIcon v-else type="info" :class="$style.emptyIcon" style="color: var(--MI_THEME-fgTransparentWeak);"/>

		<template v-if="!loading">
			<div v-if="text" :class="$style.message" class="_emptyStateText">{{ text }}</div>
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
	loading?: boolean;
	static?: boolean;
}>();

const inWidget = inject(DI.inWidget, false);
const text = computed(() => props.text ?? i18n.ts.nothing);
</script>

<style lang="scss" module>
.root {
	position: relative;
	text-align: center;
	padding: 32px;
}

.img {
	vertical-align: bottom;
	height: 128px;
	margin: auto auto 16px;
	border-radius: 16px;
}

.icon {
	width: 65px;
	height: 65px;
	margin: 0 auto;

	:is(path, circle) {
		animation: none;
		stroke-dashoffset: 0;
		opacity: 1;
	}
}

.empty {
	display: flex;
	flex-direction: column;
	justify-content: center;
	gap: 12px;
	box-sizing: border-box;
}

.message {
	color: var(--MI_THEME-fgTransparentWeak);
	line-height: 1.6;
}

.emptyImg {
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
.static .emptyImg { aspect-ratio: 1; }

.emptyIcon,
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

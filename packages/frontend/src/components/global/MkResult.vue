<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<Transition :name="prefer.s.animation && !page ? '_transition_zoom' : ''" :appear="!page">
	<div :class="[$style.root, { [$style.page]: page, [$style.loading]: type === 'empty' && loading, [$style.notFoundPage]: type === 'notFound' && page }]" class="_gaps" :aria-busy="loading || undefined">
		<div v-if="type === 'empty' && loading" :class="[$style.loadingIcon, { [$style.imagePlaceholder]: !!instance.infoImageUrl }]">
			<MkLoading em colored :class="$style.spinner"/>
		</div>
		<img v-else-if="type === 'empty' && instance.infoImageUrl" :src="instance.infoImageUrl" draggable="false" :class="$style.img"/>
		<MkSystemIcon v-else-if="type === 'empty'" type="info" :class="$style.icon" style="color: var(--MI_THEME-fgTransparentWeak);"/>
		<img v-if="type === 'notFound' && instance.notFoundImageUrl" :src="instance.notFoundImageUrl" alt="" draggable="false" :class="$style.img"/>
		<img v-else-if="type === 'notFound' && page" src="/client-assets/content-not-found-thinking.png" alt="" width="320" height="200" draggable="false" :class="$style.illustration"/>
		<MkSystemIcon v-else-if="type === 'notFound'" type="question" :class="$style.icon"/>
		<img v-if="type === 'error' && instance.serverErrorImageUrl" :src="instance.serverErrorImageUrl" draggable="false" :class="$style.img"/>
		<MkSystemIcon v-else-if="type === 'error'" type="error" :class="$style.icon"/>

		<template v-if="type !== 'empty' || !loading">
			<div v-if="text" :class="$style.message">{{ text }}</div>
			<slot></slot>
			<div v-if="type === 'notFound' && page" :class="$style.actions">
				<slot name="actions">
					<MkA to="/" class="_textButton" :class="$style.home">{{ i18n.ts.backToHome }}</MkA>
				</slot>
			</div>
		</template>
	</div>
</Transition>
</template>

<script lang="ts" setup>
import { computed } from 'vue';
import { instance } from '@/instance.js';
import { i18n } from '@/i18n.js';
import { prefer } from '@/preferences.js';

const props = defineProps<{
	type: 'empty' | 'notFound' | 'error';
	text?: string;
	page?: boolean;
	loading?: boolean;
}>();

const text = computed(() => props.text ?? (props.type === 'empty' ? i18n.ts.nothing : props.type === 'notFound' ? i18n.ts.notFoundDescription : props.type === 'error' ? i18n.ts.somethingHappened : null));
</script>

<style lang="scss" module>
@use "../../styles/page-state.scss";

.root {
	position: relative;
	justify-content: center;
	box-sizing: border-box;
	text-align: center;
	padding: 32px;
}

.page {
	@include page-state.surface;

	&.loading {
		background: transparent;
		border-radius: 0;
	}
}

.notFoundPage {
	align-items: center;
	min-height: min(520px, calc(100dvh - 120px));
	gap: 18px;
	padding: 40px 24px;
	background: transparent;
	border-radius: 0;

	.message {
		color: var(--MI_THEME-fg);
		font-size: 16px;
	}
}

.message {
	color: var(--MI_THEME-fgTransparentWeak);
	line-height: 1.6;
}

.illustration {
	display: block;
	width: min(320px, 100%);
	height: auto;
	aspect-ratio: 8 / 5;
	flex-shrink: 0;
	object-fit: contain;
}

.actions {
	display: flex;
	align-items: center;
	justify-content: center;
	flex-wrap: wrap;
	gap: 16px 28px;
	margin-top: 8px;
}

.home {
	color: var(--MI_THEME-link);
	font-size: 16px;

	&:hover,
	&:focus-visible { color: var(--MI_THEME-accent); }
}

.img {
	vertical-align: bottom;
	height: 128px;
	max-width: 100%;
	object-fit: contain;
	margin: 0 auto 16px;
	border-radius: 16px;
}

.icon {
	@include page-state.icon;
}

.loadingIcon {
	@include page-state.icon;
	display: grid;
	place-items: center;

	&.imagePlaceholder {
		width: 128px;
		height: 128px;
		margin-bottom: 16px;
	}
}

.spinner {
	font-size: 24px;
}

</style>

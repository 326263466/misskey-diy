<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<form :class="$style.root" role="search" :aria-label="ariaLabel ?? placeholder ?? i18n.ts.search" @submit.prevent="submit">
	<MkInput ref="input" v-model="query" type="search" :class="$style.field" :ariaLabel="ariaLabel" :placeholder="placeholder ?? i18n.ts.search" :maxLength="maxLength" @enter="submit">
		<template v-if="iconOnly" #prefix><button type="submit" class="_button" :class="$style.iconButton" :aria-label="i18n.ts.search" :disabled="!query.trim()"><i class="ti ti-search" aria-hidden="true"></i></button></template>
		<template v-if="clearable" #suffix><button type="button" class="_button" :class="$style.clear" :aria-label="i18n.ts.clear" :title="i18n.ts.clear" @mousedown.prevent @click="clear"><i class="ti ti-x" aria-hidden="true"></i></button></template>
	</MkInput>
	<button v-if="!iconOnly" type="submit" class="_button" :class="$style.submit" :disabled="!query.trim()">{{ i18n.ts.search }}</button>
	<slot name="append"></slot>
</form>
</template>

<script lang="ts" setup>
import { useTemplateRef } from 'vue';
import MkInput from '@/components/MkInput.vue';
import { i18n } from '@/i18n.js';

defineProps<{
	placeholder?: string;
	ariaLabel?: string;
	maxLength?: number;
	clearable?: boolean;
	iconOnly?: boolean;
}>();
const query = defineModel<string>({ required: true });
const emit = defineEmits<{ search: [query: string]; clear: [] }>();
const input = useTemplateRef('input');

function submit() {
	const value = query.value.trim();
	if (value) emit('search', value);
}

function focus(options?: FocusOptions) {
	input.value?.focus(options);
}

function clear() {
	query.value = '';
	focus({ preventScroll: true });
	emit('clear');
}

defineExpose({ focus });
</script>

<style lang="scss" module>
@use '../styles/search.scss' as search;

.root {
	display: flex;
	align-items: center;
	gap: 8px;
	min-width: 0;
}

.field {
	flex: 1;
	min-width: 0;
	--MI-controlHeight: var(--MI-searchHeight, 40px);
}

.iconButton {
	pointer-events: auto;
	display: grid;
	place-items: center;
	min-width: 28px;
	height: 100%;

	&:focus-visible { outline: 2px solid var(--MI_THEME-focus); }
}

.clear { @include search.clear; }

.submit {
	@include search.button;
	height: var(--MI-searchHeight, 40px);
	min-width: 60px;
	border-radius: var(--MI-radius);
	background: transparent;
	color: var(--MI_THEME-fgTransparentWeak);

	&:enabled:hover { background: var(--MI_THEME-panelHighlight); color: var(--MI_THEME-accent); }
}
</style>

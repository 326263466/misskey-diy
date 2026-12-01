<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<section ref="rootEl" class="_popup _shadow" :class="$style.root" role="dialog" tabindex="-1" :aria-label="label">
	<button v-if="dismiss" type="button" class="_button _srOnly" tabindex="-1" :aria-label="i18n.ts.close" @click="dismiss"></button>
	<slot></slot>
</section>
</template>

<script lang="ts" setup>
import { useTemplateRef } from 'vue';
import { i18n } from '@/i18n.js';

defineProps<{ label: string; dismiss?: () => void }>();
const rootEl = useTemplateRef('rootEl');

function focus(target: HTMLElement | null = rootEl.value): void {
	if (!rootEl.value?.contains(window.document.activeElement)) target?.focus({ preventScroll: true });
}

defineExpose({ rootEl, focus });
</script>

<style lang="scss" module>
.root {
	--MI-pickerPadding: 5px;
	--MI-scrollbarSize: 3px;
	display: flex;
	flex-direction: column;
	box-sizing: border-box;
	min-width: 0;
	min-height: 0;
	padding: var(--MI-pickerPadding);
	border: var(--MI-divider);
	color: var(--MI_THEME-fg);
	overflow: clip;
	outline: none;
}
</style>

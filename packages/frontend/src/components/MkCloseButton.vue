<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<button type="button" class="_button _popupClose" :class="$style.root" :disabled="disabled" :aria-label="i18n.ts.close" @click="onClick">
	<slot></slot>
	<i class="ti ti-x" aria-hidden="true"></i>
</button>
</template>

<script lang="ts" setup>
import { i18n } from '@/i18n.js';

const props = defineProps<{
	disabled?: boolean;
}>();

const emit = defineEmits<{
	(ev: 'click', event: MouseEvent): void;
}>();

function onClick(event: MouseEvent): void {
	if (props.disabled) return;
	emit('click', event);
}
</script>

<style lang="scss" module>
:where(.root) {
	width: 32px;
	height: 32px;
}

.root {
	&:global(._button) {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		flex-shrink: 0;
		border-radius: 50%;
	}

	&:global(._button), &:enabled:hover {
		color: var(--MI-closeButtonColor, var(--MI_THEME-fgTransparent));
		background: var(--MI-closeButtonBg, transparent);
	}

	&:focus-visible {
		outline: 2px solid var(--MI_THEME-focus);
		outline-offset: -2px;
	}

	&:disabled { opacity: .5; }
}
</style>

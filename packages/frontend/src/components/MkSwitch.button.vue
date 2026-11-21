<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<span
	:class="{
		[$style.button]: true,
		[$style.buttonChecked]: checked,
		[$style.buttonDisabled]: disabled,
		[$style.animated]: prefer.s.animation
	}"
	aria-hidden="true"
	data-testid="switch-toggle"
	@click.prevent.stop="toggle"
>
	<div :class="{ [$style.knob]: true, [$style.knobChecked]: checked }"></div>
</span>
</template>

<script lang="ts" setup>
import { computed, unref } from 'vue';
import type { Ref } from 'vue';
import { prefer } from '@/preferences.js';

const props = withDefaults(defineProps<{
	checked: boolean | Ref<boolean>;
	disabled?: boolean | Ref<boolean>;
}>(), {
	disabled: false,
});

const emit = defineEmits<{
	(ev: 'toggle'): void;
}>();

const checked = computed(() => unref(props.checked));
const disabled = computed(() => unref(props.disabled));
const toggle = () => {
	if (disabled.value) return;
	emit('toggle');
};
</script>

<style lang="scss" module>
.button {
	--height: 21px;

	position: relative;
	display: inline-flex;
	flex-shrink: 0;
	margin: 0;
	box-sizing: border-box;
	width: calc(var(--height) * 1.6);
	height: calc(var(--height) + 2px); // 枠線
	outline: none;
	background: var(--MI_THEME-switchOffBg);
	background-clip: content-box;
	border: solid 1px var(--MI_THEME-switchOffBg);
	border-radius: 999px;
	cursor: pointer;
	user-select: none;
}

.animated {
	transition: background-color 150ms ease, border-color 150ms ease;

	> .knob {
		transition: transform 150ms ease, background-color 150ms ease;
	}

	@media (prefers-reduced-motion: reduce) {
		&,
		> .knob {
			transition: none;
		}
	}
}

.buttonChecked {
	background-color: var(--MI_THEME-switchOnBg) !important;
	border-color: var(--MI_THEME-switchOnBg) !important;
}

.buttonDisabled {
	cursor: not-allowed;
}

.knob {
	position: absolute;
	box-sizing: border-box;
	top: 3px;
	left: 3px;
	width: calc(var(--height) - 6px);
	height: calc(var(--height) - 6px);
	border-radius: 999px;
	background: var(--MI_THEME-switchOffFg);
}

.knobChecked {
	transform: translateX(calc(var(--height) * 0.6 - 2px));
	background: var(--MI_THEME-switchOnFg);
}
</style>

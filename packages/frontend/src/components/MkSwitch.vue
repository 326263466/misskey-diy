<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<div class="_formSwitch" :class="[$style.root, { [$style.disabled]: disabled, [$style.animated]: prefer.s.animation }]">
	<input
		ref="input"
		type="checkbox"
		:checked="checked"
		:disabled="disabled"
		:aria-labelledby="!noBody ? `${id}-label` : undefined"
		:aria-describedby="!noBody ? `${id}-caption` : undefined"
		:class="$style.input"
		@change="onInputChange"
	>
	<XButton :class="$style.toggle" :checked="checked" :disabled="disabled" @toggle="toggle"/>
	<span v-if="!noBody" :class="$style.body">
		<span :class="$style.label">
			<span :id="`${id}-label`" @click="toggle">
				<slot name="label"></slot><slot></slot>
			</span>
			<span v-if="helpText" v-tooltip:dialog="helpText" class="_button" :class="$style.help"><i class="ti ti-help-circle"></i></span>
		</span>
		<p :id="`${id}-caption`" :class="$style.caption"><slot name="caption"></slot></p>
	</span>
</div>
</template>

<script lang="ts" setup>
import { computed, nextTick, unref, useId } from 'vue';
import type { Ref } from 'vue';
import XButton from '@/components/MkSwitch.button.vue';
import { haptic } from '@/utility/haptic.js';
import { prefer } from '@/preferences.js';

const props = defineProps<{
	modelValue: boolean | Ref<boolean>;
	disabled?: boolean;
	helpText?: string;
	noBody?: boolean;
}>();

const emit = defineEmits<{
	(ev: 'update:modelValue', v: boolean): void;
	(ev: 'change', v: boolean): void;
}>();

const id = useId();
const checked = computed(() => unref(props.modelValue));
const toggle = () => {
	if (props.disabled) return;
	const value = !checked.value;
	emit('update:modelValue', value);
	emit('change', value);

	haptic();
};

async function onInputChange(ev: Event) {
	const input = ev.currentTarget as HTMLInputElement;
	toggle();
	await nextTick();
	// 父层可能等待确认或拒绝更新，原生勾选状态以模型为准。
	input.checked = checked.value;
}
</script>

<style lang="scss" module>
.root {
	position: relative;
	display: flex;
	user-select: none;

	&.animated {
		transition: opacity 120ms ease;

		@media (prefers-reduced-motion: reduce) {
			transition: none;
		}
	}

	&.disabled {
		opacity: 0.6;
		cursor: not-allowed;
	}
}

.input {
	position: absolute;
	width: 0;
	height: 0;
	opacity: 0;
	margin: 0;

	&:focus-visible ~ .toggle {
		outline: 2px solid var(--MI_THEME-focus);
		outline-offset: 2px;
	}
}

.body {
	margin-left: 12px;
	margin-top: 2px;
	display: block;
	color: var(--MI_THEME-fg);
}

.label {
	display: block;
	line-height: 20px;
	cursor: pointer;

	.disabled & {
		cursor: not-allowed;
	}
}

.caption {
	margin: 8px 0 0 0;
	color: var(--MI_THEME-fgTransparentWeak);
	font-size: var(--MI-formCaptionFontSize, 0.85em);

	&:empty {
		display: none;
	}
}

.help {
	margin-left: 0.5em;
	font-size: 85%;
	vertical-align: top;
	color: var(--MI_THEME-accent);
}
</style>

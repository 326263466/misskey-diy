<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<div class="_formField" :class="{ [$style.vertical]: vertical, [$style.animated]: prefer.r.animation.value }">
	<div :class="$style.label">
		<slot name="label"></slot>
	</div>

	<div :class="$style.body">
		<div
			v-for="option in options"
			:key="getKey(option.value)"
			v-adaptive-border
			:class="[$style.optionRoot, { [$style.disabled]: option.disabled, [$style.checked]: model === option.value }]"
			:aria-checked="model === option.value"
			:aria-disabled="option.disabled"
			role="checkbox"
			@click="toggle(option)"
		>
			<input
				type="radio"
				:disabled="option.disabled"
				:class="$style.optionInput"
			>
			<span :class="$style.optionButton">
				<span></span>
			</span>
			<div :class="$style.optionContent">
				<i v-if="option.icon" :class="[$style.optionIcon, option.icon]" :style="option.iconStyle"></i>
				<div>
					<slot v-if="option.slotId != null" :name="`option-${option.slotId as SlotNames}`"></slot>
					<template v-else>
						<div :style="option.labelStyle">{{ option.label ?? option.value }}</div>
						<div v-if="option.caption" :class="$style.optionCaption">{{ option.caption }}</div>
					</template>
				</div>
			</div>
		</div>
	</div>

	<div :class="$style.caption">
		<slot name="caption"></slot>
	</div>
</div>
</template>

<script lang="ts">
import type { StyleValue } from 'vue';
import type { OptionValue } from '@/types/option-value.js';

export type MkRadiosOption<T = OptionValue, S = string> = {
	value: T;
	slotId?: S;
	label?: string;
	labelStyle?: StyleValue;
	icon?: string;
	iconStyle?: StyleValue;
	caption?: string;
	disabled?: boolean;
};
</script>

<script setup lang="ts" generic="const T extends MkRadiosOption">
import { prefer } from '@/preferences.js';

defineProps<{
	options: T[];
	vertical?: boolean;
}>();

type SlotNames = NonNullable<T extends MkRadiosOption<any, infer U> ? U : never>;

defineSlots<{
	label?: () => void;
	caption?: () => void;
} & {
	[K in `option-${SlotNames}`]: () => void;
}>();

const model = defineModel<T['value']>({ required: true });

function getKey(value: OptionValue): PropertyKey {
	if (value === null) return '___null___';
	return value;
}

function toggle(o: MkRadiosOption): void {
	if (o.disabled) return;
	model.value = o.value;
}
</script>

<style lang="scss" module>
.label {
	font-size: var(--MI-formLabelFontSize, 0.85em);
	padding: 0 0 8px 0;
	user-select: none;

	&:empty {
		display: none;
	}
}

.body {
	display: flex;
	gap: 10px;
	flex-wrap: wrap;
}

.caption {
	font-size: var(--MI-formCaptionFontSize, 0.85em);
	padding: 8px 0 0 0;
	color: var(--MI_THEME-fgTransparentWeak);

	&:empty {
		display: none;
	}
}

.vertical > .body {
	flex-direction: column;
}

.optionRoot {
	position: relative;
	display: inline-flex;
	align-items: center;
	text-align: left;
	cursor: pointer;
	padding: 8px 10px;
	min-width: 60px;
	background-color: var(--MI_THEME-bg);
	background-clip: padding-box;
	border: solid 1px transparent;
	border-radius: 6px;
	user-select: none;

	&.disabled {
		opacity: 0.6;
		cursor: not-allowed;
	}

	// 自适应描边写入行内样式，交互状态色需要覆盖。
	&:where(:not(.disabled)):hover {
		border-color: var(--MI_THEME-inputBorderHover) !important;
	}

	&:focus-within {
		outline: none;
		box-shadow: 0 0 0 2px var(--MI_THEME-focus);
	}

	&.checked {
		background-color: var(--MI_THEME-accentedBg);
		border-color: var(--MI_THEME-accentedBg) !important;
		color: var(--MI_THEME-accent);
		&:not(.disabled) { cursor: default; }

		.optionButton {
			border-color: var(--MI_THEME-accent);

			&::after {
				background-color: var(--MI_THEME-accent);
				transform: scale(1);
				opacity: 1;
			}
		}

		.optionCaption {
			color: color(from var(--MI_THEME-accent) srgb r g b / 0.75);
		}
	}
}

.optionInput {
	position: absolute;
	width: 0;
	height: 0;
	opacity: 0;
	margin: 0;
}

.optionButton {
	position: relative;
	display: inline-block;
	width: 14px;
	height: 14px;
	background: none;
	border: solid 2px var(--MI_THEME-inputBorder);
	border-radius: 100%;

	&::after {
		content: '';
		display: block;
		position: absolute;
		top: 3px;
		right: 3px;
		bottom: 3px;
		left: 3px;
		border-radius: 100%;
		opacity: 0;
		transform: scale(0);
	}
}

.optionContent {
	display: flex;
	align-items: center;
	gap: 6px;
	margin-left: 8px;
}

.optionCaption {
	font-size: var(--MI-formCaptionFontSize, 0.85em);
	padding: 2px 0 0 0;
	color: var(--MI_THEME-fgTransparentWeak);
}

.optionIcon {
	flex-shrink: 0;
}

@media (prefers-reduced-motion: no-preference) {
	.animated {
		.optionRoot { transition: background-color 200ms ease, border-color 200ms ease, color 200ms ease, box-shadow 200ms ease; }
		.optionButton { transition: border-color 200ms ease; }
		.optionButton::after { transition: opacity 200ms ease, transform 200ms ease; }
		.optionCaption { transition: color 200ms ease; }
	}
}
</style>

<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<component
	:is="component"
	ref="el"
	class="_button"
	:class="[$style.root, { _buttonRounded: rounded, [$style.inline]: inline, [$style.primary]: primary, [$style.gradate]: gradate, [$style.danger]: danger, [$style.rounded]: rounded, [$style.full]: full, [$style.small]: small, [$style.large]: large, [$style.transparent]: transparent, [$style.asLike]: asLike, [$style.iconOnly]: iconOnly, [$style.wait]: wait, [$style.success]: success && !!$slots.success, [$style.active]: active, [$style.animated]: prefer.r.animation.value }]"
	v-bind="cProps"
	:aria-busy="wait || undefined"
	:aria-disabled="component !== 'button' && (disabled || wait) || undefined"
	@click.capture="guardDisabled"
	@auxclick.capture="guardDisabled"
	@click="emit('click', $event)"
>
	<div :class="[$style.content, { [$style.withSuccess]: !!$slots.success }]">
		<div v-if="$slots.success" :class="$style.label" :aria-hidden="success || undefined"><slot></slot></div>
		<slot v-else></slot>
		<div v-if="$slots.success" :class="$style.successIndicator" role="status" :aria-hidden="!success || undefined"><slot name="success"></slot></div>
	</div>
</component>
</template>

<script lang="ts" setup>
import { nextTick, computed, onMounted, useTemplateRef } from 'vue';
import MkA from '@/components/global/MkA.vue';
import type { MkABehavior } from '@/components/global/MkA.vue';
import { prefer } from '@/preferences.js';

const props = defineProps<{
	type?: 'button' | 'submit' | 'reset' | 'a' | 'routerLink';
	primary?: boolean;
	gradate?: boolean;
	rounded?: boolean;
	inline?: boolean;
	autofocus?: boolean;
	wait?: boolean;
	success?: boolean;
	danger?: boolean;
	full?: boolean;
	small?: boolean;
	large?: boolean;
	transparent?: boolean;
	asLike?: boolean;
	iconOnly?: boolean;
	active?: boolean;

	// for type=button
	name?: string;
	value?: string;
	disabled?: boolean;

	// for type=a
	href?: string;
	target?: string;
	rel?: string;

	// for type=routerLink
	to?: string;
	linkBehavior?: MkABehavior;
}>();

const emit = defineEmits<{
	(ev: 'click', payload: PointerEvent): void;
}>();

const el = useTemplateRef('el');

const component = computed(() => {
	if (props.type === 'a') return 'a';
	if (props.type === 'routerLink') return MkA;
	return 'button';
});
const cProps = computed(() => {
	if (props.type === 'a') return { href: props.href ?? '#', target: props.target, rel: props.rel };
	if (props.type === 'routerLink') return { to: props.to!, behavior: props.linkBehavior };
	return {
		type: props.type ?? 'button',
		name: props.name,
		value: props.value,
		disabled: props.disabled || props.wait,
	};
});

function guardDisabled(ev: MouseEvent) {
	if (!props.disabled && !props.wait) return;
	ev.preventDefault();
	ev.stopImmediatePropagation();
}

onMounted(() => {
	if (props.autofocus) {
		nextTick(() => {
			el.value?.focus({ preventScroll: true });
		});
	}
});

</script>

<style lang="scss" module>
@use '@/styles/dialog.scss' as dialog;

.root {
	position: relative;
	z-index: 1; // 他コンポーネントのbox-shadowに隠されないようにするため
	display: block;
	width: max-content;
	padding: var(--MI-buttonPadding, 7px 14px);
	text-align: center;
	font-weight: normal;
	// 工具栏通过 --MI-toolbarFontSize 统一一行内的字号；表单页用 --MI-formButtonFontSize 让普通按钮与正文同大。
	font-size: var(--MI-toolbarFontSize, var(--MI-formButtonFontSize, 95%));
	line-height: 1.4;
	box-shadow: none;
	text-decoration: none;
	background: var(--MI_THEME-buttonBg);
	border: 1px solid var(--MI-buttonBorder, transparent);
	border-radius: var(--MI-adminRadius, 5px);
	overflow: clip;
	box-sizing: border-box;
	&.animated {
		transition: background-color 0.15s ease, border-color 0.15s ease, color 0.15s ease, translate 0.12s ease;
	}

	&:hover {
		text-decoration: none;
	}

	&:not(:disabled, [aria-disabled='true']):hover {
		background: var(--MI_THEME-buttonHoverBg);
		border-color: var(--MI-buttonHoverBorder, var(--MI-buttonBorder, transparent));
		color: var(--MI-buttonHoverFg, inherit);
	}

	&:not(:disabled, [aria-disabled='true']):active {
		background: var(--MI_THEME-buttonHoverBg);
		border-color: var(--MI-buttonHoverBorder, var(--MI-buttonBorder, transparent));
	}

	&.animated:not(:disabled, [aria-disabled='true']):active {
		translate: 0 1px;
	}

	&.iconOnly {
		--MI-iconScale: 1.28;
		padding: 7px;
		min-width: auto;
	}

	&.small {
		font-size: var(--MI-toolbarFontSize, 90%);
		padding: var(--MI-buttonSmallPadding, 6px 12px);
	}

	&.large {
		font-size: var(--MI-toolbarFontSize, 100%);
		padding: 8px 16px;
	}

	&.full {
		width: 100%;
	}

	&.rounded {
		border-radius: 999px;

		&:not(.iconOnly, .asLike):not(:has(:global(.ti))) {
			padding-inline: 1.5em;
		}
	}

	&.primary {
		font-weight: normal;
		color: var(--MI-buttonPrimaryFg, var(--MI_THEME-fgOnAccent)) !important;
		background: var(--MI_THEME-accent);
		border-color: transparent;

		&:not(:disabled, [aria-disabled='true']):hover {
			background: var(--MI_THEME-accentHover, hsl(from var(--MI_THEME-accent) h s calc(l + 5)));
			border-color: transparent;
		}

		&:not(:disabled, [aria-disabled='true']):active {
			background: var(--MI_THEME-accentActive, hsl(from var(--MI_THEME-accent) h s calc(l + 5)));
			border-color: transparent;
		}
	}

	&.asLike {
		--MI-buttonPrimaryFg: var(--MI_THEME-fg);
		background: color-mix(in srgb, var(--MI_THEME-love) 4%, transparent);
		color: var(--MI_THEME-fg);
		border: var(--MI-dividerWidth) solid transparent;

		> .content > i {
			color: var(--MI_THEME-love);
		}

		&:not(:disabled, [aria-disabled='true']):is(:hover, :active) {
			background: color-mix(in srgb, var(--MI_THEME-love) 6%, transparent);
		}

		&.primary {
			background: color-mix(in srgb, var(--MI_THEME-love) 8%, transparent);
			border-color: color-mix(in srgb, var(--MI_THEME-love), var(--MI_THEME-fg));

			&:not(:disabled, [aria-disabled='true']):is(:hover, :active) {
				background: color-mix(in srgb, var(--MI_THEME-love) 10%, transparent);
			}
		}
	}

	&.transparent {
		background: transparent;
		border-color: transparent;
	}

	&.gradate {
		font-weight: normal;
		color: var(--MI_THEME-fgOnAccent) !important;
		// 渐变底下垫同色实底：hover 换色时背景图先移除、颜色渐变跟上，
		// 若没有这层实底，中间帧会透出半透明底色造成闪烁
		background: linear-gradient(90deg, var(--MI_THEME-buttonGradateA), var(--MI_THEME-buttonGradateB)) var(--MI_THEME-buttonGradateB);

		&:not(:disabled, [aria-disabled='true']):hover {
			background: var(--MI_THEME-accentHover, linear-gradient(90deg, hsl(from var(--MI_THEME-buttonGradateA) h s calc(l + 5)), hsl(from var(--MI_THEME-buttonGradateB) h s calc(l + 5))));
		}

		&:not(:disabled, [aria-disabled='true']):active {
			background: var(--MI_THEME-accentActive, linear-gradient(90deg, hsl(from var(--MI_THEME-buttonGradateA) h s calc(l + 5)), hsl(from var(--MI_THEME-buttonGradateB) h s calc(l + 5))));
		}
	}

	&.danger {
		font-weight: normal;
		color: var(--MI_THEME-error);
		border-color: var(--MI-buttonDangerBorder, var(--MI-buttonBorder, transparent));

		&:not(.primary):not(:disabled, [aria-disabled='true']):hover {
			color: var(--MI_THEME-error);
			border-color: var(--MI_THEME-error);
			background: color-mix(in srgb, var(--MI_THEME-error) 8%, transparent);
		}

		&.primary {
			color: #fff;
			background: var(--MI_THEME-error);
			border-color: transparent;

			&:not(:disabled, [aria-disabled='true']):hover {
				background: hsl(from var(--MI_THEME-error) h s calc(l + 10));
			}

			&:not(:disabled, [aria-disabled='true']):active {
				background: hsl(from var(--MI_THEME-error) h s calc(l - 10));
			}
		}
	}

	&.active {
		color: var(--MI_THEME-accent) !important;
	}

	&:disabled,
	&[aria-disabled='true'] {
		opacity: 0.5;
		cursor: default;
	}

	&.wait {
		cursor: wait !important;
	}

	&.success {
		.label { opacity: 0; }
		.successIndicator { opacity: 1; }
	}

	&.animated {
		.label, .successIndicator { transition: opacity 120ms ease; }
	}

	&:focus-visible {
		outline-offset: 2px;
	}

	&.inline {
		display: inline-block;
		width: auto;
	}

}

@media (prefers-reduced-motion: reduce) {
	.root.animated {
		transition: none;
		&:not(:disabled, [aria-disabled='true']):active { translate: none; }
		.label, .successIndicator { transition: none; }
	}
}

.content {
	display: flex;
	align-items: center;
	justify-content: center;
	gap: 0.35em;
	position: relative;
	z-index: 1;
	pointer-events: none;

	&.withSuccess { display: grid; }
}

.label, .successIndicator {
	grid-area: 1 / 1;
	display: flex;
	align-items: center;
	justify-content: center;
	gap: 0.35em;
}

.successIndicator { opacity: 0; }

// 弹窗内的操作按钮共享外观，图标工具和透明按钮保留各自用途的尺寸。
:global(._dialogSurface) .root.transparent:not(.asLike, .iconOnly) {
	@include dialog.navigationButton;
}

:global(._dialogSurface) .root:not(.transparent, .asLike, .iconOnly) {
	@include dialog.button;

	&:is(.primary, .gradate):not(.danger) {
		@include dialog.primaryButton;
		color: var(--MI-dialogButtonFg) !important;
	}
	&.danger {
		--MI-dialogButtonBg: var(--MI_THEME-error);
		--MI-dialogButtonFg: var(--MI_THEME-fgOnAccent);
		--MI-dialogButtonHoverBg: color-mix(in srgb, var(--MI_THEME-error) 88%, var(--MI_THEME-fgOnAccent));
		--MI-dialogButtonActiveBg: color-mix(in srgb, var(--MI_THEME-error) 86%, var(--MI_THEME-fg));
		color: var(--MI-dialogButtonFg) !important;
	}
	&.active:not(.primary, .gradate, .danger) {
		color: var(--MI-dialogButtonFg) !important;
		box-shadow: inset 0 0 0 2px currentColor;
	}
	&.small { min-height: 32px; padding: 6px 12px; }
	&.rounded { padding-inline: 18px; }
	&:not(.animated) { transition: none; }

	> .content { white-space: normal; min-width: 0; }
}
</style>

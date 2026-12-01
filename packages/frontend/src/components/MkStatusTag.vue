<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<span :class="[$style.root, $style[type]]"><i v-if="icon" :class="icon" aria-hidden="true"></i><slot></slot></span>
</template>

<script lang="ts">
export type StatusTagType = 'primary' | 'success' | 'info' | 'warning' | 'danger';
</script>

<script lang="ts" setup>
withDefaults(defineProps<{ type?: StatusTagType; icon?: string }>(), { type: 'primary' });
</script>

<style lang="scss" module>
.root {
	display: inline-flex;
	align-items: center;
	gap: 4px;
	max-width: 100%;
	box-sizing: border-box;
	padding: 2px 8px;
	border-radius: var(--MI-radius);
	color: var(--MI_THEME-fg);
	background: color-mix(in srgb, var(--tag-color) 12%, var(--MI_THEME-panel));
	font-size: .85em;
	font-weight: 600;
	line-height: 1.5;

	> i { color: var(--tag-color); }
}
.primary { --tag-color: var(--MI_THEME-accent); }
.success { --tag-color: var(--MI_THEME-success); }
.info { --tag-color: var(--MI_THEME-fgTransparentWeak); }
.warning { --tag-color: var(--MI_THEME-warn); }
.danger { --tag-color: var(--MI_THEME-error); }
</style>

<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
	<div class="_tabList" :class="[$style.tabsRoot, { [$style.compact]: compact }]">
		<button
			v-for="option in tabs"
			:key="option.key"
			type="button"
			class="_button _tabUnderline"
			:class="[$style.tabButton, { [$style.active]: modelValue === option.key, _tabUnderlineAnimated: prefer.s.animation }]"
			:aria-pressed="modelValue === option.key"
			@click="update(option.key)"
		>
			<i v-if="option.icon" :class="[option.icon, $style.icon]"></i>
			{{ option.label }}
		</button>
	</div>
</template>

<script lang="ts">
export type Tab<T = string> = {
	key: T;
	icon?: string;
	label?: string;
};
</script>

<script setup lang="ts" generic="const T extends Tab">
import { prefer } from '@/preferences.js';

defineProps<{
	tabs: T[];
	compact?: boolean;
}>();

const model = defineModel<T['key']>();

function update(key: T['key']) {
	if (model.value === key) return;
	model.value = key;
}
</script>

<style module lang="scss">
.tabsRoot {
	display: flex;
	overflow-x: auto;
	scrollbar-width: none;
	// 放在工具栏里时与同一行的按钮同字号。
	font-size: var(--MI-toolbarFontSize, 90%);
}

.tabButton {
	display: flex;
	align-items: center;
	justify-content: center;
	flex: none;
	padding: 10px 0;

	&.active {
		--MI-tabUnderlineOpacity: 1;
		color: var(--MI_THEME-accent);
		cursor: default;
	}

	&:not(.active):hover {
		color: var(--MI_THEME-fgHighlighted);
	}

	> .icon {
		margin-right: 6px;
	}
}

@container (max-width: 500px) {
	.tabsRoot {
		font-size: var(--MI-toolbarFontSize, 80%);
	}

	.tabButton {
		padding-block: 11px;
	}
}

.tabsRoot.compact {
	width: max-content;
	max-width: 100%;
	white-space: nowrap;
	font-size: var(--MI-toolbarFontSize, 1em);

	.tabButton {
		flex: none;
		height: 32px;
		padding-block: 0;
	}
}
</style>

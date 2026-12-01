<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<div :class="[$style.root, { [$style.inline]: inline, [$style.colored]: colored, [$style.mini]: mini, [$style.em]: em }]" role="status" :aria-label="i18n.ts.loading" aria-busy="true">
	<LoadingPlaceholder :static="static"/>
</div>
</template>

<script lang="ts" setup>
import LoadingPlaceholder from '@@/components/LoadingPlaceholder.vue';
import { i18n } from '@/i18n.js';

withDefaults(defineProps<{
	static?: boolean;
	inline?: boolean;
	colored?: boolean;
	mini?: boolean;
	em?: boolean;
}>(), {
	static: false,
	inline: false,
	colored: true,
	mini: false,
	em: false,
});
</script>

<style lang="scss" module>
.root {
	padding: 32px;
	text-align: center;
	cursor: wait;

	--size: 24px;

	&.colored {
		color: var(--MI_THEME-accent);
	}

	&.inline {
		display: inline;
		padding: 0;
		--size: 20px;
	}

	&.mini {
		padding: 16px;
		--size: 20px;
	}

	&.em {
		display: inline-block;
		vertical-align: middle;
		padding: 0;
		--size: 1em;
	}
}

</style>

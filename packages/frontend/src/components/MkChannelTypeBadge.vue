<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<span v-if="type === 'exclusive' || type === 'paid'" :class="[$style.root, $style[type], corner ? $style.corner : $style.inline]">{{ i18n.ts._homeCircles[type] }}</span>
</template>

<script lang="ts" setup>
import type { entities } from 'misskey-js';
import { i18n } from '@/i18n.js';

defineProps<{
	type: entities.Channel['listingType'];
	corner?: boolean;
}>();
</script>

<style lang="scss" module>
.root {
	display: inline-flex;
	align-items: center;
	flex-shrink: 0;
	background: color-mix(in srgb, var(--MI-channelTypeColor) 15%, var(--MI_THEME-panel));
	color: var(--MI_THEME-fg);
	font-size: .8rem;
	font-weight: 600;
	white-space: nowrap;
}

.inline {
	align-self: center;
	justify-content: center;
	box-sizing: border-box;
	min-block-size: 1.6em;
	padding: .2em .55em;
	border-radius: calc(var(--MI-radius) * 2 / 3);
	line-height: 1;
	text-align: center;
}

.corner {
	padding: 1px 6px;
	border-radius: 0 var(--MI-cardRadius) 0 var(--MI-cardRadius);
	line-height: 1.4;
}

.exclusive { --MI-channelTypeColor: var(--MI-circleExclusive); }
.paid { --MI-channelTypeColor: var(--MI-circlePaid); }
</style>

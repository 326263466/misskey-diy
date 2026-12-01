<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<MkDocument :title="i18n.ts._floatingTools.membership">
	<div :class="$style.content">
		<i class="ti ti-diamond" :class="$style.icon" aria-hidden="true"></i>
		<p>{{ i18n.ts._floatingTools.unavailable }}</p>
	</div>
</MkDocument>
</template>

<script lang="ts" setup>
import MkDocument from '@/components/MkDocument.vue';
import { i18n } from '@/i18n.js';
import { definePage } from '@/page.js';

definePage(() => ({
	title: i18n.ts._floatingTools.membership,
	icon: 'ti ti-diamond',
}));
</script>

<style lang="scss" module>
.content {
	padding-block: var(--MI-margin);
	text-align: center;
	color: var(--MI_THEME-fgTransparentWeak);
}

.icon {
	font-size: 48px;
	color: var(--MI_THEME-accent);
}
</style>

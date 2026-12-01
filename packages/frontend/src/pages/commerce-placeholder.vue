<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<MkDocument :title="page.title">
	<div class="_gaps" :class="$style.content">
		<p>{{ i18n.ts._floatingTools.unavailable }}</p>
		<MkA class="_link" :to="page.to">{{ page.label }}</MkA>
	</div>
</MkDocument>
</template>

<script lang="ts" setup>
import { computed } from 'vue';
import MkDocument from '@/components/MkDocument.vue';
import { i18n } from '@/i18n.js';
import { definePage } from '@/page.js';

const props = defineProps<{ kind: 'cart' | 'coupons' }>();
const page = computed(() => props.kind === 'cart'
	? { title: i18n.ts._floatingTools.cart, icon: 'ti ti-shopping-cart', to: '/shop', label: i18n.ts._marketplace.title }
	: { title: i18n.ts._floatingTools.coupons, icon: 'ti ti-ticket', to: '/my/benefits', label: i18n.ts._benefits.title });

definePage(() => ({ title: page.value.title, icon: page.value.icon }));
</script>

<style lang="scss" module>
.content {
	align-items: center;
	text-align: center;
	p { margin: 0; color: var(--MI_THEME-fgTransparentWeak); }
}
</style>

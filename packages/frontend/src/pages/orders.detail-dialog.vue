<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<MkModalWindow ref="dialog" :width="640" :height="640" autoHeight closeButtonRight headerIcon="ti ti-receipt" role="dialog" aria-modal="true" :aria-label="i18n.ts._marketplace.orderDetails" tabindex="-1" @closed="emit('closed')">
	<template #header>{{ i18n.ts._marketplace.orderDetails }}</template>
	<XOrder :order="order" :sales="sales" receipt embedded/>
</MkModalWindow>
</template>

<script lang="ts" setup>
import { onMounted, useTemplateRef, watch } from 'vue';
import type { entities } from 'misskey-js';
import XOrder from './order.vue';
import MkModalWindow from '@/components/MkModalWindow.vue';
import { i18n } from '@/i18n.js';

const props = defineProps<{ order: entities.OrdersListResponse['items'][number]; sales?: boolean; closeRequested?: boolean }>();
const emit = defineEmits<{ (ev: 'closed'): void }>();
const dialog = useTemplateRef('dialog');

onMounted(() => {
	watch(() => props.closeRequested, requested => {
		if (requested) dialog.value?.close();
	}, { immediate: true });
});
</script>

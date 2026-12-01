<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<div :class="$style.actions">
	<MkButton type="button" :disabled="busy" @click="emit('cancel')">{{ i18n.ts.cancel }}</MkButton>
	<MkButton :type="form ? 'submit' : 'button'" :form="form" primary :disabled="disabled || busy" :wait="busy" @click="!form && emit('save')">{{ submitLabel ?? i18n.ts.save }}</MkButton>
</div>
</template>

<script lang="ts" setup>
import MkButton from '@/components/MkButton.vue';
import { i18n } from '@/i18n.js';

defineProps<{
	busy?: boolean;
	disabled?: boolean;
	submitLabel?: string;
	form?: string;
}>();
const emit = defineEmits<{
	cancel: [];
	save: [];
}>();
</script>

<style module lang="scss">
.actions {
	display: flex;
	flex-wrap: wrap;
	justify-content: flex-end;
	gap: 8px;
}
</style>

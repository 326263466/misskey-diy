<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<MkResult type="error" :text="props.text">
	<MkButton :class="$style.button" rounded :disabled="props.retryDisabled" @click="emit('retry')">{{ props.retryLabel ?? i18n.ts.retry }}</MkButton>
</MkResult>
</template>

<script lang="ts" setup>
import MkButton from '@/components/MkButton.vue';
import { i18n } from '@/i18n.js';

const props = defineProps<{
	text?: string;
	retryDisabled?: boolean;
	retryLabel?: string;
}>();

const emit = defineEmits<{
	(ev: 'retry'): void;
}>();
</script>

<style lang="scss" module>
.button {
	margin: 0 auto;
}
</style>

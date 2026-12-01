<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<form class="_gaps_s" @submit.prevent="emit('totpSubmitted', token)">
	<MkInput v-model="token" type="text" :pattern="isBackupCode ? '^[A-Z0-9]{32}$' :'^[0-9]{6}$'" autocomplete="one-time-code" required autofocus :spellcheck="false" :inputmode="isBackupCode ? undefined : 'numeric'">
		<template #label>{{ i18n.ts.token }} ({{ i18n.ts['2fa'] }})</template>
		<template #prefix><i :class="isBackupCode ? 'ti ti-key' : 'ti ti-123'" aria-hidden="true"></i></template>
	</MkInput>
	<button class="_button" :class="$style.primary" type="submit">{{ i18n.ts.login }}</button>
	<button class="_button" :class="$style.secondary" type="button" @click="isBackupCode = !isBackupCode">{{ isBackupCode ? i18n.ts.useTotp : i18n.ts.useBackupCode }}</button>
</form>
</template>

<script setup lang="ts">
import { ref } from 'vue';

import { i18n } from '@/i18n.js';

import MkInput from '@/components/MkInput.vue';

const emit = defineEmits<{
	(ev: 'totpSubmitted', token: string): void;
}>();

const token = ref('');
const isBackupCode = ref(false);
</script>

<style lang="scss" module>
@use '@/styles/dialog.scss' as dialog;

.primary {
	@include dialog.authPrimary;
}

.secondary {
	@include dialog.authSecondary;
}
</style>

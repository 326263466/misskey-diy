<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<div :class="$style.root" class="_gaps_s" data-testid="password-recovery-form">
	<p v-if="!instance.enableEmail" :class="[$style.notice, $style.unavailable]" role="status">{{ i18n.ts._forgotPassword.notEnabled }}</p>
	<div v-else-if="submitted" role="status" aria-live="polite">
		<MkInfo>{{ i18n.ts._forgotPassword.requestAccepted }}</MkInfo>
	</div>
	<form v-else ref="form" class="_gaps_s" :aria-busy="processing" @submit.prevent="onSubmit">
		<p v-if="!hideDescription" :class="$style.notice">{{ i18n.ts._forgotPassword.enterEmail }}</p>
		<MkInput v-model="username" type="text" pattern="^[a-zA-Z0-9_]+$" :spellcheck="false" autocapitalize="none" autocomplete="username" autofocus required :disabled="processing">
			<template #label>{{ i18n.ts.username }}</template>
			<template #prefix>@</template>
		</MkInput>
		<MkInput v-model="email" type="email" :spellcheck="false" autocapitalize="none" autocomplete="email" required :disabled="processing">
			<template #label>{{ i18n.ts.emailAddress }}</template>
		</MkInput>
		<button type="submit" class="_button" :class="$style.primary" :disabled="processing" data-testid="password-recovery-submit">
			{{ i18n.ts._forgotPassword.sendResetLink }}
			<i class="ti ti-arrow-right" aria-hidden="true"></i>
		</button>
	</form>
</div>
</template>

<script lang="ts" setup>
import { ref, useTemplateRef } from 'vue';
import MkInput from '@/components/MkInput.vue';
import MkInfo from '@/components/MkInfo.vue';
import { instance } from '@/instance.js';
import { i18n } from '@/i18n.js';
import * as os from '@/os.js';

defineProps<{
	hideDescription?: boolean;
}>();

const emit = defineEmits<{
	(ev: 'done'): void;
}>();

const form = useTemplateRef('form');
const username = ref('');
const email = ref('');
const processing = ref(false);
const submitted = ref(false);

defineExpose({ processing });

async function onSubmit() {
	if (processing.value || submitted.value || !form.value?.reportValidity()) return;
	processing.value = true;
	try {
		await os.apiWithDialog('request-reset-password', {
			username: username.value.trim(),
			email: email.value.trim(),
		});
		submitted.value = true;
		emit('done');
	} catch {
		// apiWithDialog 已提示错误，保留输入内容供用户重试。
	} finally {
		processing.value = false;
	}
}
</script>

<style lang="scss" module>
@use '@/styles/dialog.scss' as dialog;
@use '@/styles/layout.scss' as layout;

.root {
	@include dialog.authColors;
}

.primary {
	@include dialog.authPrimary;
}

.notice {
	margin: 0;
	color: var(--MI_THEME-fgTransparentWeak);
	overflow-wrap: anywhere;
	font-size: layout.to-rem(12.5px);
	line-height: 1.5;
	text-align: left;
}

.unavailable {
	padding-block: 8px;
	text-align: center;
}
</style>

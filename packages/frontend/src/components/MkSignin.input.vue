<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<div class="_gaps_s" :class="$style.root" data-testid="signin-page-input">
	<MkInfo v-if="message">
		{{ message }}
	</MkInfo>

	<div v-if="openOnRemote" class="_gaps_s">
		<button type="button" class="_button" :class="$style.secondary" @click="openRemote(openOnRemote)">
			{{ i18n.ts.continueOnRemote }} <i class="ti ti-external-link" aria-hidden="true"></i>
		</button>
		<button type="button" class="_button" :class="$style.secondary" @click="specifyHostAndOpenRemote(openOnRemote)">
			{{ i18n.ts.specifyServerHost }}
		</button>
	</div>

	<form ref="form" class="_gaps_s" @submit.prevent="submit">
		<MkInput ref="usernameInput" :modelValue="username" type="text" pattern="^[a-zA-Z0-9_]+$" :spellcheck="false" autocapitalize="none" autocomplete="username webauthn" :autofocus="passwordStep == null" required data-testid="signin-username" @update:modelValue="emit('update:username', $event)">
			<template #label>{{ i18n.ts.username }}</template>
			<template v-if="usernameNotFound" #caption><span role="alert" :class="$style.error">{{ i18n.ts.noSuchUser }}</span></template>
		</MkInput>
		<div v-if="passwordStep" class="_gaps_s" data-testid="signin-page-password">
			<MkInput v-model="password" type="password" autocomplete="current-password webauthn" autofocus required data-testid="signin-password">
				<template #label>{{ i18n.ts.password }}</template>
			</MkInput>
			<div v-if="passwordStep === 'captcha'" :key="captchaAttempt">
				<MkCaptcha v-if="instance.enableHcaptcha" v-model="captcha['hcaptcha-response']" provider="hcaptcha" :sitekey="instance.hcaptchaSiteKey"/>
				<MkCaptcha v-if="instance.enableMcaptcha" v-model="captcha['m-captcha-response']" provider="mcaptcha" :sitekey="instance.mcaptchaSiteKey" :instanceUrl="instance.mcaptchaInstanceUrl"/>
				<MkCaptcha v-if="instance.enableRecaptcha" v-model="captcha['g-recaptcha-response']" provider="recaptcha" :sitekey="instance.recaptchaSiteKey"/>
				<MkCaptcha v-if="instance.enableTurnstile" v-model="captcha['turnstile-response']" provider="turnstile" :sitekey="instance.turnstileSiteKey"/>
				<MkCaptcha v-if="instance.enableTestcaptcha" v-model="captcha['testcaptcha-response']" provider="testcaptcha" :sitekey="null"/>
			</div>
		</div>
		<p v-if="showCaptchaError && captchaIncomplete" role="alert" :class="$style.error">{{ i18n.ts._captcha.verify }}</p>
		<button class="_button" :class="$style.primary" type="submit" :disabled="waiting" :data-testid="passwordStep ? 'signin-page-password-continue' : 'signin-page-input-continue'">
			{{ submitLabel ?? (passwordStep ? i18n.ts.login : i18n.ts.continue) }}
			<i v-if="!waiting" class="ti ti-arrow-right" aria-hidden="true"></i>
		</button>
	</form>

	<div v-if="$slots.navigation || (passwordStep && !hideForgotPassword)" :class="$style.navigation">
		<button v-if="passwordStep && !hideForgotPassword" class="_button" :class="$style.secondary" type="button" @click="forgotPassword">{{ i18n.ts.forgotPassword }}</button>
		<slot name="navigation"></slot>
	</div>
	<div :class="$style.alternative">
		<button type="button" class="_button" :class="$style.secondary" data-testid="signin-with-passkey" @click="emit('passkeyClick')">
			<i class="ti ti-fingerprint" aria-hidden="true"></i> {{ i18n.ts.signinWithPasskey }}
		</button>
	</div>
</div>
</template>

<script setup lang="ts">
import { computed, defineAsyncComponent, ref, useTemplateRef, watch } from 'vue';
import type * as Misskey from 'misskey-js';

import { query, extractDomain } from '@@/js/url.js';
import type { OpenOnRemoteOptions } from '@/utility/please-login.js';
import { defineAsyncSigninForm } from '@/utility/async-signin-form.js';
import { i18n } from '@/i18n.js';
import { instance } from '@/instance.js';
import * as os from '@/os.js';

import MkInput from '@/components/MkInput.vue';
import MkInfo from '@/components/MkInfo.vue';

const MkCaptcha = defineAsyncSigninForm(() => import('@/components/MkCaptcha.vue'));

const props = withDefaults(defineProps<{
	message?: string,
	openOnRemote?: OpenOnRemoteOptions,
	username: string;
	usernameNotFound: boolean;
	passwordStep: 'password' | 'captcha' | null;
	waiting: boolean;
	submitLabel?: string;
	hideForgotPassword?: boolean;
}>(), {
	message: '',
	openOnRemote: undefined,
	submitLabel: undefined,
});

const emit = defineEmits<{
	(ev: 'update:username', username: string): void;
	(ev: 'submit', request: Misskey.entities.SigninFlowRequest): void;
	(ev: 'passkeyClick'): void;
}>();

const usernameInput = useTemplateRef('usernameInput');
const form = useTemplateRef('form');
const showCaptchaError = ref(false);
const password = defineModel<string>('password', { required: true });
type CaptchaResponses = Pick<Misskey.entities.SigninFlowRequest,
	'hcaptcha-response' | 'm-captcha-response' | 'g-recaptcha-response' | 'turnstile-response' | 'testcaptcha-response'>;
const captcha = ref<CaptchaResponses>({});
const captchaAttempt = ref(0);
const captchaIncomplete = computed(() => props.passwordStep === 'captcha' && (
	(instance.enableHcaptcha && !captcha.value['hcaptcha-response']) ||
	(instance.enableMcaptcha && !captcha.value['m-captcha-response']) ||
	(instance.enableRecaptcha && !captcha.value['g-recaptcha-response']) ||
	(instance.enableTurnstile && !captcha.value['turnstile-response']) ||
	(instance.enableTestcaptcha && !captcha.value['testcaptcha-response'])
));
const canSubmit = computed(() => !props.waiting && !!props.username && (
	props.passwordStep == null || (!!password.value && !captchaIncomplete.value)
));

function resetCaptcha() {
	captcha.value = {};
	captchaAttempt.value++;
	showCaptchaError.value = false;
}

watch(() => props.passwordStep, step => {
	if (step == null) resetCaptcha();
});

watch(() => props.usernameNotFound, missing => {
	if (missing) usernameInput.value?.focus();
}, { flush: 'post' });

function submit() {
	if (props.waiting || !form.value?.reportValidity()) return;
	showCaptchaError.value = captchaIncomplete.value;
	if (!canSubmit.value) return;
	if (props.passwordStep == null) {
		emit('submit', { username: props.username });
	} else {
		emit('submit', { username: props.username, password: password.value, ...captcha.value });
	}
}

function forgotPassword() {
	const { dispose } = os.popup(defineAsyncComponent(() => import('@/components/MkForgotPassword.vue')), {}, {
		closed: () => dispose(),
	});
}

defineExpose({ resetCaptcha });

//#region Open on remote
function openRemote(options: OpenOnRemoteOptions, targetHost?: string): void {
	switch (options.type) {
		case 'web':
		case 'lookup': {
			const path = options.type === 'lookup' ? `/authorize-follow?acct=${encodeURIComponent(options.url)}` : options.path;

			if (targetHost) {
				window.open(`https://${targetHost}${path}`, '_blank', 'noopener');
			} else {
				window.open(`https://misskey-hub.net/mi-web/?path=${encodeURIComponent(path)}`, '_blank', 'noopener');
			}
			break;
		}
		case 'share': {
			const params = query(options.params);
			if (targetHost) {
				window.open(`https://${targetHost}/share?${params}`, '_blank', 'noopener');
			} else {
				window.open(`https://misskey-hub.net/share/?${params}`, '_blank', 'noopener');
			}
			break;
		}
	}
}

async function specifyHostAndOpenRemote(options: OpenOnRemoteOptions): Promise<void> {
	const { canceled, result: hostTemp } = await os.inputText({
		title: i18n.ts.inputHostName,
		placeholder: 'example.com',
	});

	if (canceled) return;

	let targetHost: string | null = hostTemp;

	// ドメイン部分だけを取り出す
	targetHost = extractDomain(targetHost ?? '');
	if (targetHost == null) {
		os.alert({
			type: 'error',
			title: i18n.ts.invalidValue,
			text: i18n.ts.tryAgain,
		});
		return;
	}
	openRemote(options, targetHost);
}
//#endregion
</script>

<style lang="scss" module>
@use '@/styles/dialog.scss' as dialog;

.root {
	gap: 10px;
}

.error {
	color: var(--MI_THEME-error);
}

.primary {
	@include dialog.authPrimary;
}

.secondary {
	@include dialog.authSecondary;
}

.alternative {
	@include dialog.authNavigation;
}

.navigation {
	display: flex;
	flex-wrap: wrap;
	justify-content: flex-end;

	align-items: center;
	gap: 4px 12px;

	> .secondary { margin-inline-end: auto; }
}
</style>

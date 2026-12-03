<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<form ref="form" :class="$style.form" @submit.prevent="onSubmit" @input="validationError = null">
	<MkInput ref="usernameInput" v-model="username" type="text" pattern="^[a-zA-Z0-9_]{1,20}$" :spellcheck="false" autocomplete="username" required data-testid="signup-username" @update:modelValue="onChangeUsername">
		<template #label>
			<span :class="$style.labelWithHelp">
				<span>{{ i18n.ts.username }}</span>
				<button v-tooltip:dialog.compact="i18n.ts.usernameInfo" type="button" class="_button" :class="$style.help" :aria-label="i18n.ts.help"><i class="ti ti-help-circle" aria-hidden="true"></i></button>
			</span>
		</template>
		<template #caption>
			<span v-if="usernameState === 'unavailable'" style="color: var(--MI_THEME-error)"><i class="ti ti-alert-triangle ti-fw"></i> {{ i18n.ts.unavailable }}</span>
			<span v-else-if="usernameState === 'error'" style="color: var(--MI_THEME-error)"><i class="ti ti-alert-triangle ti-fw"></i> {{ i18n.ts.error }}</span>
			<span v-else-if="usernameState === 'invalid-format'" style="color: var(--MI_THEME-error)"><i class="ti ti-alert-triangle ti-fw"></i> {{ i18n.ts.usernameInvalidFormat }}</span>
			<span v-else-if="usernameState === 'min-range'" style="color: var(--MI_THEME-error)"><i class="ti ti-alert-triangle ti-fw"></i> {{ i18n.ts.tooShort }}</span>
			<span v-else-if="usernameState === 'max-range'" style="color: var(--MI_THEME-error)"><i class="ti ti-alert-triangle ti-fw"></i> {{ i18n.ts.tooLong }}</span>
		</template>
	</MkInput>
	<MkInput v-if="instance.emailRequiredForSignup" ref="emailInput" v-model="email" :debounce="true" type="email" :spellcheck="false" required data-testid="signup-email" @change="onInputEmail" @update:modelValue="onChangeEmail">
		<template #label>
			<span :class="$style.labelWithHelp">
				<span>{{ i18n.ts.emailAddress }}</span>
				<button v-tooltip:dialog.compact="i18n.ts._signup.emailAddressInfo" type="button" class="_button" :class="$style.help" :aria-label="i18n.ts.help"><i class="ti ti-help-circle" aria-hidden="true"></i></button>
			</span>
		</template>
		<template #caption>
			<span v-if="emailState === 'unavailable:used'" style="color: var(--MI_THEME-error)"><i class="ti ti-alert-triangle ti-fw"></i> {{ i18n.ts._emailUnavailable.used }}</span>
			<span v-else-if="emailState === 'unavailable:format'" style="color: var(--MI_THEME-error)"><i class="ti ti-alert-triangle ti-fw"></i> {{ i18n.ts._emailUnavailable.format }}</span>
			<span v-else-if="emailState === 'unavailable:disposable'" style="color: var(--MI_THEME-error)"><i class="ti ti-alert-triangle ti-fw"></i> {{ i18n.ts._emailUnavailable.disposable }}</span>
			<span v-else-if="emailState === 'unavailable:banned'" style="color: var(--MI_THEME-error)"><i class="ti ti-alert-triangle ti-fw"></i> {{ i18n.ts._emailUnavailable.banned }}</span>
			<span v-else-if="emailState === 'unavailable:mx'" style="color: var(--MI_THEME-error)"><i class="ti ti-alert-triangle ti-fw"></i> {{ i18n.ts._emailUnavailable.mx }}</span>
			<span v-else-if="emailState === 'unavailable:smtp'" style="color: var(--MI_THEME-error)"><i class="ti ti-alert-triangle ti-fw"></i> {{ i18n.ts._emailUnavailable.smtp }}</span>
			<span v-else-if="emailState === 'unavailable'" style="color: var(--MI_THEME-error)"><i class="ti ti-alert-triangle ti-fw"></i> {{ i18n.ts.unavailable }}</span>
			<span v-else-if="emailState === 'error'" style="color: var(--MI_THEME-error)"><i class="ti ti-alert-triangle ti-fw"></i> {{ i18n.ts.error }}</span>
		</template>
	</MkInput>
	<MkInput v-model="password" type="password" autocomplete="new-password" required data-testid="signup-password">
		<template #label>{{ i18n.ts.password }}</template>
		<template #caption>
			<span v-if="weakPassword" style="color: var(--MI_THEME-warn)"><i class="ti ti-alert-triangle ti-fw" aria-hidden="true"></i> {{ i18n.ts.weakPassword }}</span>
		</template>
	</MkInput>
	<MkInput ref="passwordRetypeInput" v-model="retypedPassword" type="password" autocomplete="new-password" required data-testid="signup-password-retype">
		<template #label>{{ i18n.ts.password }} ({{ i18n.ts.retype }})</template>
		<template #caption>
			<span v-if="retypedPassword && !passwordsMatch" style="color: var(--MI_THEME-error)"><i class="ti ti-alert-triangle ti-fw" aria-hidden="true"></i> {{ i18n.ts.passwordNotMatched }}</span>
		</template>
	</MkInput>
	<MkInput v-if="instance.disableRegistration" ref="invitationInput" v-model="invitationCode" type="text" :spellcheck="false" required data-testid="signup-invitation-code">
		<template #label>{{ i18n.ts.invitationCode }}</template>
	</MkInput>
	<MkCaptcha v-if="instance.enableHcaptcha" ref="hcaptcha" v-model="hCaptchaResponse" :class="$style.captcha" provider="hcaptcha" :sitekey="instance.hcaptchaSiteKey"/>
	<MkCaptcha v-if="instance.enableMcaptcha" ref="mcaptcha" v-model="mCaptchaResponse" :class="$style.captcha" provider="mcaptcha" :sitekey="instance.mcaptchaSiteKey" :instanceUrl="instance.mcaptchaInstanceUrl"/>
	<MkCaptcha v-if="instance.enableRecaptcha" ref="recaptcha" v-model="reCaptchaResponse" :class="$style.captcha" provider="recaptcha" :sitekey="instance.recaptchaSiteKey"/>
	<MkCaptcha v-if="instance.enableTurnstile" ref="turnstile" v-model="turnstileResponse" :class="$style.captcha" provider="turnstile" :sitekey="instance.turnstileSiteKey"/>
	<MkCaptcha v-if="instance.enableTestcaptcha" ref="testcaptcha" v-model="testcaptchaResponse" :class="$style.captcha" provider="testcaptcha" :sitekey="null"/>
	<XServerRules v-model="agreed"/>
	<p v-if="validationError" role="alert" :class="$style.validationError">{{ validationError }}</p>
	<button type="submit" class="_button" :disabled="submitting" :aria-busy="submitting" :class="$style.submit" data-testid="signup-submit">
		<MkLoading v-if="submitting" inline em :colored="false"/>
		{{ submitLabel ?? i18n.ts.createAccount }}
		<i v-if="!submitting" class="ti ti-arrow-right" aria-hidden="true"></i>
	</button>
</form>
</template>

<script lang="ts" setup>
import { ref, computed, useTemplateRef } from 'vue';
import * as Misskey from 'misskey-js';
import * as config from '@@/js/config.js';
import MkInput from './MkInput.vue';
import XServerRules from './MkSignupDialog.rules.vue';
import type { Captcha } from '@/components/MkCaptcha.vue';
import MkCaptcha from '@/components/MkCaptcha.vue';
import * as os from '@/os.js';
import { misskeyApi } from '@/utility/misskey-api.js';
import { instance } from '@/instance.js';
import { i18n } from '@/i18n.js';
import { login } from '@/accounts.js';

const props = withDefaults(defineProps<{
	autoSet?: boolean;
	submitLabel?: string;
}>(), {
	autoSet: false,
	submitLabel: undefined,
});

const emit = defineEmits<{
	(ev: 'signup', user: Misskey.entities.SignupResponse): void;
	(ev: 'signupEmailPending'): void;
}>();

const hcaptcha = ref<Captcha | undefined>();
const mcaptcha = ref<Captcha | undefined>();
const recaptcha = ref<Captcha | undefined>();
const turnstile = ref<Captcha | undefined>();
const testcaptcha = ref<Captcha | undefined>();

const username = ref<string>('');
const password = ref<string>('');
const retypedPassword = ref<string>('');
const invitationCode = ref<string>('');
const email = ref('');
const agreed = ref(false);
const usernameState = ref<null | 'wait' | 'ok' | 'unavailable' | 'error' | 'invalid-format' | 'min-range' | 'max-range'>(null);
const emailState = ref<null | 'wait' | 'ok' | 'unavailable:used' | 'unavailable:format' | 'unavailable:disposable' | 'unavailable:banned' | 'unavailable:mx' | 'unavailable:smtp' | 'unavailable' | 'error'>(null);
const weakPassword = computed(() => password.value !== '' && getPasswordStrength(password.value) <= 0.3);
const passwordsMatch = computed(() => password.value !== '' && password.value === retypedPassword.value);
const submitting = ref<boolean>(false);
const hCaptchaResponse = ref<string | null>(null);
const mCaptchaResponse = ref<string | null>(null);
const reCaptchaResponse = ref<string | null>(null);
const turnstileResponse = ref<string | null>(null);
const testcaptchaResponse = ref<string | null>(null);
const usernameAbortController = ref<null | AbortController>(null);
const emailAbortController = ref<null | AbortController>(null);
const form = useTemplateRef('form');
const usernameInput = useTemplateRef('usernameInput');
const emailInput = useTemplateRef('emailInput');
const invitationInput = useTemplateRef('invitationInput');
const passwordRetypeInput = useTemplateRef('passwordRetypeInput');
const validationError = ref<string | null>(null);

const captchaIncomplete = computed(() =>
		instance.enableHcaptcha && !hCaptchaResponse.value ||
		instance.enableMcaptcha && !mCaptchaResponse.value ||
		instance.enableRecaptcha && !reCaptchaResponse.value ||
		instance.enableTurnstile && !turnstileResponse.value ||
		instance.enableTestcaptcha && !testcaptchaResponse.value,
);

function getPasswordStrength(source: string): number {
	let strength = 0;
	let power = 0.018;

	// 英数字
	if (/[a-zA-Z]/.test(source) && /[0-9]/.test(source)) {
		power += 0.020;
	}

	// 大文字と小文字が混ざってたら
	if (/[a-z]/.test(source) && /[A-Z]/.test(source)) {
		power += 0.015;
	}

	// 記号が混ざってたら
	if (/[!\x22\#$%&@'()*+,-./_]/.test(source)) {
		power += 0.02;
	}

	strength = power * source.length;

	return Math.max(0, Math.min(1, strength));
}

function onChangeUsername(): void {
	usernameAbortController.value?.abort();
	if (username.value === '') {
		usernameState.value = null;
		return;
	}

	{
		const err =
			!username.value.match(/^[a-zA-Z0-9_]+$/) ? 'invalid-format' :
			username.value.length < 1 ? 'min-range' :
			username.value.length > 20 ? 'max-range' :
			null;

		if (err) {
			usernameState.value = err;
			return;
		}
	}

	usernameState.value = 'wait';
	const controller = new AbortController();
	usernameAbortController.value = controller;

	misskeyApi('username/available', {
		username: username.value,
	}, undefined, controller.signal).then(result => {
		if (controller.signal.aborted) return;
		usernameState.value = result.available ? 'ok' : 'unavailable';
	}).catch((err) => {
		if (!controller.signal.aborted && err.name !== 'AbortError') {
			usernameState.value = 'error';
		}
	});
}

function onInputEmail(event: Event): void {
	if ((event.target as HTMLInputElement).value === email.value) {
		if (emailState.value == null) onChangeEmail();
		return;
	}
	emailAbortController.value?.abort();
	emailState.value = null;
}

function onChangeEmail(): void {
	emailAbortController.value?.abort();
	if (email.value === '') {
		emailState.value = null;
		return;
	}

	emailState.value = 'wait';
	const controller = new AbortController();
	emailAbortController.value = controller;

	misskeyApi('email-address/available', {
		emailAddress: email.value,
	}, undefined, controller.signal).then(result => {
		if (controller.signal.aborted) return;
		emailState.value = result.available ? 'ok' :
			result.reason === 'used' ? 'unavailable:used' :
			result.reason === 'format' ? 'unavailable:format' :
			result.reason === 'disposable' ? 'unavailable:disposable' :
			result.reason === 'banned' ? 'unavailable:banned' :
			result.reason === 'mx' ? 'unavailable:mx' :
			result.reason === 'smtp' ? 'unavailable:smtp' :
			'unavailable';
	}).catch((err) => {
		if (!controller.signal.aborted && err.name !== 'AbortError') {
			emailState.value = 'error';
		}
	});
}

async function onSubmit(): Promise<void> {
	if (submitting.value || !form.value?.reportValidity()) return;
	validationError.value = null;
	if (!agreed.value) {
		validationError.value = i18n.ts.pleaseAgreeAllToContinue;
		return;
	}
	if (instance.disableRegistration && invitationCode.value === '') {
		validationError.value = i18n.ts.invitationRequiredToRegister;
		invitationInput.value?.focus();
		return;
	}
	if (usernameState.value !== 'ok') {
		validationError.value = `${i18n.ts.username}: ${usernameState.value === 'wait' ? i18n.ts.checking : i18n.ts.unavailable}`;
		usernameInput.value?.focus();
		return;
	}
	if (instance.emailRequiredForSignup && emailState.value !== 'ok') {
		validationError.value = `${i18n.ts.emailAddress}: ${emailState.value === 'wait' ? i18n.ts.checking : i18n.ts.unavailable}`;
		emailInput.value?.focus();
		return;
	}
	if (!passwordsMatch.value) {
		validationError.value = i18n.ts.passwordNotMatched;
		passwordRetypeInput.value?.focus();
		return;
	}
	if (captchaIncomplete.value) {
		validationError.value = i18n.ts._captcha.verify;
		return;
	}
	submitting.value = true;

	const signupPayload: Misskey.entities.SignupRequest = {
		username: username.value,
		password: password.value,
		emailAddress: email.value,
		invitationCode: invitationCode.value,
		'hcaptcha-response': hCaptchaResponse.value,
		'm-captcha-response': mCaptchaResponse.value,
		'g-recaptcha-response': reCaptchaResponse.value,
		'turnstile-response': turnstileResponse.value,
		'testcaptcha-response': testcaptchaResponse.value,
	};

	try {
		const res = await window.fetch(`${config.apiUrl}/signup`, {
			method: 'POST',
			headers: {
				'Content-Type': 'application/json',
			},
			body: JSON.stringify(signupPayload),
		});
		if (!res.ok) {
			onSignupApiError();
			return;
		}

		if (res.status === 204 || instance.emailRequiredForSignup) {
			os.alert({
				type: 'success',
				title: i18n.ts._signup.almostThere,
				text: i18n.tsx._signup.emailSent({ email: signupPayload.emailAddress ?? '' }),
			});
			emit('signupEmailPending');
		} else {
			const resJson = (await res.json()) as Misskey.entities.SignupResponse;
			emit('signup', resJson);

			if (props.autoSet) {
				await login(resJson.token);
			}
		}
	} catch {
		onSignupApiError();
	} finally {
		submitting.value = false;
	}
}

function onSignupApiError() {
	hcaptcha.value?.reset?.();
	mcaptcha.value?.reset?.();
	recaptcha.value?.reset?.();
	turnstile.value?.reset?.();
	testcaptcha.value?.reset?.();

	os.alert({
		type: 'error',
		text: i18n.ts.somethingHappened,
	});
}

defineExpose({ submitting });
</script>

<style lang="scss" module>
@use '@/styles/dialog.scss' as dialog;

.form {
	display: grid;
	gap: var(--MI-marginHalf);
}

.validationError {
	margin: 0;
	color: var(--MI_THEME-error);
	font-size: .85em;
}

.labelWithHelp {
	display: inline-flex;
	align-items: center;
	gap: 4px;
}

.help {
	display: inline-flex;
	align-items: center;
	justify-content: center;
	flex: none;
	inline-size: 1.25em;
	block-size: 1em;
	padding: 0;
	line-height: 1;
	color: var(--MI_THEME-fgTransparentWeak);
}

.captcha {
	max-width: 100%;
}

.submit {
	@include dialog.authPrimary;
}
</style>

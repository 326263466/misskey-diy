<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<div :class="$style.signinRoot" :aria-busy="waiting">
	<div :inert="waiting">
		<XInput
			v-if="page === 'input'"
			ref="credentialsForm"
			v-model:password="password"
			:message="message"
			:openOnRemote="openOnRemote"
			:username="username"
			:passwordStep="passwordStep"
			:usernameNotFound="usernameNotFound"
			:waiting="waiting"
			:hideForgotPassword="hideForgotPassword"
			:submitLabel="submitLabel"

			@update:username="changeUsername"
			@submit="tryLogin"
			@passkeyClick="onPasskeyLogin"
		>
			<template v-if="$slots.navigation" #navigation><slot name="navigation"></slot></template>
		</XInput>

		<XTotp
			v-else-if="page === 'totp'"

			@totpSubmitted="onTotpSubmitted"
		/>

		<XPasskey
			v-else-if="page === 'passkey'"

			:credentialRequest="credentialRequest"
			:refreshChallenge="getPasskeyChallenge"
			:verifying="waiting"
			:isPerformingPasswordlessLogin="doingPasskeyFromInputPage"

			@done="onPasskeyDone"
			@back="returnToCredentials"
			@useTotp="onUseTotp"
		/>
	</div>
	<div v-if="waiting && page !== 'passkey'" :class="$style.waitingRoot">
		<MkLoading/>
	</div>
</div>
</template>

<script setup lang="ts">
import { onBeforeUnmount, ref, shallowRef, useTemplateRef } from 'vue';
import type * as Misskey from 'misskey-js';
import type { PublicKeyCredentialRequestOptionsJSON, AuthenticationResponseJSON } from '@simplewebauthn/browser';
import type { OpenOnRemoteOptions } from '@/utility/please-login.js';
import { defineAsyncSigninForm } from '@/utility/async-signin-form.js';
import { misskeyApi } from '@/utility/misskey-api.js';
import { showSuspendedDialog } from '@/utility/show-suspended-dialog.js';
import { i18n } from '@/i18n.js';
import * as os from '@/os.js';

import XInput from '@/components/MkSignin.input.vue';
import { login } from '@/accounts.js';

const XTotp = defineAsyncSigninForm(() => import('@/components/MkSignin.totp.vue'));
const XPasskey = defineAsyncSigninForm(() => import('@/components/MkSignin.passkey.vue'));

const emit = defineEmits<{
	(ev: 'login', v: Misskey.entities.SigninFlowResponse & { finished: true }): void;
}>();

const props = withDefaults(defineProps<{
	autoSet?: boolean;
	message?: string,
	openOnRemote?: OpenOnRemoteOptions,
	initialUsername?: string;
	hideForgotPassword?: boolean;
	submitLabel?: string;
}>(), {
	autoSet: false,
	message: '',
	openOnRemote: undefined,
	initialUsername: undefined,
	submitLabel: undefined,
});

const page = ref<'input' | 'totp' | 'passkey'>('input');
const waiting = ref(false);
const supportsPasskeys = typeof window.PublicKeyCredential === 'function';

const credentialsForm = useTemplateRef('credentialsForm');
const passwordStep = ref<'password' | 'captcha' | null>(null);
const username = ref(props.initialUsername ?? '');
const usernameNotFound = ref(false);
const password = ref('');
const requests = new AbortController();
onBeforeUnmount(() => requests.abort());
defineExpose({ waiting });

//#region Passkey Passwordless
const credentialRequest = shallowRef<PublicKeyCredentialRequestOptionsJSON | null>(null);
const passkeyContext = ref('');
const doingPasskeyFromInputPage = ref(false);

function onPasskeyLogin(): void {
	if (waiting.value) return;
	if (!supportsPasskeys) {
		os.alert({ type: 'error', text: i18n.ts._2fa.securityKeyNotSupported });
		return;
	}
	doingPasskeyFromInputPage.value = true;
	credentialRequest.value = null;
	page.value = 'passkey';
}

async function getPasskeyChallenge(signal: AbortSignal): Promise<PublicKeyCredentialRequestOptionsJSON> {
	if (doingPasskeyFromInputPage.value) {
		const response = await misskeyApi('signin-with-passkey', {}, undefined, signal);
		if (!signal.aborted) passkeyContext.value = response.context;
		return response.option;
	}
	const response = await misskeyApi('signin-flow', { username: username.value, password: password.value }, undefined, signal);
	if (!response.finished && response.next === 'passkey') return response.authRequest;
	throw new Error(i18n.ts.passkeyVerificationFailed);
}

function onPasskeyDone(credential: AuthenticationResponseJSON): void {
	if (page.value !== 'passkey' || waiting.value) return;
	if (doingPasskeyFromInputPage.value) {
		waiting.value = true;
		misskeyApi('signin-with-passkey', {
			credential: credential,
			context: passkeyContext.value,
		}, undefined, requests.signal).then((res) => {
			if (requests.signal.aborted) return;
			if (res.signinResponse == null) {
				onSigninApiError();
				return;
			}
			emit('login', res.signinResponse);
			onLoginSucceeded(res.signinResponse);
		}).catch(onSigninApiError);
	} else if (username.value) {
		tryLogin({
			username: username.value,
			password: password.value,
			credential: credential,
		});
	}
}

function onUseTotp(): void {
	page.value = 'totp';
}

function returnToCredentials() {
	page.value = 'input';
	doingPasskeyFromInputPage.value = false;
	passkeyContext.value = '';
	credentialRequest.value = null;
}
//#endregion

function changeUsername(value: string) {
	username.value = value;
	usernameNotFound.value = false;
	passwordStep.value = null;
	password.value = '';
}

async function onTotpSubmitted(token: string) {
	await tryLogin({ username: username.value, password: password.value, token });
}

async function tryLogin(req: Misskey.entities.SigninFlowRequest) {
	if (waiting.value || !req.username) return;
	waiting.value = true;
	usernameNotFound.value = false;
	try {
		const res = await misskeyApi('signin-flow', req, undefined, requests.signal);
		if (requests.signal.aborted || req.username !== username.value) return;
		if (res.finished) {
			emit('login', res);
			await onLoginSucceeded(res);
			return;
		}

		switch (res.next) {
			case 'captcha':
			case 'password': {
				passwordStep.value = res.next;
				break;
			}
			case 'totp': {
				page.value = 'totp';
				break;
			}
			case 'passkey': {
				if (supportsPasskeys) {
					credentialRequest.value = res.authRequest;
					page.value = 'passkey';
				} else {
					page.value = 'totp';
				}
				break;
			}
		}
	} catch (err) {
		if (req.username === username.value) onSigninApiError(err);
	} finally {
		waiting.value = false;
	}
}

async function onLoginSucceeded(res: Misskey.entities.SigninFlowResponse & { finished: true }) {
	if (props.autoSet) {
		await login(res.i);
	}
}

function onSigninApiError(err?: any): void {
	if (requests.signal.aborted) return;
	const id = err?.id ?? null;

	switch (id) {
		case '6cc579cc-885d-43d8-95c2-b8c7fc963280': {
			page.value = 'input';
			passwordStep.value = null;
			password.value = '';
			usernameNotFound.value = true;
			break;
		}
		case '932c904e-9460-45b7-9ce6-7ed33be7eb2c': {
			os.alert({
				type: 'error',
				title: i18n.ts.loginFailed,
				text: i18n.ts.incorrectPassword,
			});
			break;
		}
		case 'e03a5f46-d309-4865-9b69-56282d94e1eb': {
			showSuspendedDialog();
			break;
		}
		case '22d05606-fbcf-421a-a2db-b32610dcfd1b': {
			os.alert({
				type: 'error',
				title: i18n.ts.loginFailed,
				text: i18n.ts.rateLimitExceeded,
			});
			break;
		}
		case 'cdf1235b-ac71-46d4-a3a6-84ccce48df6f': {
			os.alert({
				type: 'error',
				title: i18n.ts.loginFailed,
				text: i18n.ts.incorrectTotp,
			});
			break;
		}
		case '36b96a7d-b547-412d-aeed-2d611cdc8cdc': {
			os.alert({
				type: 'error',
				title: i18n.ts.loginFailed,
				text: i18n.ts.unknownWebAuthnKey,
			});
			break;
		}
		case '93b86c4b-72f9-40eb-9815-798928603d1e': {
			os.alert({
				type: 'error',
				title: i18n.ts.loginFailed,
				text: i18n.ts.passkeyVerificationFailed,
			});
			break;
		}
		case 'b18c89a7-5b5e-4cec-bb5b-0419f332d430': {
			os.alert({
				type: 'error',
				title: i18n.ts.loginFailed,
				text: i18n.ts.passkeyVerificationFailed,
			});
			break;
		}
		case '2d84773e-f7b7-4d0b-8f72-bb69b584c912': {
			os.alert({
				type: 'error',
				title: i18n.ts.loginFailed,
				text: i18n.ts.passkeyVerificationSucceededButPasswordlessLoginDisabled,
			});
			break;
		}
		default: {
			console.error(err);
			os.alert({
				type: 'error',
				title: i18n.ts.loginFailed,
				text: i18n.ts.signinFailed,
			});
		}
	}

	credentialsForm.value?.resetCaptcha();
	waiting.value = false;
}
</script>

<style lang="scss" module>
.signinRoot {
	overflow-x: hidden;
	overflow-x: clip;

	position: relative;
}

.waitingRoot {
	position: absolute;
	top: 0;
	left: 0;
	width: 100%;
	height: 100%;
	background-color: color-mix(in srgb, var(--MI_THEME-panel), transparent 50%);
	display: flex;
	justify-content: center;
	align-items: center;
	z-index: 1;
}
</style>

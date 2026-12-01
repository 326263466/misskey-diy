<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<div :class="$style.root">
	<div :class="[$style.fingerprint, { [$style.pending]: queryingKey || verifying, [$style.animated]: prefer.s.animation }]" aria-hidden="true">
		<i class="ti ti-fingerprint"></i>
	</div>
	<h3 :class="$style.heading">
		{{ isPerformingPasswordlessLogin ? i18n.ts.signinWithPasskey : i18n.ts.securityKeyAndPasskey }}
	</h3>
	<p role="status" :class="$style.description">{{ status }}</p>
	<button v-if="siteAddressMismatch" type="button" class="_button" :class="$style.primary" data-testid="signin-passkey-return" @click="leave('back')">{{ i18n.ts._authPage.backToSignin }}</button>
	<button v-else type="button" class="_button" :class="$style.primary" :disabled="queryingKey || verifying" data-testid="signin-passkey-retry" @click="queryKey()">{{ queryingKey || verifying ? i18n.ts.checking : i18n.ts.retry }}</button>
	<div :class="$style.navigation">
		<button v-if="!siteAddressMismatch" type="button" class="_button" :class="$style.secondary" data-testid="signin-passkey-back" @click="leave('back')">
			<i class="ti ti-arrow-left" aria-hidden="true"></i> {{ i18n.ts.goBack }}
		</button>
		<button v-if="!isPerformingPasswordlessLogin" type="button" class="_button" :class="$style.secondary" @click="leave('useTotp')">{{ i18n.ts.useTotp }}</button>
	</div>
</div>
</template>

<script setup lang="ts">
import { ref, onMounted, onBeforeUnmount } from 'vue';
import { startAuthentication, WebAuthnAbortService } from '@simplewebauthn/browser';
import { i18n } from '@/i18n.js';
import { prefer } from '@/preferences.js';
import { getPasskeyLocalhostUrl, passkeyErrorMessage } from '@/utility/passkey.js';

import type { PublicKeyCredentialRequestOptionsJSON, AuthenticationResponseJSON } from '@simplewebauthn/browser';

const props = defineProps<{
	credentialRequest: PublicKeyCredentialRequestOptionsJSON | null;
	refreshChallenge: (signal: AbortSignal) => Promise<PublicKeyCredentialRequestOptionsJSON>;
	verifying: boolean;
	isPerformingPasswordlessLogin?: boolean;
}>();

const emit = defineEmits<{
	(ev: 'done', credential: AuthenticationResponseJSON): void;
	(ev: 'back' | 'useTotp'): void;
}>();

const queryingKey = ref(false);
const status = ref(i18n.ts.useSecurityKey);
const siteAddressMismatch = ref(false);
let activeRequest: AbortController | null = null;
let devicePromptOpen = false;

async function queryKey(initialOptions?: PublicKeyCredentialRequestOptionsJSON | null) {
	if (queryingKey.value || props.verifying) return;
	const request = new AbortController();
	activeRequest = request;
	queryingKey.value = true;
	siteAddressMismatch.value = false;
	status.value = i18n.ts.useSecurityKey;
	try {
		const options = initialOptions ?? await props.refreshChallenge(request.signal);
		if (request.signal.aborted) return;
		if (getPasskeyLocalhostUrl(options.rpId, window.location, '/')) {
			siteAddressMismatch.value = true;
			status.value = i18n.ts.passkeySigninAddressMismatch;
			return;
		}
		devicePromptOpen = true;
		const credential = await startAuthentication({ optionsJSON: options });
		if (!request.signal.aborted) emit('done', credential);
	} catch (err) {
		if (!request.signal.aborted) status.value = passkeyErrorMessage(err);
	} finally {
		activeRequest = null;
		devicePromptOpen = false;
		queryingKey.value = false;
	}
}

function cancelQuery() {
	activeRequest?.abort();
	if (devicePromptOpen) {
		WebAuthnAbortService.cancelCeremony();
		devicePromptOpen = false;
	}
}

function leave(action: 'back' | 'useTotp') {
	cancelQuery();
	emit(action);
}

onMounted(() => {
	queryKey(props.credentialRequest);
});
onBeforeUnmount(cancelQuery);
</script>

<style lang="scss" module>
@use '@/styles/dialog.scss' as dialog;

.root {
	display: flex;
	flex-direction: column;
	align-items: center;
	text-align: center;
	padding-top: 4px;
}

.fingerprint {
	position: relative;
	display: grid;
	place-items: center;
	width: 64px;
	height: 64px;
	border-radius: 50%;
	color: var(--MI_THEME-fg);
	font-size: 34px;

	&::after {
		content: '';
		position: absolute;
		inset: -4px;
		border-radius: inherit;
		border: 1px solid color-mix(in srgb, currentColor 26%, transparent);
	}

	&.pending::after {
		border-top-color: currentColor;
	}

	@media (prefers-reduced-motion: no-preference) {
		&.pending.animated::after {
			animation: sweep 1.8s linear infinite;
		}
	}
}

@keyframes sweep {
	to { transform: rotate(360deg); }
}

.heading {
	margin: 18px 0 4px;
	font-size: 1.08em;
	line-height: 1.4;
	font-weight: 650;
}

.description {
	margin: 0;
	max-width: 30em;
	min-height: 3.2em;
	font-size: .88em;
	line-height: 1.6;
	color: color-mix(in srgb, var(--MI_THEME-fg) 80%, var(--MI_THEME-panel));
}

.primary {
	@include dialog.authPrimary;
	margin-top: 14px;
	width: 100%;
	box-sizing: border-box;
	text-decoration: none;
}

.secondary {
	@include dialog.authSecondary;
}

.navigation {
	@include dialog.authNavigation;
	margin-top: 12px;
}
</style>

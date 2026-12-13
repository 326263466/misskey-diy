<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<MkModal ref="modal" preferType="dialog" instant :closeOnBackdrop="false" @esc="onClose" @closed="emit('closed')">
	<section class="_dialogSurface" :class="$style.root" role="dialog" aria-modal="true" :aria-labelledby="titleId" :aria-describedby="descriptionText ? descriptionId : undefined" data-testid="auth-dialog">
		<header :class="$style.header">
			<h2 :id="titleId" ref="title" :class="$style.title" tabindex="-1">{{ titleText }}</h2>
			<p v-if="descriptionText" :id="descriptionId" :class="$style.description">{{ descriptionText }}</p>
			<MkCloseButton :class="$style.close" :disabled="busy" data-testid="modal-window-close" @click="onClose"/>
		</header>
		<div ref="content" :class="$style.content">
			<MkSignin v-if="mode === 'signin'" ref="signin" :autoSet="autoSet" :message="message" :openOnRemote="openOnRemote" :initialUsername="initialUsername" hideForgotPassword :submitLabel="i18n.ts._authPage.signinAction" @login="onLogin"/>
			<XSignup v-else-if="mode === 'signup'" ref="signup" :autoSet="autoSet" :submitLabel="i18n.ts._authPage.signupAction" @signup="onSignup" @signupEmailPending="onEmailPending"/>
			<MkPasswordRecoveryForm v-else ref="recovery" hideDescription @done="onRecoveryDone"/>
			<nav :class="[$style.navigation, { [$style.recoveryNavigation]: mode === 'forgot-password' }]" :aria-label="i18n.ts.account">
				<button v-if="mode === 'forgot-password'" type="button" class="_button" :class="$style.secondary" :disabled="busy" data-testid="auth-switch-mode" @mousedown.left.prevent @click="switchMode(recoveryReturnMode)"><i class="ti ti-arrow-left" aria-hidden="true"></i> {{ recoveryReturnMode === 'signup' ? i18n.ts._authPage.backToSignup : i18n.ts._authPage.backToSignin }}</button>
				<div v-else-if="mode === 'signup' || initialUsername == null" :class="$style.switchMode">
					<span>{{ mode === 'signin' ? i18n.ts._authPage.noAccount : i18n.ts._authPage.haveAccount }}</span>
					<button type="button" class="_button" :class="$style.secondary" :disabled="busy" data-testid="auth-switch-mode" @mousedown.left.prevent @click="switchMode(mode === 'signin' ? 'signup' : 'signin')">{{ mode === 'signin' ? i18n.ts._authPage.signupTab : i18n.ts.login }}</button>
				</div>
				<button v-if="mode !== 'forgot-password'" type="button" class="_button" :class="$style.secondary" :disabled="busy" data-testid="auth-forgot-password" @mousedown.left.prevent @click="switchMode('forgot-password')">{{ i18n.ts.forgotPassword }}</button>
			</nav>
		</div>
	</section>
</MkModal>
</template>

<script lang="ts" setup>
import type * as Misskey from 'misskey-js';
import { computed, ref, useId, useTemplateRef, watch } from 'vue';
import type { OpenOnRemoteOptions } from '@/utility/please-login.js';
import { defineAsyncSigninForm } from '@/utility/async-signin-form.js';
import MkSignin from '@/components/MkSignin.vue';
import MkModal from '@/components/MkModal.vue';
import MkCloseButton from '@/components/MkCloseButton.vue';
import { i18n } from '@/i18n.js';
import { instance } from '@/instance.js';
import * as os from '@/os.js';

const XSignup = defineAsyncSigninForm(() => import('@/components/MkSignupDialog.form.vue'));
const MkPasswordRecoveryForm = defineAsyncSigninForm(() => import('@/components/MkPasswordRecoveryForm.vue'));

const props = withDefaults(defineProps<{
	initialMode?: 'signin' | 'signup' | 'forgot-password';
	autoSet?: boolean;
	message?: string;
	openOnRemote?: OpenOnRemoteOptions;
	initialUsername?: string;
}>(), {
	initialMode: 'signin',
	autoSet: false,
	message: '',
	openOnRemote: undefined,
	initialUsername: undefined,
});

const emit = defineEmits<{
	(ev: 'done', res: Misskey.entities.SigninFlowResponse & { finished: true }, account?: Misskey.entities.MeDetailed): void;
	(ev: 'closed'): void;
	(ev: 'cancelled'): void;
	(ev: 'emailPending'): void;
	(ev: 'recoveryDone'): void;
}>();

const modal = useTemplateRef('modal');
const content = useTemplateRef<HTMLDivElement>('content');
const signin = useTemplateRef<InstanceType<typeof MkSignin>>('signin');
const signup = useTemplateRef<InstanceType<typeof XSignup>>('signup');
const recovery = useTemplateRef<InstanceType<typeof MkPasswordRecoveryForm>>('recovery');
const title = useTemplateRef<HTMLHeadingElement>('title');
const titleId = useId();
const descriptionId = useId();
const mode = ref(props.initialMode);
const recoveryReturnMode = ref<'signin' | 'signup'>('signin');
const titleText = computed(() => mode.value === 'forgot-password' ? i18n.ts._authPage.recoveryTitle : mode.value === 'signin' ? i18n.ts._authPage.signinTitle : i18n.ts._authPage.signupTitle);
const descriptionText = computed(() => {
	if (mode.value === 'forgot-password') return instance.enableEmail ? i18n.ts._forgotPassword.enterEmail : null;
	return mode.value === 'signin' ? i18n.ts._authPage.signinDescription : i18n.ts._authPage.signupDescription;
});
const busy = computed<boolean>(() => !!(signin.value?.waiting || signup.value?.submitting || recovery.value?.processing));
let focusBeforeForm = window.document.activeElement;

function switchMode(nextMode: typeof mode.value) {
	if (busy.value) return;
	if (nextMode === 'forgot-password' && mode.value !== 'forgot-password') recoveryReturnMode.value = mode.value;
	focusBeforeForm = window.document.activeElement;
	mode.value = nextMode;
}

watch(() => signin.value ?? signup.value ?? recovery.value, form => {
	if (!form) return;
	const focused = window.document.activeElement;
	if (focused !== focusBeforeForm && focused instanceof HTMLElement && focused.tabIndex >= 0) return;
	content.value?.scrollTo(0, 0);
	const input = content.value?.querySelector<HTMLInputElement>('input:not([type="hidden"]):not([disabled])');
	(input ?? title.value)?.focus({ preventScroll: true });
}, { flush: 'post' });

function onClose() {
	if (busy.value) return;
	emit('cancelled');
	modal.value?.close();
}

function onLogin(res: Misskey.entities.SigninFlowResponse & { finished: true }, account?: Misskey.entities.MeDetailed) {
	emit('done', res, account);
	modal.value?.close();
}

function onSignup({ token, ...account }: Misskey.entities.SignupResponse) {
	onLogin({ finished: true, id: account.id, i: token }, account);
}

function onEmailPending() {
	emit('emailPending');
	modal.value?.close();
}

function onRecoveryDone() {
	os.toast(i18n.ts._forgotPassword.requestAccepted, 'success');
	emit('recoveryDone');
	modal.value?.close();
}
</script>

<style lang="scss" module>
@use '@/styles/dialog.scss' as dialog;
@use '@/styles/layout.scss' as layout;

.root {
	@include dialog.surface;
	@include dialog.authColors;
	--MI-controlHeight: 38px;
	--MI-inputFill: color-mix(in srgb, var(--MI_THEME-fg) 5%, var(--MI_THEME-panel));
	--MI-formLabelFontSize: #{layout.to-rem(12.5px)};
	--MI-formCaptionFontSize: #{layout.to-rem(12px)};
	border-radius: 8px;
	color: var(--MI_THEME-fg);
	display: flex;
	flex-direction: column;
	width: min(372px, 100%);
	max-height: 100%;
	flex: none;
	pointer-events: auto;
	box-sizing: border-box;
	overflow: hidden;

	font-size: 1rem;
	line-height: 1.4;

	:global(form) { row-gap: 12px; }

	:global(input:not([type='checkbox'])) {
		border-radius: 6px;
		&:focus { border-color: var(--MI_THEME-accent); }
		&:user-invalid, &[aria-invalid='true'] { border-color: var(--MI-inputErrorBorder); }
	}

	@media (max-width: 500px) {
		:global(input:not([type='checkbox'])) { font-size: max(16px, 1rem); }
	}
}

.header {
	position: relative;
	flex: none;
	padding: 20px 22px 14px;
	@media (max-width: 500px) { padding: 18px 18px 12px; }
}

.title {
	min-width: 0;
	margin: 0;
	padding-inline-end: 28px;
	color: var(--MI_THEME-fg);
	font-size: layout.to-rem(19px);
	font-weight: 600;
	line-height: 1.3;
	overflow-wrap: anywhere;
}

.description {
	margin: 4px 0 0;
	color: var(--MI_THEME-fgTransparentWeak);
	font-size: layout.to-rem(12.5px);
	line-height: 1.5;
	text-wrap: pretty;
	overflow-wrap: anywhere;
}

.secondary {
	@include dialog.authSecondary;
	font-size: inherit;
}

.close {
	position: absolute;
	inset-block-start: 12px;
	inset-inline-end: 12px;
}

.content {
	min-height: 0;
	padding: 0 22px 18px;
	overflow-x: hidden;
	overflow-y: auto;
	overscroll-behavior: contain;

	@media (max-width: 500px) { padding: 0 18px 18px; }
}

.navigation {
	@include dialog.authNavigation;
	margin-top: 10px;
	padding-top: 12px;
	border-top: var(--MI-divider);
	font-size: layout.to-rem(12px);
}

.recoveryNavigation { justify-content: center; }

.switchMode {
	display: flex;
	flex-wrap: wrap;
	align-items: center;
	gap: 6px;
	> span { color: var(--MI_THEME-fgTransparentWeak); }
}

</style>

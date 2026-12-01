<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<section :class="[$style.root, { [$style.fullPage]: fullPage }]" data-testid="welcome-entry">
	<div :class="$style.brand">
		<img v-if="instanceWordmarkUrl" :class="$style.wordmark" :src="instanceWordmarkUrl" :alt="instance.name ?? instanceName" loading="eager" fetchpriority="high" data-image-fade="off"/>
		<template v-else>
			<img :class="$style.icon" :src="instanceIconUrl" width="48" height="48" alt="" loading="eager" fetchpriority="high" data-image-fade="off"/>
			<span :class="$style.name">{{ instance.name ?? instanceName }}</span>
		</template>
	</div>
	<div :class="$style.contents">
		<div :class="$style.entrance" aria-hidden="true"><i class="ti ti-door-enter"></i></div>
		<h1 :class="$style.title">{{ instance.loginRequired ? i18n.ts._authPage.siteLoginRequired : i18n.ts._authPage.tagline }}</h1>
		<p :class="$style.description">{{ i18n.ts._authPage.welcomeDescription }}</p>
		<div :class="$style.actions">
			<button type="button" class="_button" :class="$style.signin" data-testid="welcome-signin" @click="openAuthentication('signin')">{{ i18n.ts._authPage.signinAction }}</button>
			<button type="button" class="_button" :class="$style.signup" data-testid="welcome-signup" @click="openAuthentication('signup')">{{ i18n.ts._authPage.signupTab }}</button>
		</div>
	</div>
	<slot name="footer"></slot>
</section>
</template>

<script lang="ts" setup>
import { instanceName } from '@@/js/config.js';
import { i18n } from '@/i18n.js';
import { instance } from '@/instance.js';
import { instanceIconUrl, instanceWordmarkUrl } from '@/utility/instance-branding.js';
import { openAuthentication } from '@/utility/authentication-dialog.js';

defineProps<{
	fullPage?: boolean;
}>();
</script>

<style lang="scss" module>
@use '@/styles/layout.scss' as layout;

.root {
	box-sizing: border-box;
	width: min(420px, 100%);
	margin-inline: auto;
	color: var(--MI_THEME-fg);
	text-align: center;
}

.fullPage {
	display: flex;
	flex: 1;
	flex-direction: column;
	width: min(480px, 100%);

	.contents {
		margin-block: auto;
		padding-block: 56px;
	}
}

.brand {
	display: flex;
	align-items: center;
	justify-content: center;
	gap: 12px;
	min-height: 48px;
}

.icon {
	flex-shrink: 0;
	width: 48px;
	height: 48px;
	object-fit: contain;
	border-radius: max(12px, var(--MI-cardRadius));
}

.wordmark {
	max-width: 100%;
	max-height: 48px;
	object-fit: contain;
}

.name {
	min-width: 0;
	font-size: layout.to-rem(22px);
	font-weight: 600;
	line-height: 1.4;
	overflow-wrap: anywhere;
}

.contents {
	padding-top: 40px;
}

.entrance {
	display: grid;
	place-items: center;
	width: 64px;
	height: 64px;
	margin-inline: auto;
	border-radius: 50%;
	background: color-mix(in srgb, var(--MI_THEME-accent) 8%, transparent);
	color: color-mix(in srgb, var(--MI_THEME-accent) 80%, var(--MI_THEME-bg));
	font-size: layout.to-rem(30px);
}

.title {
	margin: 24px 0 0;
	font-size: clamp(1.45rem, 4vw, 1.75rem);
	font-weight: 600;
	line-height: 1.5;
	text-wrap: balance;
	overflow-wrap: anywhere;
}

.description {
	margin: 12px 0 0;
	color: var(--MI_THEME-fgTransparentWeak);
	font-size: 1rem;
	line-height: 1.8;
	text-wrap: balance;
}

.actions {
	display: grid;
	width: min(360px, 100%);
	margin: 28px auto 0;
	grid-template-columns: repeat(2, minmax(0, 1fr));
	gap: 12px;
}

.signin, .signup {
	display: flex;
	align-items: center;
	justify-content: center;
	box-sizing: border-box;
	width: 100%;
	min-width: 0;
	min-height: 48px;
	padding: 12px 20px;
	border: var(--MI-dividerWidth) solid transparent;
	border-radius: max(10px, var(--MI-radius));
	font-size: 1rem;
	font-weight: 500;
	line-height: 1.4;
	overflow-wrap: anywhere;
	transition: background-color 150ms ease;
	&:focus-visible { outline: 2px solid var(--MI_THEME-focus); outline-offset: 3px; }
	@media (prefers-reduced-motion: reduce) { transition: none; }
}

.signin {
	background: var(--MI_THEME-accent);
	color: var(--MI_THEME-fgOnAccent);
	&:hover { background: var(--MI_THEME-accentHover, var(--MI_THEME-accent)); }
	&:active { background: var(--MI_THEME-accentActive, var(--MI_THEME-accent)); }
}

.signup {
	border-color: color-mix(in srgb, var(--MI_THEME-accent) 45%, transparent);
	background: transparent;
	color: var(--MI_THEME-accent);
	&:hover { background: var(--MI_THEME-accentedBg); }
	&:active { background: color-mix(in srgb, var(--MI_THEME-accent) 15%, transparent); }
}
</style>

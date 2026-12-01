<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<XSetup v-if="instance.requireSetup"/>
<main v-else :class="$style.root" data-testid="welcome-entry">
	<img v-if="background" :class="$style.background" :src="background" alt="" data-image-fade="off" fetchpriority="high" @error="onBackgroundError"/>
	<header :class="$style.header">
		<div :class="$style.brand" data-testid="entrance-brand">
			<img v-if="instanceWordmarkUrl" :class="$style.wordmark" :src="instanceWordmarkUrl" :alt="instance.name || instanceName"/>
			<template v-else>
				<img :class="$style.logo" :src="instanceIconUrl" width="36" height="36" alt=""/>
				<span>{{ instance.name || instanceName }}</span>
			</template>
		</div>
		<MkA to="/about">{{ i18n.ts._aboutSite.title }}</MkA>
	</header>
	<section :class="$style.intro">
		<h1>{{ instance.name || instanceName }}</h1>
		<p>{{ i18n.ts._authPage.tagline }}</p>
		<div :class="$style.actions">
			<MkButton large primary data-testid="welcome-signin" @click="openAuthentication('signin')">{{ i18n.ts._authPage.signinAction }}</MkButton>
			<MkButton large data-testid="welcome-signup" @click="openAuthentication('signup')">{{ i18n.ts._authPage.signupTab }}</MkButton>
		</div>
	</section>
	<nav :class="$style.links" :aria-label="i18n.ts.instanceInfo">
		<a :href="instance.tosUrl || '/terms-of-service'" target="_blank" rel="noopener noreferrer">{{ i18n.ts._signup.userAgreement }}</a>
		<a :href="instance.privacyPolicyUrl || '/privacy-policy'" target="_blank" rel="noopener noreferrer">{{ i18n.ts.privacyPolicy }}</a>
	</nav>
</main>
</template>

<script lang="ts" setup>
import { computed, ref } from 'vue';
import { instanceName } from '@@/js/config.js';
import XSetup from './welcome.setup.vue';
import MkButton from '@/components/MkButton.vue';
import { i18n } from '@/i18n.js';
import { instance } from '@/instance.js';
import { definePage } from '@/page.js';
import { openAuthentication } from '@/utility/authentication-dialog.js';
import { instanceIconUrl, instanceWordmarkUrl } from '@/utility/instance-branding.js';

const defaultBackground = '/client-assets/sample/3-2.jpg';
const failedImages = ref(new Set<string>());
const background = computed(() => [instance.backgroundImageUrl, defaultBackground].find(url => url && !failedImages.value.has(url)));

function onBackgroundError(event: Event) {
	const url = (event.currentTarget as HTMLImageElement).getAttribute('src');
	if (url) failedImages.value.add(url);
}

definePage(() => ({ title: i18n.ts._authPage.welcomeTitle, icon: null }));
</script>

<style lang="scss" module>
.root {
	position: relative;
	isolation: isolate;
	display: grid;
	grid-template-rows: auto minmax(5rem, 1fr) auto auto;
	box-sizing: border-box;
	min-height: 100%;
	overflow: clip;
	background: var(--MI_THEME-bg);
	color: var(--MI_THEME-fg);
	--inset: max(6%, env(safe-area-inset-left), env(safe-area-inset-right));
	a:focus-visible { outline: 2px solid var(--MI_THEME-focus); outline-offset: 3px; }
}

.background {
	position: absolute;
	inset: 0;
	z-index: -1;
	width: 100%;
	height: 100%;
	object-fit: cover;
	object-position: center 45%;
	pointer-events: none;
}

.header, .brand, .actions, .links {
	display: flex;
	align-items: center;
	flex-wrap: wrap;
}

.header {
	justify-content: space-between;
	gap: 8px 20px;
	padding: max(8px, env(safe-area-inset-top)) var(--inset) 8px;
	background: color-mix(in srgb, var(--MI_THEME-bg) 94%, transparent);
	> a { display: flex; align-items: center; min-height: 44px; }
}

.brand { max-width: 100%; min-height: 44px; gap: 10px; font-weight: 600; overflow-wrap: anywhere; }
.logo { object-fit: contain; border-radius: var(--MI-radius); }
.wordmark { max-width: 100%; height: 36px; object-fit: contain; }

.intro {
	grid-row: 3;
	padding: 2.25rem var(--inset);
	background: color-mix(in srgb, var(--MI_THEME-bg) 93%, transparent);
	h1 { margin: 0; font-size: 2.75rem; line-height: 1.2; overflow-wrap: anywhere; }
	p { margin: 0.65rem 0 1.4rem; line-height: 1.6; }
}

.actions { gap: 12px; }
.actions > button { min-width: min(7rem, 100%); max-width: 100%; border-radius: var(--MI-radius); }
.links {
	grid-row: 4;
	gap: 0 20px;
	padding: 4px var(--inset) max(4px, env(safe-area-inset-bottom));
	border-top: var(--MI-divider);
	background: var(--MI_THEME-bg);
	font-size: .85rem;
	line-height: 1.5;
	> a { display: grid; align-items: center; min-height: 44px; }
	> a:hover { text-decoration: underline; }
}

@media (max-width: 600px) {
	.intro { padding-block: 1.5rem; }
	.intro h1 { font-size: 2.1rem; }
}
</style>

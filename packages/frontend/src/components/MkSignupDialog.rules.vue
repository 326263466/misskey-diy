<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<div class="_gaps_s">
	<div :class="$style.agreement">
		<input :id="consentId" v-model="agreed" type="checkbox" required :aria-labelledby="labelId" data-testid="signup-consent">
		<I18n :src="i18n.locale._signup.agreementLabel">
			<template #consent><label :id="labelId" :for="consentId">{{ i18n.ts._signup.consent }}</label></template>
			<template #agreement>
				<a :href="instance.tosUrl || '/terms-of-service'" class="_link" target="_blank" rel="noopener noreferrer" data-testid="signup-user-agreement">{{ i18n.ts._signup.userAgreement }}</a>
			</template>
			<template #privacy>
				<a :href="instance.privacyPolicyUrl || '/privacy-policy'" class="_link" target="_blank" rel="noopener noreferrer">{{ i18n.ts.privacyPolicy }}</a>
			</template>
		</I18n>
	</div>
</div>
</template>

<script lang="ts" setup>
import { useId } from 'vue';
import { instance } from '@/instance.js';
import { i18n } from '@/i18n.js';

const agreed = defineModel<boolean>({ required: true });
const consentId = useId();
const labelId = useId();
</script>

<style lang="scss" module>
.agreement {
	display: flex;
	align-items: flex-start;
	gap: .45em;
	font-size: .85em;
	line-height: 1.55;
	overflow-wrap: anywhere;

	> input {
		width: 1em;
		height: 1em;
		flex: none;
		margin: .25em 0 0;
		accent-color: var(--MI-authAccent, var(--MI_THEME-accent));
		cursor: pointer;
	}

	label {
		cursor: pointer;
	}

	a {
		color: var(--MI_THEME-link);
		text-decoration: underline;
		text-underline-offset: .15em;
	}
}
</style>

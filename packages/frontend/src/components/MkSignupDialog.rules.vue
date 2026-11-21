<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<div>
	<div class="_spacer _spacerCard">
		<div :class="$style.sections">
			<MkInfo v-if="instance.disableRegistration" warn>{{ i18n.ts.invitationRequiredToRegister }}</MkInfo>

			<MkFolder v-if="availableServerRules" :defaultOpen="true">
				<template #label>{{ i18n.ts.serverRules }}</template>
				<template #suffix><i v-if="agreeServerRules" class="ti ti-check" style="color: var(--MI_THEME-success)"></i></template>

				<ol class="_gaps_s" :class="$style.rules">
					<li v-for="item in serverRules" :class="$style.rule"><div v-tooltip="item.title" :class="$style.ruleText" :title="item.title" v-html="item.html"></div></li>
				</ol>

				<MkSwitch v-model="agreeServerRules" :class="$style.agree">{{ i18n.ts.agree }}</MkSwitch>
			</MkFolder>

			<MkFolder v-if="availableTos || availablePrivacyPolicy" :defaultOpen="true">
				<template #label>{{ tosPrivacyPolicyLabel }}</template>
				<template #suffix><i v-if="agreeTosAndPrivacyPolicy" class="ti ti-check" style="color: var(--MI_THEME-success)"></i></template>
				<div class="_gaps_s">
					<div v-if="availableTos"><a :href="instance.tosUrl ?? undefined" class="_link" target="_blank">{{ i18n.ts.termsOfService }} <i class="ti ti-external-link"></i></a></div>
					<div v-if="availablePrivacyPolicy"><a :href="instance.privacyPolicyUrl ?? undefined" class="_link" target="_blank">{{ i18n.ts.privacyPolicy }} <i class="ti ti-external-link"></i></a></div>
				</div>

				<MkSwitch v-model="agreeTosAndPrivacyPolicy" :class="$style.agree">{{ i18n.ts.agree }}</MkSwitch>
			</MkFolder>

			<div class="_panel" :class="$style.notes">
				<MkA to="/usage-notes" class="_link" @click="onNotesClick">{{ i18n.ts.basicNotesBeforeCreateAccount }} <i class="ti ti-chevron-right" aria-hidden="true"></i></MkA>

				<MkSwitch v-model="agreeNote" :class="$style.agree" data-testid="signup-rules-notes-agree">{{ i18n.ts.agree }}</MkSwitch>
			</div>

			<div class="_buttonsCenter">
				<MkButton inline rounded @click="emit('cancel')">{{ i18n.ts.cancel }}</MkButton>
				<MkButton inline primary rounded gradate :disabled="!agreed" data-testid="signup-rules-continue" @click="emit('done')">{{ i18n.ts.continue }} <i class="ti ti-arrow-right"></i></MkButton>
			</div>
		</div>
	</div>
</div>
</template>

<script lang="ts" setup>
import { computed, ref } from 'vue';
import { instance } from '@/instance.js';
import { i18n } from '@/i18n.js';
import MkButton from '@/components/MkButton.vue';
import MkFolder from '@/components/MkFolder.vue';
import MkSwitch from '@/components/MkSwitch.vue';
import MkInfo from '@/components/MkInfo.vue';

const availableServerRules = instance.serverRules.length > 0;
const availableTos = instance.tosUrl != null && instance.tosUrl !== '';
const availablePrivacyPolicy = instance.privacyPolicyUrl != null && instance.privacyPolicyUrl !== '';

const serverRules = computed(() => {
	const parser = new DOMParser();
	return instance.serverRules.map(html => ({
		html,
		title: parser.parseFromString(html, 'text/html').body.textContent ?? '',
	}));
});

const agreeServerRules = ref(false);
const agreeTosAndPrivacyPolicy = ref(false);
const agreeNote = ref(false);

const agreed = computed(() => {
	return (!availableServerRules || agreeServerRules.value) && ((!availableTos && !availablePrivacyPolicy) || agreeTosAndPrivacyPolicy.value) && agreeNote.value;
});

const emit = defineEmits<{
	(ev: 'cancel'): void;
	(ev: 'done'): void;
}>();

const tosPrivacyPolicyLabel = computed(() => {
	if (availableTos && availablePrivacyPolicy) {
		return i18n.ts.tosAndPrivacyPolicy;
	} else if (availableTos) {
		return i18n.ts.termsOfService;
	} else if (availablePrivacyPolicy) {
		return i18n.ts.privacyPolicy;
	} else {
		return '';
	}
});

function onNotesClick(event: MouseEvent) {
	if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
	emit('cancel');
}
</script>

<style lang="scss" module>
.sections {
	display: flex;
	flex-direction: column;
	gap: var(--MI-cardGap);
}

.agree {
	margin-top: 10px;
}

.notes {
	padding: var(--MI-cardPadding);
	background: var(--MI_THEME-folderHeaderBg);
}

.rules {
	counter-reset: item;
	list-style: none;
	padding: 0;
	margin: 0;
}

.rule {
	display: flex;
	gap: 8px;
	white-space: nowrap;

	&::before {
		flex-shrink: 0;
		display: flex;
		position: sticky;
		top: calc(var(--MI-stickyTop, 0px) + 8px);
		counter-increment: item;
		content: counter(item);
		width: 24px;
		height: 24px;
		line-height: 24px;
		background-color: var(--MI_THEME-accentedBg);
		color: var(--MI_THEME-accent);
		font-size: 12px;
		font-weight: bold;
		align-items: center;
		justify-content: center;
		border-radius: 999px;
	}
}

.ruleText {
	min-width: 0;
	padding-top: 2px;
	overflow: hidden;
	text-overflow: ellipsis;
}
</style>

<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<PageWithHeader v-model:tab="tab" :tabs="tabs" contentCard>
	<div class="_pageBody">
		<SearchMarker path="/admin/security" :label="i18n.ts._adminMenu.security" :keywords="['security']" icon="ti ti-lock" :inlining="['botProtection']">
			<XBotProtection v-if="tab === 'botProtection'"/>

			<SearchMarker v-else-if="tab === 'sensitiveMedia'" :keywords="['sensitive', 'media', 'detection']">
				<section :class="$style.section">
					<div class="_gaps_m">
						<div :class="$style.description"><SearchText>{{ i18n.ts._sensitiveMediaDetection.description }}</SearchText></div>

						<MkInfo warn><SearchText>{{ i18n.ts._sensitiveMediaDetection.externalServiceInfo }}</SearchText></MkInfo>

						<MkRadios
							v-model="sensitiveMediaDetectionForm.state.sensitiveMediaDetection"
							:options="[
								{ value: 'none', label: i18n.ts.none },
								{ value: 'all', label: i18n.ts.all },
								{ value: 'local', label: i18n.ts.localOnly },
								{ value: 'remote', label: i18n.ts.remoteOnly },
							]"
						>
						</MkRadios>

						<SearchMarker :keywords="['api', 'url', 'endpoint', 'sensitive']">
							<MkInput v-model="sensitiveMediaDetectionForm.state.sensitiveMediaDetectionApiUrl" type="url">
								<template #label><SearchLabel>{{ i18n.ts._sensitiveMediaDetection.apiUrl }}</SearchLabel></template>
								<template #caption><SearchText>{{ i18n.ts._sensitiveMediaDetection.apiUrlDescription }}</SearchText></template>
							</MkInput>
						</SearchMarker>

						<SearchMarker :keywords="['api', 'key', 'token', 'sensitive']">
							<MkInput v-model="sensitiveMediaDetectionForm.state.sensitiveMediaDetectionApiKey" type="password" autocomplete="new-password">
								<template #prefix><i class="ti ti-key"></i></template>
								<template #label><SearchLabel>{{ i18n.ts._sensitiveMediaDetection.apiKey }}</SearchLabel></template>
								<template #caption><SearchText>{{ i18n.ts._sensitiveMediaDetection.apiKeyDescription }}</SearchText></template>
							</MkInput>
						</SearchMarker>

						<SearchMarker :keywords="['timeout', 'sensitive']">
							<MkInput v-model="sensitiveMediaDetectionForm.state.sensitiveMediaDetectionTimeout" type="number" :min="1">
								<template #label><SearchLabel>{{ i18n.ts._sensitiveMediaDetection.timeout }}</SearchLabel></template>
								<template #caption><SearchText>{{ i18n.ts._sensitiveMediaDetection.timeoutDescription }}</SearchText></template>
							</MkInput>
						</SearchMarker>

						<SearchMarker :keywords="['max', 'images', 'chunk', 'sensitive']">
							<MkInput v-model="sensitiveMediaDetectionForm.state.sensitiveMediaDetectionMaxImagesPerRequest" type="number" :min="1">
								<template #label><SearchLabel>{{ i18n.ts._sensitiveMediaDetection.maxImagesPerRequest }}</SearchLabel></template>
								<template #caption><SearchText>{{ i18n.ts._sensitiveMediaDetection.maxImagesPerRequestDescription }}</SearchText></template>
							</MkInput>
						</SearchMarker>

						<SearchMarker :keywords="['sensitivity']">
							<MkRange v-model="sensitiveMediaDetectionForm.state.sensitiveMediaDetectionSensitivity" :min="0" :max="4" :step="1" :textConverter="(v) => `${v + 1}`">
								<template #label><SearchLabel>{{ i18n.ts._sensitiveMediaDetection.sensitivity }}</SearchLabel></template>
								<template #caption><SearchText>{{ i18n.ts._sensitiveMediaDetection.sensitivityDescription }}</SearchText></template>
							</MkRange>
						</SearchMarker>

						<SearchMarker :keywords="['video', 'analyze']">
							<MkSwitch v-model="sensitiveMediaDetectionForm.state.enableSensitiveMediaDetectionForVideos">
								<template #label><SearchLabel>{{ i18n.ts._sensitiveMediaDetection.analyzeVideos }}</SearchLabel><span class="_beta">{{ i18n.ts.beta }}</span></template>
								<template #caption><SearchText>{{ i18n.ts._sensitiveMediaDetection.analyzeVideosDescription }}</SearchText></template>
							</MkSwitch>
						</SearchMarker>

						<SearchMarker :keywords="['flag', 'automatically']">
							<MkSwitch v-model="sensitiveMediaDetectionForm.state.setSensitiveFlagAutomatically">
								<template #label><SearchLabel>{{ i18n.ts._sensitiveMediaDetection.setSensitiveFlagAutomatically }}</SearchLabel> ({{ i18n.ts.notRecommended }})</template>
								<template #caption><SearchText>{{ i18n.ts._sensitiveMediaDetection.setSensitiveFlagAutomaticallyDescription }}</SearchText></template>
							</MkSwitch>
						</SearchMarker>
					</div>
					<div v-if="sensitiveMediaDetectionForm.modified.value" :class="$style.footer">
						<MkFormFooter :form="sensitiveMediaDetectionForm"/>
					</div>
				</section>
			</SearchMarker>

			<div v-else-if="tab === 'email'" class="_gaps_m">
				<SearchMarker :keywords="['email', 'validation']">
					<section :class="$style.section">
						<h3 :class="$style.sectionTitle"><SearchLabel>{{ i18n.ts._serverSettings.activeEmailValidation }}</SearchLabel></h3>
						<div class="_gaps_m">
							<div :class="$style.description"><SearchText>{{ i18n.ts.activeEmailValidationDescription }}</SearchText></div>

							<SearchMarker>
								<MkSwitch v-model="emailValidationForm.state.enableActiveEmailValidation">
									<template #label><SearchLabel>{{ i18n.ts.enable }}</SearchLabel></template>
								</MkSwitch>
							</SearchMarker>

							<SearchMarker>
								<MkSwitch v-model="emailValidationForm.state.enableVerifymailApi">
									<template #label><SearchLabel>{{ i18n.tsx._serverSettings.useXApi({ x: 'Verifymail.io' }) }}</SearchLabel></template>
								</MkSwitch>
							</SearchMarker>

							<SearchMarker>
								<MkInput v-model="emailValidationForm.state.verifymailAuthKey">
									<template #prefix><i class="ti ti-key"></i></template>
									<template #label><SearchLabel>{{ i18n.tsx._serverSettings.xApiAuthKey({ x: 'Verifymail.io' }) }}</SearchLabel></template>
								</MkInput>
							</SearchMarker>

							<SearchMarker>
								<MkSwitch v-model="emailValidationForm.state.enableTruemailApi">
									<template #label><SearchLabel>{{ i18n.tsx._serverSettings.useXApi({ x: 'TrueMail' }) }}</SearchLabel></template>
								</MkSwitch>
							</SearchMarker>

							<SearchMarker>
								<MkInput v-model="emailValidationForm.state.truemailInstance">
									<template #prefix><i class="ti ti-key"></i></template>
									<template #label><SearchLabel>{{ i18n.tsx._serverSettings.xApiEndpoint({ x: 'TrueMail' }) }}</SearchLabel></template>
								</MkInput>
							</SearchMarker>

							<SearchMarker>
								<MkInput v-model="emailValidationForm.state.truemailAuthKey">
									<template #prefix><i class="ti ti-key"></i></template>
									<template #label><SearchLabel>{{ i18n.tsx._serverSettings.xApiAuthKey({ x: 'TrueMail' }) }}</SearchLabel></template>
								</MkInput>
							</SearchMarker>
						</div>
						<div v-if="emailValidationForm.modified.value" :class="$style.footer">
							<MkFormFooter :form="emailValidationForm"/>
						</div>
					</section>
				</SearchMarker>

				<SearchMarker :keywords="['banned', 'email', 'domains', 'blacklist']">
					<section :class="$style.section">
						<h3 :class="$style.sectionTitle"><SearchLabel>{{ i18n.ts._serverSettings.bannedEmailDomains }}</SearchLabel></h3>
						<div class="_gaps_m">
							<SearchMarker>
								<MkTextarea v-model="bannedEmailDomainsForm.state.bannedEmailDomains">
									<template #label><SearchLabel>{{ i18n.ts._serverSettings.bannedEmailDomainsList }}</SearchLabel></template>
								</MkTextarea>
							</SearchMarker>
						</div>
						<div v-if="bannedEmailDomainsForm.modified.value" :class="$style.footer">
							<MkFormFooter :form="bannedEmailDomainsForm"/>
						</div>
					</section>
				</SearchMarker>
			</div>

			<SearchMarker v-else :keywords="['log', 'ipAddress']">
				<section :class="$style.section">
					<div class="_gaps_m">
						<SearchMarker>
							<MkSwitch v-model="ipLoggingForm.state.enableIpLogging">
								<template #label><SearchLabel>{{ i18n.ts._serverSettings.logIpAddress }}</SearchLabel></template>
							</MkSwitch>
						</SearchMarker>
					</div>
					<div v-if="ipLoggingForm.modified.value" :class="$style.footer">
						<MkFormFooter :form="ipLoggingForm"/>
					</div>
				</section>
			</SearchMarker>
		</SearchMarker>
	</div>
</PageWithHeader>
</template>

<script lang="ts" setup>
import { ref } from 'vue';
import XBotProtection from './bot-protection.vue';
import MkRadios from '@/components/MkRadios.vue';
import MkSwitch from '@/components/MkSwitch.vue';
import MkRange from '@/components/MkRange.vue';
import MkInput from '@/components/MkInput.vue';
import MkTextarea from '@/components/MkTextarea.vue';
import MkInfo from '@/components/MkInfo.vue';
import * as os from '@/os.js';
import { misskeyApi } from '@/utility/misskey-api.js';
import { fetchInstance } from '@/instance.js';
import { i18n } from '@/i18n.js';
import { definePage } from '@/page.js';
import { useForm } from '@/composables/use-form.js';
import MkFormFooter from '@/components/MkFormFooter.vue';

const tab = ref<'botProtection' | 'sensitiveMedia' | 'email' | 'ipLogging'>('botProtection');
const tabs = [
	{ key: 'botProtection', title: i18n.ts.botProtection },
	{ key: 'sensitiveMedia', title: i18n.ts.sensitiveMediaDetection },
	{ key: 'email', title: i18n.ts._serverSettings.activeEmailValidation },
	{ key: 'ipLogging', title: i18n.ts._serverSettings.logIpAddress },
];

const meta = await misskeyApi('admin/meta');

const sensitiveMediaDetectionForm = useForm({
	sensitiveMediaDetection: meta.sensitiveMediaDetection,
	sensitiveMediaDetectionSensitivity: meta.sensitiveMediaDetectionSensitivity === 'veryLow' ? 0 :
	meta.sensitiveMediaDetectionSensitivity === 'low' ? 1 :
	meta.sensitiveMediaDetectionSensitivity === 'medium' ? 2 :
	meta.sensitiveMediaDetectionSensitivity === 'high' ? 3 :
	meta.sensitiveMediaDetectionSensitivity === 'veryHigh' ? 4 : 0,
	setSensitiveFlagAutomatically: meta.setSensitiveFlagAutomatically,
	enableSensitiveMediaDetectionForVideos: meta.enableSensitiveMediaDetectionForVideos,
	sensitiveMediaDetectionApiUrl: meta.sensitiveMediaDetectionApiUrl,
	sensitiveMediaDetectionApiKey: meta.sensitiveMediaDetectionApiKey,
	sensitiveMediaDetectionTimeout: meta.sensitiveMediaDetectionTimeout,
	sensitiveMediaDetectionMaxImagesPerRequest: meta.sensitiveMediaDetectionMaxImagesPerRequest,
}, async (state) => {
	await os.apiWithDialog('admin/update-meta', {
		sensitiveMediaDetection: state.sensitiveMediaDetection,
		sensitiveMediaDetectionSensitivity:
			state.sensitiveMediaDetectionSensitivity === 0 ? 'veryLow' :
			state.sensitiveMediaDetectionSensitivity === 1 ? 'low' :
			state.sensitiveMediaDetectionSensitivity === 2 ? 'medium' :
			state.sensitiveMediaDetectionSensitivity === 3 ? 'high' :
			state.sensitiveMediaDetectionSensitivity === 4 ? 'veryHigh' :
			null as never,
		setSensitiveFlagAutomatically: state.setSensitiveFlagAutomatically,
		enableSensitiveMediaDetectionForVideos: state.enableSensitiveMediaDetectionForVideos,
		sensitiveMediaDetectionApiUrl: state.sensitiveMediaDetectionApiUrl,
		sensitiveMediaDetectionApiKey: state.sensitiveMediaDetectionApiKey,
		sensitiveMediaDetectionTimeout: state.sensitiveMediaDetectionTimeout,
		sensitiveMediaDetectionMaxImagesPerRequest: state.sensitiveMediaDetectionMaxImagesPerRequest,
	});
	fetchInstance(true);
});

const ipLoggingForm = useForm({
	enableIpLogging: meta.enableIpLogging,
}, async (state) => {
	await os.apiWithDialog('admin/update-meta', {
		enableIpLogging: state.enableIpLogging,
	});
	fetchInstance(true);
});

const emailValidationForm = useForm({
	enableActiveEmailValidation: meta.enableActiveEmailValidation,
	enableVerifymailApi: meta.enableVerifymailApi,
	verifymailAuthKey: meta.verifymailAuthKey,
	enableTruemailApi: meta.enableTruemailApi,
	truemailInstance: meta.truemailInstance,
	truemailAuthKey: meta.truemailAuthKey,
}, async (state) => {
	await os.apiWithDialog('admin/update-meta', {
		enableActiveEmailValidation: state.enableActiveEmailValidation,
		enableVerifymailApi: state.enableVerifymailApi,
		verifymailAuthKey: state.verifymailAuthKey,
		enableTruemailApi: state.enableTruemailApi,
		truemailInstance: state.truemailInstance,
		truemailAuthKey: state.truemailAuthKey,
	});
	fetchInstance(true);
});

const bannedEmailDomainsForm = useForm({
	bannedEmailDomains: meta.bannedEmailDomains?.join('\n') || '',
}, async (state) => {
	await os.apiWithDialog('admin/update-meta', {
		bannedEmailDomains: state.bannedEmailDomains.split('\n'),
	});
	fetchInstance(true);
});

definePage(() => ({
	title: i18n.ts._adminMenu.security,
	icon: 'ti ti-lock',
}));
</script>

<style lang="scss" module>
.section {
	max-width: 760px;
}

.section + .section {
	padding-top: var(--MI-margin);
	border-top: var(--MI-divider);
}

.sectionTitle {
	margin: 0 0 12px;
	font-size: 0.95em;
	font-weight: 600;
	color: var(--MI_THEME-fg);
}

.description {
	color: var(--MI_THEME-fgTransparentWeak);
}

.footer {
	margin-top: 16px;
	padding-top: 12px;
	border-top: var(--MI-divider);
}
</style>

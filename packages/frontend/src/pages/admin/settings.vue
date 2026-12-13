<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<PageWithHeader v-model:tab="tab" :tabs="tabs" contentCard>
	<template #header-actions>
		<div class="_adminToolbar _adminHeaderToolbar">
			<MkButton small @click="openSetupWizard">{{ i18n.ts._serverSettings.openSetupWizard }}</MkButton>
		</div>
	</template>
	<div class="_pageBody">
		<SearchMarker path="/admin/settings" :label="i18n.ts.general" :keywords="['general', 'settings']" icon="ti ti-settings">
			<SearchMarker v-if="tab === 'info'" :keywords="['information', 'meta']">
				<section :class="$style.section">
					<div class="_gaps">
						<FormSplit :minWidth="280">
							<SearchMarker :keywords="['name']">
								<MkInput v-model="infoForm.state.name">
									<template #label><SearchLabel>{{ i18n.ts.instanceName }}</SearchLabel><span v-if="infoForm.modifiedStates.name" class="_modified">{{ i18n.ts.modified }}</span></template>
								</MkInput>
							</SearchMarker>

							<SearchMarker :keywords="['shortName']">
								<MkInput v-model="infoForm.state.shortName">
									<template #label><SearchLabel>{{ i18n.ts._serverSettings.shortName }}</SearchLabel> ({{ i18n.ts.optional }})<span v-if="infoForm.modifiedStates.shortName" class="_modified">{{ i18n.ts.modified }}</span></template>
									<template #caption><SearchText>{{ i18n.ts._serverSettings.shortNameDescription }}</SearchText></template>
								</MkInput>
							</SearchMarker>
						</FormSplit>

						<SearchMarker :keywords="['description']">
							<MkTextarea v-model="infoForm.state.description">
								<template #label><SearchLabel>{{ i18n.ts.instanceDescription }}</SearchLabel><span v-if="infoForm.modifiedStates.description" class="_modified">{{ i18n.ts.modified }}</span></template>
							</MkTextarea>
						</SearchMarker>

						<FormSplit :minWidth="280">
							<SearchMarker :keywords="['maintainer', 'name']">
								<MkInput v-model="infoForm.state.maintainerName">
									<template #label><SearchLabel>{{ i18n.ts.maintainerName }}</SearchLabel><span v-if="infoForm.modifiedStates.maintainerName" class="_modified">{{ i18n.ts.modified }}</span></template>
								</MkInput>
							</SearchMarker>

							<SearchMarker :keywords="['maintainer', 'email', 'contact']">
								<MkInput v-model="infoForm.state.maintainerEmail" type="email">
									<template #label><SearchLabel>{{ i18n.ts.maintainerEmail }}</SearchLabel><span v-if="infoForm.modifiedStates.maintainerEmail" class="_modified">{{ i18n.ts.modified }}</span></template>
									<template #prefix><i class="ti ti-mail"></i></template>
								</MkInput>
							</SearchMarker>
						</FormSplit>

						<FormSplit :minWidth="280">
							<SearchMarker :keywords="['tos', 'termsOfService']">
								<MkInput v-model="infoForm.state.tosUrl" type="url">
									<template #label><SearchLabel>{{ i18n.ts.tosUrl }}</SearchLabel><span v-if="infoForm.modifiedStates.tosUrl" class="_modified">{{ i18n.ts.modified }}</span></template>
									<template #prefix><i class="ti ti-link"></i></template>
								</MkInput>
							</SearchMarker>

							<SearchMarker :keywords="['privacyPolicy']">
								<MkInput v-model="infoForm.state.privacyPolicyUrl" type="url">
									<template #label><SearchLabel>{{ i18n.ts.privacyPolicyUrl }}</SearchLabel><span v-if="infoForm.modifiedStates.privacyPolicyUrl" class="_modified">{{ i18n.ts.modified }}</span></template>
									<template #prefix><i class="ti ti-link"></i></template>
								</MkInput>
							</SearchMarker>
						</FormSplit>

						<FormSplit :minWidth="280">
							<SearchMarker :keywords="['inquiry', 'contact', 'support', 'qq']">
								<MkInput v-model="infoForm.state.inquiryUrl" type="text">
									<template #label><SearchLabel>{{ i18n.ts._serverSettings.inquiryUrl }}</SearchLabel><span v-if="infoForm.modifiedStates.inquiryUrl" class="_modified">{{ i18n.ts.modified }}</span></template>
									<template #caption><SearchText>{{ i18n.ts._serverSettings.inquiryUrlDescription }}</SearchText></template>
									<template #prefix><i class="ti ti-link"></i></template>
								</MkInput>
							</SearchMarker>

							<SearchMarker :keywords="['repository', 'url']">
								<MkInput v-model="infoForm.state.repositoryUrl" type="url">
									<template #label><SearchLabel>{{ i18n.ts.repositoryUrl }}</SearchLabel><span v-if="infoForm.modifiedStates.repositoryUrl" class="_modified">{{ i18n.ts.modified }}</span></template>
									<template #caption><SearchText>{{ i18n.ts.repositoryUrlDescription }}</SearchText></template>
									<template #prefix><i class="ti ti-link"></i></template>
								</MkInput>
							</SearchMarker>
						</FormSplit>

						<MkInfo v-if="!instance.providesTarball && !infoForm.state.repositoryUrl" warn>
							{{ i18n.ts.repositoryUrlOrTarballRequired }}
						</MkInfo>

						<SearchMarker :keywords="['impressum', 'legalNotice']">
							<MkInput v-model="infoForm.state.impressumUrl" type="url">
								<template #label><SearchLabel>{{ i18n.ts.impressumUrl }}</SearchLabel><span v-if="infoForm.modifiedStates.impressumUrl" class="_modified">{{ i18n.ts.modified }}</span></template>
								<template #caption><SearchText>{{ i18n.ts.impressumDescription }}</SearchText></template>
								<template #prefix><i class="ti ti-link"></i></template>
							</MkInput>
						</SearchMarker>

						<FormSplit :minWidth="280">
							<SearchMarker :keywords="['app', 'download', 'client', 'banner']">
								<MkInput v-model="infoForm.state.appDownloadUrl" type="url">
									<template #label><SearchLabel>{{ i18n.ts._serverSettings.appDownloadUrl }}</SearchLabel><span v-if="infoForm.modifiedStates.appDownloadUrl" class="_modified">{{ i18n.ts.modified }}</span></template>
									<template #caption><SearchText>{{ i18n.ts._serverSettings.appDownloadUrlDescription }}</SearchText></template>
									<template #prefix><i class="ti ti-download"></i></template>
								</MkInput>
							</SearchMarker>

							<SearchMarker :keywords="['group', 'chat', 'room', 'community', 'banner']">
								<MkInput v-model="infoForm.state.communityGroupChatRoomId" type="text">
									<template #label><SearchLabel>{{ i18n.ts._serverSettings.communityGroupChatRoomId }}</SearchLabel><span v-if="infoForm.modifiedStates.communityGroupChatRoomId" class="_modified">{{ i18n.ts.modified }}</span></template>
									<template #caption><SearchText>{{ i18n.ts._serverSettings.communityGroupChatRoomIdDescription }}</SearchText></template>
									<template #prefix><i class="ti ti-messages"></i></template>
								</MkInput>
							</SearchMarker>
						</FormSplit>
					</div>
					<div v-if="infoForm.modified.value" :class="$style.footer">
						<MkFormFooter :form="infoForm"/>
					</div>
				</section>
			</SearchMarker>

			<SearchMarker v-else-if="tab === 'pinnedUsers'" :keywords="['pinned', 'users']">
				<section :class="$style.section">
					<MkTextarea v-model="pinnedUsersForm.state.pinnedUsers">
						<template #label>{{ i18n.ts.pinnedUsers }}<span v-if="pinnedUsersForm.modifiedStates.pinnedUsers" class="_modified">{{ i18n.ts.modified }}</span></template>
						<template #caption><SearchText>{{ i18n.ts.pinnedUsersDescription }}</SearchText></template>
					</MkTextarea>
					<div v-if="pinnedUsersForm.modified.value" :class="$style.footer">
						<MkFormFooter :form="pinnedUsersForm"/>
					</div>
				</section>
			</SearchMarker>

			<SearchMarker v-else-if="tab === 'urlPreview'" :keywords="['url', 'preview']">
				<section :class="$style.section">
					<div class="_gaps">
						<SearchMarker>
							<MkSwitch v-model="urlPreviewForm.state.urlPreviewEnabled">
								<template #label><SearchLabel>{{ i18n.ts._urlPreviewSetting.enable }}</SearchLabel><span v-if="urlPreviewForm.modifiedStates.urlPreviewEnabled" class="_modified">{{ i18n.ts.modified }}</span></template>
							</MkSwitch>
						</SearchMarker>

						<template v-if="urlPreviewForm.state.urlPreviewEnabled">
							<SearchMarker :keywords="['allow', 'redirect']">
								<MkSwitch v-model="urlPreviewForm.state.urlPreviewAllowRedirect">
									<template #label><SearchLabel>{{ i18n.ts._urlPreviewSetting.allowRedirect }}</SearchLabel><span v-if="urlPreviewForm.modifiedStates.urlPreviewAllowRedirect" class="_modified">{{ i18n.ts.modified }}</span></template>
									<template #caption>{{ i18n.ts._urlPreviewSetting.allowRedirectDescription }}</template>
								</MkSwitch>
							</SearchMarker>

							<SearchMarker :keywords="['contentLength']">
								<MkSwitch v-model="urlPreviewForm.state.urlPreviewRequireContentLength">
									<template #label><SearchLabel>{{ i18n.ts._urlPreviewSetting.requireContentLength }}</SearchLabel><span v-if="urlPreviewForm.modifiedStates.urlPreviewRequireContentLength" class="_modified">{{ i18n.ts.modified }}</span></template>
									<template #caption>{{ i18n.ts._urlPreviewSetting.requireContentLengthDescription }}</template>
								</MkSwitch>
							</SearchMarker>

							<FormSplit :minWidth="280">
								<SearchMarker :keywords="['contentLength']">
									<MkInput v-model="urlPreviewForm.state.urlPreviewMaximumContentLength" type="number">
										<template #label><SearchLabel>{{ i18n.ts._urlPreviewSetting.maximumContentLength }}</SearchLabel><span v-if="urlPreviewForm.modifiedStates.urlPreviewMaximumContentLength" class="_modified">{{ i18n.ts.modified }}</span></template>
										<template #caption>{{ i18n.ts._urlPreviewSetting.maximumContentLengthDescription }}</template>
									</MkInput>
								</SearchMarker>

								<SearchMarker :keywords="['timeout']">
									<MkInput v-model="urlPreviewForm.state.urlPreviewTimeout" type="number">
										<template #label><SearchLabel>{{ i18n.ts._urlPreviewSetting.timeout }}</SearchLabel><span v-if="urlPreviewForm.modifiedStates.urlPreviewTimeout" class="_modified">{{ i18n.ts.modified }}</span></template>
										<template #caption>{{ i18n.ts._urlPreviewSetting.timeoutDescription }}</template>
									</MkInput>
								</SearchMarker>
							</FormSplit>

							<SearchMarker :keywords="['userAgent']">
								<MkInput v-model="urlPreviewForm.state.urlPreviewUserAgent" type="text">
									<template #label><SearchLabel>{{ i18n.ts._urlPreviewSetting.userAgent }}</SearchLabel><span v-if="urlPreviewForm.modifiedStates.urlPreviewUserAgent" class="_modified">{{ i18n.ts.modified }}</span></template>
									<template #caption>{{ i18n.ts._urlPreviewSetting.userAgentDescription }}</template>
								</MkInput>
							</SearchMarker>

							<div>
								<SearchMarker :keywords="['proxy']">
									<MkInput v-model="urlPreviewForm.state.urlPreviewSummaryProxyUrl" type="text">
										<template #label><SearchLabel>{{ i18n.ts._urlPreviewSetting.summaryProxy }}</SearchLabel><span v-if="urlPreviewForm.modifiedStates.urlPreviewSummaryProxyUrl" class="_modified">{{ i18n.ts.modified }}</span></template>
										<template #caption>[{{ i18n.ts.notUsePleaseLeaveBlank }}] {{ i18n.ts._urlPreviewSetting.summaryProxyDescription }}</template>
									</MkInput>
								</SearchMarker>

								<div :class="$style.subCaption">
									{{ i18n.ts._urlPreviewSetting.summaryProxyDescription2 }}
									<ul style="padding-left: 20px; margin: 4px 0">
										<li>{{ i18n.ts._urlPreviewSetting.timeout }} / key:timeout</li>
										<li>{{ i18n.ts._urlPreviewSetting.maximumContentLength }} / key:contentLengthLimit</li>
										<li>{{ i18n.ts._urlPreviewSetting.requireContentLength }} / key:contentLengthRequired</li>
										<li>{{ i18n.ts._urlPreviewSetting.userAgent }} / key:userAgent</li>
									</ul>
								</div>
							</div>

							<SearchMarker :keywords="['deny', 'list']">
								<MkTextarea v-model="urlPreviewForm.state.urlPreviewSensitiveList" tall>
									<template #label><SearchLabel>{{ i18n.ts.urlPreviewSensitiveList }}</SearchLabel><span v-if="urlPreviewForm.modifiedStates.urlPreviewSensitiveList" class="_modified">{{ i18n.ts.modified }}</span></template>
									<template #caption>{{ i18n.ts.urlPreviewSensitiveListDescription }}</template>
								</MkTextarea>
							</SearchMarker>
						</template>
					</div>
					<div v-if="urlPreviewForm.modified.value" :class="$style.footer">
						<MkFormFooter :form="urlPreviewForm"/>
					</div>
				</section>
			</SearchMarker>

			<SearchMarker v-else-if="tab === 'serviceWorker'" :keywords="['serviceWorker']">
				<section :class="$style.section">
					<div class="_gaps">
						<SearchMarker>
							<MkSwitch v-model="serviceWorkerForm.state.enableServiceWorker">
								<template #label><SearchLabel>{{ i18n.ts.enableServiceworker }}</SearchLabel><span v-if="serviceWorkerForm.modifiedStates.enableServiceWorker" class="_modified">{{ i18n.ts.modified }}</span></template>
								<template #caption><SearchText>{{ i18n.ts.serviceworkerInfo }}</SearchText></template>
							</MkSwitch>
						</SearchMarker>

						<template v-if="serviceWorkerForm.state.enableServiceWorker">
							<SearchMarker>
								<MkInput v-model="serviceWorkerForm.state.swPublicKey">
									<template #label><SearchLabel>{{ i18n.ts.publicKey }}</SearchLabel><span v-if="serviceWorkerForm.modifiedStates.swPublicKey" class="_modified">{{ i18n.ts.modified }}</span></template>
									<template #prefix><i class="ti ti-key"></i></template>
								</MkInput>
							</SearchMarker>

							<SearchMarker>
								<MkInput v-model="serviceWorkerForm.state.swPrivateKey">
									<template #label><SearchLabel>{{ i18n.ts.privateKey }}</SearchLabel><span v-if="serviceWorkerForm.modifiedStates.swPrivateKey" class="_modified">{{ i18n.ts.modified }}</span></template>
									<template #prefix><i class="ti ti-key"></i></template>
								</MkInput>
							</SearchMarker>
						</template>
					</div>
					<div v-if="serviceWorkerForm.modified.value" :class="$style.footer">
						<MkFormFooter :form="serviceWorkerForm"/>
					</div>
				</section>
			</SearchMarker>

			<SearchMarker v-else :keywords="['proxy', 'account']">
				<section :class="$style.section">
					<div class="_gaps">
						<MkInfo>{{ i18n.ts.proxyAccountDescription }}</MkInfo>

						<SearchMarker :keywords="['description']">
							<MkTextarea v-model="proxyAccountForm.state.description" :counterMaxLength="CONTENT_LIMITS.profileDescription" tall mfmAutocomplete :mfmPreview="true">
								<template #label><SearchLabel>{{ i18n.ts._profile.description }}</SearchLabel></template>
								<template #caption>{{ i18n.ts._profile.youCanIncludeHashtags }}</template>
							</MkTextarea>
						</SearchMarker>
					</div>
					<div v-if="proxyAccountForm.modified.value" :class="$style.footer">
						<MkFormFooter :form="proxyAccountForm" :canSaving="proxyDescriptionValid"/>
					</div>
				</section>
			</SearchMarker>
		</SearchMarker>
	</div>
</PageWithHeader>
</template>

<script lang="ts" setup>
import { computed, ref } from 'vue';
import { CONTENT_LIMITS } from 'misskey-js';
import MkSwitch from '@/components/MkSwitch.vue';
import MkInput from '@/components/MkInput.vue';
import MkTextarea from '@/components/MkTextarea.vue';
import MkInfo from '@/components/MkInfo.vue';
import FormSplit from '@/components/form/split.vue';
import * as os from '@/os.js';
import { misskeyApi } from '@/utility/misskey-api.js';
import { fetchInstance, instance } from '@/instance.js';
import { i18n } from '@/i18n.js';
import { definePage } from '@/page.js';
import MkButton from '@/components/MkButton.vue';
import { useForm } from '@/composables/use-form.js';
import MkFormFooter from '@/components/MkFormFooter.vue';

const tab = ref<'info' | 'pinnedUsers' | 'urlPreview' | 'serviceWorker' | 'proxyAccount'>('info');
const tabs = [
	{ key: 'info', title: i18n.ts.info },
	{ key: 'pinnedUsers', title: i18n.ts.pinnedUsers },
	{ key: 'urlPreview', title: i18n.ts._urlPreviewSetting.title },
	{ key: 'serviceWorker', title: 'ServiceWorker' },
	{ key: 'proxyAccount', title: i18n.ts.proxyAccount },
];

const meta = await misskeyApi('admin/meta');

const proxyAccount = await misskeyApi('users/show', { userId: meta.proxyAccountId });

const infoForm = useForm({
	name: meta.name ?? '',
	shortName: meta.shortName ?? '',
	description: meta.description ?? '',
	maintainerName: meta.maintainerName ?? '',
	maintainerEmail: meta.maintainerEmail ?? '',
	tosUrl: meta.tosUrl ?? '',
	privacyPolicyUrl: meta.privacyPolicyUrl ?? '',
	inquiryUrl: meta.inquiryUrl ?? '',
	repositoryUrl: meta.repositoryUrl ?? '',
	impressumUrl: meta.impressumUrl ?? '',
	appDownloadUrl: meta.appDownloadUrl ?? '',
	communityGroupChatRoomId: meta.communityGroupChatRoomId ?? '',
}, async (state) => {
	await os.apiWithDialog('admin/update-meta', {
		name: state.name,
		shortName: state.shortName === '' ? null : state.shortName,
		description: state.description,
		maintainerName: state.maintainerName,
		maintainerEmail: state.maintainerEmail,
		tosUrl: state.tosUrl,
		privacyPolicyUrl: state.privacyPolicyUrl,
		inquiryUrl: state.inquiryUrl,
		repositoryUrl: state.repositoryUrl,
		impressumUrl: state.impressumUrl,
		appDownloadUrl: state.appDownloadUrl.trim() === '' ? null : state.appDownloadUrl.trim(),
		communityGroupChatRoomId: state.communityGroupChatRoomId.trim() === '' ? null : state.communityGroupChatRoomId.trim(),
	});
	fetchInstance(true);
});

const pinnedUsersForm = useForm({
	pinnedUsers: meta.pinnedUsers.join('\n'),
}, async (state) => {
	await os.apiWithDialog('admin/update-meta', {
		pinnedUsers: state.pinnedUsers.split('\n'),
	});
	fetchInstance(true);
});

const serviceWorkerForm = useForm({
	enableServiceWorker: meta.enableServiceWorker,
	swPublicKey: meta.swPublickey ?? '',
	swPrivateKey: meta.swPrivateKey ?? '',
}, async (state) => {
	await os.apiWithDialog('admin/update-meta', {
		enableServiceWorker: state.enableServiceWorker,
		swPublicKey: state.swPublicKey,
		swPrivateKey: state.swPrivateKey,
	});
	fetchInstance(true);
});

const urlPreviewForm = useForm({
	urlPreviewEnabled: meta.urlPreviewEnabled,
	urlPreviewAllowRedirect: meta.urlPreviewAllowRedirect,
	urlPreviewTimeout: meta.urlPreviewTimeout,
	urlPreviewMaximumContentLength: meta.urlPreviewMaximumContentLength,
	urlPreviewRequireContentLength: meta.urlPreviewRequireContentLength,
	urlPreviewUserAgent: meta.urlPreviewUserAgent ?? '',
	urlPreviewSummaryProxyUrl: meta.urlPreviewSummaryProxyUrl ?? '',
	urlPreviewSensitiveList: meta.urlPreviewSensitiveList.join('\n'),
}, async (state) => {
	await os.apiWithDialog('admin/update-meta', {
		urlPreviewEnabled: state.urlPreviewEnabled,
		urlPreviewAllowRedirect: state.urlPreviewAllowRedirect,
		urlPreviewTimeout: state.urlPreviewTimeout,
		urlPreviewMaximumContentLength: state.urlPreviewMaximumContentLength,
		urlPreviewRequireContentLength: state.urlPreviewRequireContentLength,
		urlPreviewUserAgent: state.urlPreviewUserAgent,
		urlPreviewSummaryProxyUrl: state.urlPreviewSummaryProxyUrl,
		urlPreviewSensitiveList: state.urlPreviewSensitiveList.split('\n'),
	});
	fetchInstance(true);
});

const proxyAccountForm = useForm({
	description: proxyAccount.description,
}, async (state) => {
	await os.apiWithDialog('admin/update-proxy-account', {
		description: state.description,
	});
	fetchInstance(true);
});
// 与后端一致：只校验改动后的简介，未修改的旧长文本仍可保存其他设置。
const proxyDescriptionValid = computed(() => {
	const description = proxyAccountForm.state.description ?? '';
	return description === (proxyAccount.description ?? '') || Array.from(description).length <= CONTENT_LIMITS.profileDescription;
});

async function openSetupWizard() {
	const { canceled } = await os.confirm({
		admin: true,
		type: 'warning',
		title: i18n.ts._serverSettings.restartServerSetupWizardConfirm_title,
		text: i18n.ts._serverSettings.restartServerSetupWizardConfirm_text,
	});
	if (canceled) return;

	const { dispose } = await os.popupAsyncWithDialog(import('@/components/MkServerSetupWizardDialog.vue').then(x => x.default), {
	}, {
		closed: () => dispose(),
	}, undefined, { admin: true });
}

definePage(() => ({
	title: i18n.ts.general,
	icon: 'ti ti-settings',
}));
</script>

<style lang="scss" module>
.section {
	max-width: 840px;
}

.footer {
	margin-top: 16px;
	padding-top: 12px;
	border-top: var(--MI-divider);
}

.subCaption {
	font-size: 0.85em;
	color: var(--MI_THEME-fgTransparentWeak);
}
</style>

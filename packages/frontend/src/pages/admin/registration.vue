<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<PageWithHeader contentCard>
	<div class="_pageBody">
		<SearchMarker path="/admin/registration" :label="i18n.ts._adminMenu.registration" :keywords="['registration', 'access']" icon="ti ti-door-enter">
			<div class="_gaps_m">
				<SearchMarker :keywords="['open', 'registration']">
					<MkSwitch :modelValue="!settings.disableRegistration" :disabled="saving.disableRegistration" @update:modelValue="saveSwitch('disableRegistration', !$event)">
						<template #label><SearchLabel>{{ i18n.ts._serverSettings.openRegistration }}</SearchLabel></template>
					</MkSwitch>
				</SearchMarker>
				<SearchMarker :keywords="['email', 'required', 'signup']">
					<MkSwitch :modelValue="settings.emailRequiredForSignup" :disabled="saving.emailRequiredForSignup" @update:modelValue="saveSwitch('emailRequiredForSignup', $event)">
						<template #label><SearchLabel>{{ i18n.ts.emailRequiredForSignup }}</SearchLabel> ({{ i18n.ts.recommended }})</template>
					</MkSwitch>
				</SearchMarker>
				<SearchMarker :keywords="['login', 'visibility', 'visitor', 'guest']">
					<MkSwitch :modelValue="!settings.loginRequired" :disabled="saving.loginRequired" @update:modelValue="saveSwitch('loginRequired', !$event)">
						<template #label><SearchLabel>{{ i18n.ts._serverSettings.publicAccess }}</SearchLabel></template>
						<template #caption><SearchText>{{ i18n.ts._serverSettings.publicAccessDescription }}</SearchText></template>
					</MkSwitch>
				</SearchMarker>
				<SearchMarker :keywords="['reserved', 'usernames']">
					<div id="reserved-usernames" class="_gaps_s">
						<MkTextarea v-model="usernames.state.names">
							<template #label><SearchLabel>{{ i18n.ts.preservedUsernames }}</SearchLabel></template>
							<template #caption>{{ i18n.ts.preservedUsernamesDescription }}</template>
						</MkTextarea>
						<MkFormFooter :form="usernames"/>
					</div>
				</SearchMarker>
			</div>
		</SearchMarker>
	</div>
</PageWithHeader>
</template>

<script lang="ts" setup>
import { reactive } from 'vue';
import MkFormFooter from '@/components/MkFormFooter.vue';
import MkSwitch from '@/components/MkSwitch.vue';
import MkTextarea from '@/components/MkTextarea.vue';
import { useForm } from '@/composables/use-form.js';
import { i18n } from '@/i18n.js';
import { fetchInstance } from '@/instance.js';
import * as os from '@/os.js';
import { definePage } from '@/page.js';
import { misskeyApi } from '@/utility/misskey-api.js';
import { misskeyApiWithToast } from '@/utility/misskey-api-with-toast.js';

const meta = await misskeyApi('admin/meta');
const settings = reactive({ disableRegistration: meta.disableRegistration, emailRequiredForSignup: meta.emailRequiredForSignup, loginRequired: meta.loginRequired });
const saving = reactive({ disableRegistration: false, emailRequiredForSignup: false, loginRequired: false });

async function saveSwitch(key: keyof typeof settings, value: boolean) {
	if (saving[key] || settings[key] === value) return;
	const previous = settings[key];
	saving[key] = true;
	settings[key] = value;
	let saved = false;
	try {
		await misskeyApiWithToast('admin/update-meta', { [key]: value }, null);
		saved = true;
		settings[key] = (await fetchInstance(true))[key];
	} catch {
		if (!saved) settings[key] = previous;
	} finally {
		saving[key] = false;
	}
}

const usernames = useForm({ names: meta.preservedUsernames.join('\n') }, async (state) => {
	await os.apiWithDialog('admin/update-meta', { preservedUsernames: state.names.split('\n') });
	void fetchInstance(true).catch(() => {});
});

definePage(() => ({ title: i18n.ts._adminMenu.registration, icon: 'ti ti-door-enter' }));
</script>

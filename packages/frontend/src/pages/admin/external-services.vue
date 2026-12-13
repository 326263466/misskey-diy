<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<PageWithHeader v-model:tab="tab" :tabs="tabs" contentCard>
	<div class="_pageBody">
		<SearchMarker path="/admin/external-services" :label="i18n.ts._adminMenu.externalServices" :keywords="['external', 'services', 'thirdparty']" icon="ti ti-link">
			<SearchMarker v-if="tab === 'googleAnalytics'">
				<section :class="$style.section">
					<div class="_gaps">
						<SearchMarker>
							<MkInput v-model="googleAnalyticsMeasurementId">
								<template #prefix><i class="ti ti-key"></i></template>
								<template #label><SearchLabel>{{ i18n.ts._externalServices.measurementId }}</SearchLabel><span class="_beta">{{ i18n.ts.beta }}</span></template>
							</MkInput>
						</SearchMarker>

						<div><MkButton small primary @click="save_googleAnalytics">{{ i18n.ts.save }}</MkButton></div>
					</div>
				</section>
			</SearchMarker>

			<SearchMarker v-else>
				<section :class="$style.section">
					<div class="_gaps">
						<SearchMarker>
							<MkInput v-model="deeplAuthKey">
								<template #prefix><i class="ti ti-key"></i></template>
								<template #label><SearchLabel>{{ i18n.ts._externalServices.authKey }}</SearchLabel></template>
							</MkInput>
						</SearchMarker>

						<SearchMarker>
							<MkSwitch v-model="deeplIsPro">
								<template #label><SearchLabel>{{ i18n.ts._externalServices.proAccount }}</SearchLabel></template>
							</MkSwitch>
						</SearchMarker>

						<div><MkButton small primary @click="save_deepl">{{ i18n.ts.save }}</MkButton></div>
					</div>
				</section>
			</SearchMarker>
		</SearchMarker>
	</div>
</PageWithHeader>
</template>

<script lang="ts" setup>
import { ref } from 'vue';
import MkInput from '@/components/MkInput.vue';
import MkButton from '@/components/MkButton.vue';
import MkSwitch from '@/components/MkSwitch.vue';
import * as os from '@/os.js';
import { misskeyApi } from '@/utility/misskey-api.js';
import { fetchInstance } from '@/instance.js';
import { i18n } from '@/i18n.js';
import { definePage } from '@/page.js';

const tab = ref<'googleAnalytics' | 'deepl'>('googleAnalytics');
const tabs = [
	{ key: 'googleAnalytics', title: 'Google Analytics' },
	{ key: 'deepl', title: 'DeepL Translation' },
];

const meta = await misskeyApi('admin/meta');

const deeplAuthKey = ref(meta.deeplAuthKey ?? '');
const deeplIsPro = ref(meta.deeplIsPro);
const googleAnalyticsMeasurementId = ref(meta.googleAnalyticsMeasurementId ?? '');

function save_deepl() {
	os.apiWithDialog('admin/update-meta', {
		deeplAuthKey: deeplAuthKey.value,
		deeplIsPro: deeplIsPro.value,
	}).then(() => {
		fetchInstance(true);
		os.toast(i18n.ts.saved, 'success');
	}, () => {}); // 失败提示由 apiWithDialog 处理
}

function save_googleAnalytics() {
	os.apiWithDialog('admin/update-meta', {
		googleAnalyticsMeasurementId: googleAnalyticsMeasurementId.value,
	}).then(() => {
		fetchInstance(true);
		os.toast(i18n.ts.saved, 'success');
	}, () => {}); // 失败提示由 apiWithDialog 处理
}

definePage(() => ({
	title: i18n.ts._adminMenu.externalServices,
	icon: 'ti ti-link',
}));
</script>

<style lang="scss" module>
.section {
	max-width: 760px;
}
</style>

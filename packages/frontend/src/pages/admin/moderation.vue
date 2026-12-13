<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<PageWithHeader v-model:tab="tab" :tabs="tabs" contentCard>
	<div class="_pageBody">
		<SearchMarker path="/admin/moderation" :label="i18n.ts._adminMenu.moderation" :keywords="['moderation', 'rules']" icon="ti ti-shield" :inlining="['serverRules']">
			<XServerRules v-if="tab === 'rules'"/>

			<SearchMarker v-else-if="tab === 'sensitive'" :keywords="['sensitive', 'words']">
				<section :class="$style.section">
					<div class="_gaps">
						<MkTextarea v-model="sensitiveWords">
							<template #label><SearchLabel>{{ i18n.ts.sensitiveWords }}</SearchLabel></template>
							<template #caption>{{ i18n.ts.sensitiveWordsDescription }}<br>{{ i18n.ts.sensitiveWordsDescription2 }}</template>
						</MkTextarea>
						<div><MkButton small primary @click="save_sensitiveWords">{{ i18n.ts.save }}</MkButton></div>
					</div>
				</section>
			</SearchMarker>

			<div v-else-if="tab === 'prohibited'" class="_gaps_m">
				<SearchMarker :keywords="['prohibited', 'words']">
					<section :class="$style.section">
						<div class="_gaps">
							<MkTextarea v-model="prohibitedWords">
								<template #label><SearchLabel>{{ i18n.ts.prohibitedWords }}</SearchLabel></template>
								<template #caption>{{ i18n.ts.prohibitedWordsDescription }}<br>{{ i18n.ts.prohibitedWordsDescription2 }}</template>
							</MkTextarea>
							<div><MkButton small primary @click="save_prohibitedWords">{{ i18n.ts.save }}</MkButton></div>
						</div>
					</section>
				</SearchMarker>

				<SearchMarker :keywords="['prohibited', 'name', 'user']">
					<section :class="$style.section">
						<div class="_gaps">
							<MkTextarea v-model="prohibitedWordsForNameOfUser">
								<template #label><SearchLabel>{{ i18n.ts.prohibitedWordsForNameOfUser }}</SearchLabel></template>
								<template #caption>{{ i18n.ts.prohibitedWordsForNameOfUserDescription }}<br>{{ i18n.ts.prohibitedWordsDescription2 }}</template>
							</MkTextarea>
							<div><MkButton small primary @click="save_prohibitedWordsForNameOfUser">{{ i18n.ts.save }}</MkButton></div>
						</div>
					</section>
				</SearchMarker>
			</div>

			<SearchMarker v-else :keywords="['hidden', 'tags', 'hashtags']">
				<section :class="$style.section">
					<div class="_gaps">
						<MkTextarea v-model="hiddenTags">
							<template #label><SearchLabel>{{ i18n.ts.hiddenTags }}</SearchLabel></template>
							<template #caption>{{ i18n.ts.hiddenTagsDescription }}</template>
						</MkTextarea>
						<div><MkButton small primary @click="save_hiddenTags">{{ i18n.ts.save }}</MkButton></div>
					</div>
				</section>
			</SearchMarker>
		</SearchMarker>
	</div>
</PageWithHeader>
</template>

<script lang="ts" setup>
import { ref } from 'vue';
import XServerRules from './server-rules.vue';
import MkTextarea from '@/components/MkTextarea.vue';
import * as os from '@/os.js';
import { misskeyApi } from '@/utility/misskey-api.js';
import { fetchInstance } from '@/instance.js';
import { i18n } from '@/i18n.js';
import { definePage } from '@/page.js';
import MkButton from '@/components/MkButton.vue';

const tab = ref<'rules' | 'sensitive' | 'prohibited' | 'tags'>('rules');
const tabs = [
	{ key: 'rules', title: i18n.ts.serverRules },
	{ key: 'sensitive', title: i18n.ts.sensitiveWords },
	{ key: 'prohibited', title: i18n.ts.prohibitedWords },
	{ key: 'tags', title: i18n.ts.hiddenTags },
];

const meta = await misskeyApi('admin/meta');

const sensitiveWords = ref(meta.sensitiveWords.join('\n'));
const prohibitedWords = ref(meta.prohibitedWords.join('\n'));
const prohibitedWordsForNameOfUser = ref(meta.prohibitedWordsForNameOfUser.join('\n'));
const hiddenTags = ref(meta.hiddenTags.join('\n'));

function save_sensitiveWords() {
	os.apiWithDialog('admin/update-meta', {
		sensitiveWords: sensitiveWords.value.split('\n'),
	}).then(() => {
		fetchInstance(true);
		os.toast(i18n.ts.saved, 'success');
	}, () => {}); // 失败提示由 apiWithDialog 处理
}

function save_prohibitedWords() {
	os.apiWithDialog('admin/update-meta', {
		prohibitedWords: prohibitedWords.value.split('\n'),
	}).then(() => {
		fetchInstance(true);
		os.toast(i18n.ts.saved, 'success');
	}, () => {}); // 失败提示由 apiWithDialog 处理
}

function save_prohibitedWordsForNameOfUser() {
	os.apiWithDialog('admin/update-meta', {
		prohibitedWordsForNameOfUser: prohibitedWordsForNameOfUser.value.split('\n'),
	}).then(() => {
		fetchInstance(true);
		os.toast(i18n.ts.saved, 'success');
	}, () => {}); // 失败提示由 apiWithDialog 处理
}

function save_hiddenTags() {
	os.apiWithDialog('admin/update-meta', {
		hiddenTags: hiddenTags.value.split('\n'),
	}).then(() => {
		fetchInstance(true);
		os.toast(i18n.ts.saved, 'success');
	}, () => {}); // 失败提示由 apiWithDialog 处理
}

definePage(() => ({
	title: i18n.ts._adminMenu.moderation,
	icon: 'ti ti-shield',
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
</style>

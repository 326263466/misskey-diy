<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<div :class="$style.root">
	<img v-if="instance.serverErrorImageUrl" :src="instance.serverErrorImageUrl" draggable="false" :class="$style.img"/>
	<div class="_gaps">
		<div><b><i class="ti ti-alert-triangle"></i> {{ i18n.ts.pageLoadError }}</b></div>
		<div v-if="meta && (version === meta.version)">{{ i18n.ts.pageLoadErrorDescription }}</div>
		<div v-else-if="serverIsDead">{{ i18n.ts.serverIsDead }}</div>
		<template v-else-if="meta">
			<div>{{ i18n.ts.newVersionOfClientAvailable }}</div>
			<div>{{ i18n.ts.youShouldUpgradeClient }}</div>
			<MkButton style="margin: 8px auto;" @click="reload">{{ i18n.ts.reload }}</MkButton>
		</template>
		<div><MkLink url="https://misskey-hub.net/docs/for-users/resources/troubleshooting/" target="_blank">{{ i18n.ts.troubleshooting }}</MkLink></div>
		<div v-if="error" style="opacity: 0.7;">ERROR: {{ error }}</div>
	</div>
</div>
</template>

<script lang="ts" setup>
import { ref } from 'vue';
import * as Misskey from 'misskey-js';
import { version } from '@@/js/config.js';
import MkButton from '@/components/MkButton.vue';
import MkLink from '@/components/MkLink.vue';
import { misskeyApi } from '@/utility/misskey-api.js';
import { unisonReload } from '@/utility/unison-reload.js';
import { i18n } from '@/i18n.js';
import { definePage } from '@/page.js';
import { miLocalStorage } from '@/local-storage.js';
import { instance } from '@/instance.js';

defineProps<{
	error?: Error;
}>();

const serverIsDead = ref(false);
const meta = ref<Misskey.entities.MetaResponse | null>(null);

misskeyApi('meta', {
	detail: false,
}).then(res => {
	meta.value = res;
	miLocalStorage.setItem('v', res.version);
}, () => {
	serverIsDead.value = true;
});

function reload() {
	unisonReload();
}

definePage(() => ({
	title: i18n.ts.error,
	documentTitle: i18n.ts.error,
	icon: 'ti ti-alert-triangle',
}));
</script>

<style lang="scss" module>
.root {
	padding: 32px;
	text-align: center;
}

.img {
	vertical-align: bottom;
	height: 128px;
	margin-bottom: 24px;
	border-radius: 16px;
}
</style>

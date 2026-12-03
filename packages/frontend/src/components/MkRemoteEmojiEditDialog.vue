<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<MkModalWindow ref="windowEl" admin :width="540" :height="680" autoHeight closeButtonRight :closeOnBackdrop="false" :withCloseButton="!busy" headerIcon="ti ti-download" role="dialog" aria-modal="true" :aria-label="title" @close="close" @closed="emit('closed')">
	<template #header>{{ title }}</template>
	<div class="_spacer _spacerCard _gaps_m" :inert="busy">
		<div v-if="imgUrl != null" :class="$style.imgs">
			<div style="background: #000;" :class="$style.imgContainer">
				<img :src="imgUrl" :class="$style.img" :alt="name"/>
			</div>
			<div style="background: #222;" :class="$style.imgContainer">
				<img :src="imgUrl" :class="$style.img" :alt="name"/>
			</div>
			<div style="background: #ddd;" :class="$style.imgContainer">
				<img :src="imgUrl" :class="$style.img" :alt="name"/>
			</div>
			<div style="background: #fff;" :class="$style.imgContainer">
				<img :src="imgUrl" :class="$style.img" :alt="name"/>
			</div>
		</div>

		<MkKeyValue>
			<template #key>{{ i18n.ts.name }}</template>
			<template #value>{{ name }}</template>
		</MkKeyValue>
		<MkKeyValue>
			<template #key>{{ i18n.ts.host }}</template>
			<template #value>{{ host }}</template>
		</MkKeyValue>
		<MkKeyValue>
			<template #key>{{ i18n.ts.license }}</template>
			<template #value>{{ license }}</template>
		</MkKeyValue>
	</div>
	<template #footer>
		<MkAdminDialogFooter :busy="busy" :submitLabel="i18n.ts.import" @cancel="close" @save="runAction(done)"/>
	</template>
</MkModalWindow>
</template>

<script lang="ts" setup>
import { computed, ref, useTemplateRef } from 'vue';
import MkKeyValue from '@/components/MkKeyValue.vue';
import MkModalWindow from '@/components/MkModalWindow.vue';
import MkAdminDialogFooter from '@/components/MkAdminDialogFooter.vue';
import { i18n } from '@/i18n.js';
import * as os from '@/os.js';
import { getProxiedImageUrl } from '@/utility/media-proxy.js';

const props = defineProps<{
	emoji: {
		id: string,
		name: string,
		host: string,
		license: string | null,
		url: string
	},
}>();

const emit = defineEmits<{
	// 必要なら戻り値を増やす
	(ev: 'done'): void,
	(ev: 'closed'): void
}>();

const windowEl = useTemplateRef('windowEl');
const title = computed(() => `${i18n.ts.import} · :${props.emoji.name}:`);
const busy = ref(false);

function close() {
	if (!busy.value) windowEl.value?.close();
}

async function runAction(action: () => Promise<void>) {
	if (busy.value) return;
	busy.value = true;
	try {
		await action();
	} catch {
		// API 错误由请求弹窗显示，保留编辑内容以便重试。
	} finally {
		busy.value = false;
	}
}

const name = computed(() => props.emoji.name);
const host = computed(() => props.emoji.host);
const license = computed(() => props.emoji.license);
// リモートのURLを管理者のブラウザから直接読み込ませないよう、メディアプロキシを経由する
const imgUrl = computed(() => getProxiedImageUrl(props.emoji.url, 'emoji'));

async function done() {
	await os.apiWithDialog('admin/emoji/copy', {
		emojiId: props.emoji.id,
	});
	os.toast(i18n.ts.added, 'success');

	emit('done');
	windowEl.value?.close();
}
</script>

<style lang="scss" module>
.imgs {
	display: flex;
	gap: 8px;
	flex-wrap: wrap;
	justify-content: center;
}

.imgContainer {
	padding: 8px;
	border-radius: 6px;
}

.img {
	display: block;
	height: 64px;
	width: 64px;
	object-fit: contain;
}

</style>

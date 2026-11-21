<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<MkContainer :showHeader="widgetProps.showHeader" :naked="widgetProps.transparent" :class="$style.root" :data-transparent="widgetProps.transparent ? true : null" data-testid="mkw-photos" class="mkw-photos">
	<template #icon><i class="ti ti-camera"></i></template>
	<template #header>{{ i18n.ts._widgets.photos }}</template>

	<div class="">
		<div v-if="images.length > 0" :class="$style.stream">
			<div
				v-for="(image, i) in images" :key="i"
				class="_imageContainer"
				:class="$style.img"
			>
				<img class="_imageBackground" :src="thumbnail(image)" alt=""/>
			</div>
		</div>
		<MkLoading v-else-if="fetching"/>
		<MkError v-else-if="loadFailed" @retry="fetch"/>
		<MkResult v-else type="empty"/>
	</div>
</MkContainer>
</template>

<script lang="ts" setup>
import { onUnmounted, ref } from 'vue';
import * as Misskey from 'misskey-js';
import { useWidgetPropsManager } from './widget.js';
import type { WidgetComponentEmits, WidgetComponentExpose, WidgetComponentProps } from './widget.js';
import type { FormWithDefault, GetFormResultType } from '@/utility/form.js';
import { useStream } from '@/stream.js';
import { getStaticImageUrl } from '@/utility/media-proxy.js';
import { misskeyApi } from '@/utility/misskey-api.js';
import MkContainer from '@/components/MkContainer.vue';
import { prefer } from '@/preferences.js';
import { i18n } from '@/i18n.js';

const name = 'photos';

const widgetPropsDef = {
	showHeader: {
		type: 'boolean',
		label: i18n.ts._widgetOptions.showHeader,
		default: true,
	},
	transparent: {
		type: 'boolean',
		label: i18n.ts._widgetOptions.transparent,
		default: false,
	},
} satisfies FormWithDefault;

type WidgetProps = GetFormResultType<typeof widgetPropsDef>;

const props = defineProps<WidgetComponentProps<WidgetProps>>();
const emit = defineEmits<WidgetComponentEmits<WidgetProps>>();

const { widgetProps, configure } = useWidgetPropsManager(name,
	widgetPropsDef,
	props,
	emit,
);

const connection = useStream().useChannel('main');
const images = ref<Misskey.entities.DriveFile[]>([]);
const fetching = ref(true);
const loadFailed = ref(false);
let requestInProgress = false;
let disposed = false;

function onDriveFileCreated(file: Misskey.entities.DriveFile) {
	if (/^image\/.+$/.test(file.type)) {
		images.value = [file, ...images.value.filter(image => image.id !== file.id)].slice(0, 9);
	}
}

const thumbnail = (image: Misskey.entities.DriveFile): string => {
	return prefer.s.disableShowingAnimatedImages
		? getStaticImageUrl(image.url)
		: image.thumbnailUrl ?? image.url;
};

const fetch = async () => {
	if (requestInProgress || disposed) return;
	requestInProgress = true;
	fetching.value = images.value.length === 0;
	loadFailed.value = false;
	try {
		const res = await misskeyApi('drive/stream', {
			type: 'image/*',
			limit: 9,
		});
		if (disposed) return;
		// 请求期间收到的实时图片优先，旧响应不能覆盖它们。
		const liveIds = new Set(images.value.map(image => image.id));
		images.value = [...images.value, ...res.filter(image => !liveIds.has(image.id))].slice(0, 9);
	} catch {
		if (!disposed) loadFailed.value = true;
	} finally {
		if (!disposed) fetching.value = false;
		requestInProgress = false;
	}
};

connection.on('driveFileCreated', onDriveFileCreated);
void fetch();
onUnmounted(() => {
	disposed = true;
	connection.dispose();
});

defineExpose<WidgetComponentExpose>({
	name,
	configure,
	id: props.widget ? props.widget.id : null,
});
</script>

<style lang="scss" module>
.root[data-transparent] {
	.stream {
		padding: 0;
	}

	.img {
		border: solid 4px transparent;
		border-radius: 8px;

		> img { border-radius: 4px; }
	}
}

.stream {
	display: flex;
	justify-content: center;
	flex-wrap: wrap;
	padding: 8px;

	.img {
		flex: 1 1 33%;
		width: 33%;
		height: 80px;
		box-sizing: border-box;
		border: solid 2px transparent;
		border-radius: 4px;

		> img { border-radius: 2px; }
	}
}
</style>

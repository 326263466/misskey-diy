<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<div
	ref="rootEl"
	:class="[
		$style.rootForEmbedPage,
		{
			[$style.rounded]: embedRounded,
			[$style.noBorder]: embedNoBorder,
		}
	]"
	:style="maxHeight > 0 ? { maxHeight: `${maxHeight}px`, '--embedMaxHeight': `${maxHeight}px` } : {}"
>
	<div
		:class="$style.routerViewContainer"
	>
		<Suspense :timeout="0">
			<EmbedContent/>
			<template #fallback>
				<EmLoading/>
			</template>
		</Suspense>
	</div>
</div>
</template>

<script lang="ts" setup>
import { defineAsyncComponent, ref, shallowRef, onMounted, onUnmounted, inject } from 'vue';
import { postMessageToParentWindow } from '@/post-message.js';
import { DI } from '@/di.js';
import { defaultEmbedParams } from '@@/js/embed-page.js';
import { fetchCustomEmojis } from '@/custom-emojis.js';
import EmLoading from '@/components/EmLoading.vue';

const EmbedContent = defineAsyncComponent(async () => {
	const [content] = await Promise.all([
		import('@/embed-content.vue'),
		fetchCustomEmojis().catch(() => undefined),
	]);
	return content.default;
});

const embedParams = inject(DI.embedParams, defaultEmbedParams);

//#region Embed Style
const embedRounded = ref(embedParams.rounded);
const embedNoBorder = ref(!embedParams.border);
const maxHeight = ref(embedParams.maxHeight ?? 0);
//#endregion

//#region Embed Resizer
const rootEl = shallowRef<HTMLElement | null>(null);

let previousHeight = 0;
const resizeObserver = new ResizeObserver(async () => {
	const height = rootEl.value!.scrollHeight + (embedNoBorder.value ? 0 : 2); // border 上下1px
	if (Math.abs(previousHeight - height) < 1) return; // 1px未満の変化は無視
	postMessageToParentWindow('misskey:embed:changeHeight', {
		height: (maxHeight.value > 0 && height > maxHeight.value) ? maxHeight.value : height,
	});
	previousHeight = height;
});
onMounted(() => {
	resizeObserver.observe(rootEl.value!);
});
onUnmounted(() => {
	resizeObserver.disconnect();
});
//#endregion
</script>

<style lang="scss" module>
.rootForEmbedPage {
	box-sizing: border-box;
	border: var(--MI-divider);
	background-color: var(--MI_THEME-bg);
	overflow: hidden;
	position: relative;
	height: auto;

	&.rounded {
		border-radius: var(--MI-radius);
	}

	&.noBorder {
		border: none;
	}
}

.routerViewContainer {
	container-type: inline-size;
	max-height: var(--embedMaxHeight, none);
}
</style>

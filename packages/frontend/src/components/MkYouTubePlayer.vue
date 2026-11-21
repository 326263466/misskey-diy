<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<MkWindow :class="$style.window" headerIcon="ti ti-brand-youtube" :initialWidth="640" :initialHeight="399" :contentAspectRatio="playerAspectRatio" :modal="mobileLayout" :canResize="true" :closeButton="true" @closed="emit('closed')">
	<template #header>
		<span>{{ title ?? 'YouTube' }}</span>
	</template>

	<div :class="$style.root" :style="{ '--MI-playerAspectRatio': playerAspectRatio }">
		<div v-if="fetching || !iframeLoaded" :class="$style.loading">
			<MkLoading/>
		</div>
		<div v-if="!fetching && player?.url != null" :class="$style.player">
			<iframe
				:src="transformPlayerUrl(player.url)"
				frameborder="0"
				:allow="player.allow.join('; ')"
				allowfullscreen
				:style="{ opacity: iframeLoaded ? 1 : 0, transition: 'opacity 0.3s' }"
				@load="onFrameLoad"
			></iframe>
		</div>
		<MkError v-else @retry="ytFetch()"/>
	</div>
</MkWindow>
</template>

<script lang="ts" setup>
import { computed, onBeforeUnmount, onMounted, ref } from 'vue';
import { versatileLang } from '@@/js/intl-const.js';
import MkWindow from '@/components/MkWindow.vue';
import { deviceKind } from '@/utility/device-kind.js';
import { transformPlayerUrl } from '@/utility/url-preview.js';
import type { SummalyResult } from '@misskey-dev/summaly';

const props = defineProps<{
	urlOrSummalyResult: string | SummalyResult;
}>();

const emit = defineEmits<{
	(ev: 'closed'): void;
}>();

const fetching = ref(true);
const iframeLoaded = ref(false);
const title = ref<string | null>(null);
const player = ref<SummalyResult['player'] | null>(null);
const playerAspectRatio = computed(() => {
	const width = player.value?.width;
	const height = player.value?.height;
	return width != null && height != null && Number.isFinite(width) && Number.isFinite(height) && width > 0 && height > 0
		? width / height
		: 16 / 9;
});
const viewportWidth = ref(window.innerWidth);
const mobileLayout = computed(() => deviceKind === 'smartphone' || viewportWidth.value <= 500);

function onViewportResize() {
	viewportWidth.value = window.innerWidth;
}

onMounted(() => {
	window.addEventListener('resize', onViewportResize, { passive: true });
});

onBeforeUnmount(() => {
	window.removeEventListener('resize', onViewportResize);
});

async function ytFetch() {
	title.value = null;
	player.value = null;
	fetching.value = true;
	iframeLoaded.value = false;

	let info: SummalyResult;

	if (typeof props.urlOrSummalyResult === 'string') {
		const requestUrl = new URL(props.urlOrSummalyResult, window.location.href);
		if (requestUrl.protocol !== 'http:' && requestUrl.protocol !== 'https:') {
			// Invalid URL
			fetching.value = false;
			return;
		}

		const res = await window.fetch(`/url?url=${encodeURIComponent(requestUrl.href)}&lang=${versatileLang}`);
		info = await res.json() as SummalyResult;
	} else {
		info = props.urlOrSummalyResult;
	}

	if (info.url == null || info.player?.url == null) {
		// No URL or player info
		fetching.value = false;
		return;
	}

	if (!info.player.url.startsWith('https://') && !info.player.url.startsWith('http://')) {
		// Invalid player URL
		fetching.value = false;
		return;
	}

	title.value = info.title;
	player.value = info.player;
	fetching.value = false;
}

const onFrameLoad = (): void => {
	iframeLoaded.value = true;
};

void ytFetch();
</script>

<style lang="scss" module>
.window > :global(._shadow) {
	box-shadow: 0 16px 48px 8px var(--MI_THEME-shadow) !important;
}

.root {
	position: relative;
	overflow: hidden;
	height: 100%;
}

.loading {
	position: absolute;
	inset: 0;
	display: grid;
	place-items: center;

	> :first-child {
		padding: 0;
	}
}

.player {
	position: absolute;
	top: 50%;
	left: 50%;
	width: min(100cqw, calc(100cqh * var(--MI-playerAspectRatio)));
	aspect-ratio: var(--MI-playerAspectRatio);
	transform: translate(-50%, -50%);

	iframe {
		display: block;
		width: 100%;
		height: 100%;
	}
}

</style>

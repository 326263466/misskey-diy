<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<div
	v-if="chosen?.imageUrl && !imageFailed && !shouldHide"
	:class="$style.main"
	@contextmenu.capture="onContextmenu"
>
	<component
		:is="self ? 'MkA' : 'a'"
		:class="$style.link"
		v-bind="self ? {
			to: chosen.url.substring(local.length),
		} : {
			href: chosen.url,
			rel: 'nofollow noopener',
			target: '_blank',
		}"
	>
		<img :key="chosen.imageUrl" :src="chosen.imageUrl" alt="" :class="$style.img" @error="onImageError">
		<span :class="$style.label">{{ i18n.ts.ads }}</span>
	</component>
</div>
</template>

<script lang="ts" setup>
import { ref, computed, watch } from 'vue';
import { url as local, host } from '@@/js/config.js';
import { i18n } from '@/i18n.js';
import { instance } from '@/instance.js';
import { store } from '@/store.js';
import * as os from '@/os.js';
import { $i } from '@/i.js';
import { prefer } from '@/preferences.js';
import type { MenuItem } from '@/types/menu.js';

type Ad = (typeof instance)['ads'][number];

const props = defineProps<{
	specify?: Ad;
}>();

// 广告操作放在右键菜单里，图上只保留“广告”标识。
function onContextmenu(ev: PointerEvent): void {
	if (props.specify || chosen.value == null) return;
	// 捕获阶段阻止内部链接抢先打开通用菜单。
	ev.stopPropagation();
	const items: MenuItem[] = [{
		type: 'label',
		text: i18n.tsx._ad.adsBy({ host }),
	}];
	if (chosen.value.ratio !== 0) {
		items.push({
			icon: 'ti ti-eye-minus',
			text: i18n.ts._ad.reduceFrequencyOfThisAd,
			action: reduceFrequency,
		});
	}
	os.contextMenu(items, ev);
}

const choseAd = (): Ad | null => {
	const allAds = instance.ads.map(ad => store.s.mutedAds.includes(ad.id) ? {
		...ad,
		ratio: 0,
	} : ad);

	let ads = allAds.filter(ad => ad.place === 'horizontal' || ad.place === 'horizontal-big');

	if (ads.length === 0) {
		ads = allAds.filter(ad => ad.place === 'square');
	}

	const lowPriorityAds = ads.filter(ad => ad.ratio === 0);
	ads = ads.filter(ad => ad.ratio !== 0);

	if (ads.length === 0) {
		if (lowPriorityAds.length !== 0) {
			return lowPriorityAds[Math.floor(Math.random() * lowPriorityAds.length)];
		} else {
			return null;
		}
	}

	const totalFactor = ads.reduce((a, b) => a + b.ratio, 0);
	const r = Math.random() * totalFactor;

	let stackedFactor = 0;
	for (const ad of ads) {
		if (r >= stackedFactor && r <= stackedFactor + ad.ratio) {
			return ad;
		} else {
			stackedFactor += ad.ratio;
		}
	}

	return null;
};

const selected = ref(props.specify ? null : choseAd());
watch(() => instance.ads, ads => {
	if (props.specify) return;
	const current = ads.find(ad => ad.id === selected.value?.id);
	selected.value = current == null ? choseAd() : store.s.mutedAds.includes(current.id) ? { ...current, ratio: 0 } : current;
});
const chosen = computed(() => props.specify ?? selected.value);
const imageFailed = ref(false);
watch(() => chosen.value?.imageUrl, () => { imageFailed.value = false; });

function onImageError(event: Event) {
	if ((event.currentTarget as HTMLImageElement).getAttribute('src') === chosen.value?.imageUrl) {
		imageFailed.value = true;
	}
}

const self = computed(() => chosen.value?.url.startsWith(local));

const shouldHide = ref(!prefer.s.forceShowAds && $i && $i.policies.canHideAds && (props.specify == null));

function reduceFrequency(): void {
	if (chosen.value == null) return;
	if (store.s.mutedAds.includes(chosen.value.id)) return;
	store.push('mutedAds', chosen.value.id);
	os.toast(i18n.ts.applied, 'success');
	selected.value = choseAd();
}
</script>

<style lang="scss" module>
.main {
	// 角标压在广告图上，固定用深色半透明底，避免浅色主题或浅色图片上看不清。
	--ad-overlay-fg: white;
	--ad-overlay-bg: color-mix(in srgb, black 58%, transparent);
	--ad-overlay-border: color-mix(in srgb, white 42%, transparent);

	box-sizing: border-box;
	display: block;
	width: 100%;
	min-width: 0;
	margin: 0;
	padding: 0;
	border-bottom: var(--MI-divider);
	border-radius: 0;
}

.link {
	position: relative;
	display: block;
	width: 100%;
	min-width: 0;
	max-width: 100%;
	border-radius: 0;
	overflow: clip;
	text-decoration: none;

	&:hover {
		text-decoration: none;

		> .img {
			filter: brightness(1.03);
		}
	}

	&:focus-visible {
		outline: 2px solid var(--MI_THEME-focus);
		outline-offset: -2px;
	}
}

.img {
	display: block;
	width: 100%;
	height: auto;
	max-width: 100%;
	border-radius: 0;
	object-fit: contain;
	transition: filter .18s ease;
}

.label {
	position: absolute;
	inset-inline-end: 6px;
	inset-block-start: 6px;
	z-index: 1;
	padding: 0 4px;
	border: 1px solid var(--ad-overlay-border);
	border-radius: 0;
	background: var(--ad-overlay-bg);
	color: var(--ad-overlay-fg);
	font-size: 10px;
	line-height: 14px;
	white-space: nowrap;
	// 只作标识，点击仍落到广告链接上。
	pointer-events: none;
}

// 广告落在卡片边缘时，父卡片也保留直角边缘。
:global(._card):has(> .main:first-child, > :first-child > .main:first-child) {
	border-start-start-radius: 0;
	border-start-end-radius: 0;
}

:global(._card):has(> .main:last-child, > :last-child > .main:last-child) {
	border-end-start-radius: 0;
	border-end-end-radius: 0;
}

@media (prefers-reduced-motion: reduce) {
	.img {
		transition: none;
	}
}
</style>

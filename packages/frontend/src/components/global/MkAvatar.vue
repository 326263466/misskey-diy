<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<component :is="link ? MkA : 'span'" ref="root" v-user-preview="preview ? user.id : undefined" v-bind="bound" class="_noSelect" :class="[$style.root, { [$style.animation]: animation, [$style.cat]: isCat, [$style.square]: squareAvatars }]" :style="{ color }" :title="preview ? '' : acct(user)" :aria-label="link ? acct(user) : undefined" :data-avatar-user-id="user.id" @click="onClick">
	<MkImgWithBlurhash :class="$style.inner" :src="url" :hash="avatar.avatarBlurhash" :useBlurhash="prefer.s.enableHighQualityImagePlaceholders" :cover="true" :onlyAvgColor="true"/>
	<MkUserOnlineIndicator v-if="indicator && !imageOnly && !inOverlay" :class="$style.indicator" :user="user" :tooltip="indicatorTooltip" title=""/>
	<div v-if="isCat" :class="[$style.ears]">
		<div :class="$style.earLeft">

		</div>
		<div :class="$style.earRight">

		</div>
	</div>
	<template v-if="showDecoration">
		<img
			v-for="decoration in decorations ?? avatar.avatarDecorations"
			:class="[$style.decoration, { [$style.decorationBlink]: getDecorationIsBrink(decoration) }]"
			:src="preloadDecorations ? getDecorationUrl(decoration) : undefined"
			:style="{
				rotate: getDecorationAngle(decoration),
				scale: getDecorationScale(decoration),
				translate: getDecorationOffset(decoration),
			}"
			alt=""
			decoding="async"
			draggable="false"
			style="-webkit-user-drag: none;"
		>
	</template>
</component>
</template>

<script lang="ts" setup>
import { watch, ref, computed, inject, useTemplateRef } from 'vue';
import type * as Misskey from 'misskey-js';
import { extractAvgColorFromBlurhash } from '@@/js/extract-avg-color-from-blurhash.js';
import MkImgWithBlurhash from '../MkImgWithBlurhash.vue';
import MkA from './MkA.vue';
import { getStaticImageUrl } from '@/utility/media-proxy.js';
import { acct, userPage } from '@@/js/user.js';
import MkUserOnlineIndicator from '@/components/MkUserOnlineIndicator.vue';
import { prefer } from '@/preferences.js';
import { getUserAvatar } from '@/utility/get-user-avatar.js';
import { useImagePreload } from '@/composables/use-image-preload.js';
import { DI } from '@/di.js';

const animation = ref(prefer.s.animation);
const squareAvatars = ref(prefer.s.squareAvatars);

type Decoration = Misskey.entities.UserDetailed['avatarDecorations'][number];
type DecorationEditorDecoration = Omit<Misskey.entities.UserDetailed['avatarDecorations'][number], 'id'> & { blink?: boolean; };

const props = withDefaults(defineProps<{
	user: Misskey.entities.User;
	target?: string | null;
	link?: boolean;
	preview?: boolean;
	indicator?: boolean;
	indicatorTooltip?: boolean;
	decorations?: DecorationEditorDecoration[];
	forceShowDecoration?: boolean;
	// 只显示头像图片，不显示挂件、猫耳和在线状态，用于表格等紧凑场景。
	imageOnly?: boolean;
}>(), {
	target: null,
	link: false,
	preview: false,
	indicator: false,
	indicatorTooltip: true,
	decorations: undefined,
	forceShowDecoration: false,
	imageOnly: false,
});

const emit = defineEmits<{
	(ev: 'click', v: PointerEvent): void;
}>();

const inOverlay = inject(DI.inModal, false) || inject('inWindow', false);
const showDecoration = computed(() => !props.imageOnly && (!inOverlay || props.forceShowDecoration) && (props.forceShowDecoration || prefer.s.showAvatarDecorations));
const avatar = computed(() => getUserAvatar(props.user));
const isCat = computed(() => !props.imageOnly && (!inOverlay || props.forceShowDecoration) && avatar.value.isCat);
const root = useTemplateRef<HTMLElement | { $el: HTMLElement }>('root');
const decorationRoot = computed(() => {
	if (root.value == null || !showDecoration.value || (props.decorations ?? avatar.value.avatarDecorations).length === 0) return null;
	return root.value instanceof HTMLElement ? root.value : root.value.$el;
});
const preloadDecorations = useImagePreload(decorationRoot, () => false);

const bound = computed(() => props.link
	? { to: userPage(props.user), target: props.target }
	: {});

const url = computed(() => {
	if (prefer.s.disableShowingAnimatedImages || prefer.s.dataSaver.avatar) return getStaticImageUrl(avatar.value.avatarUrl);
	return avatar.value.avatarUrl;
});

function onClick(ev: PointerEvent): void {
	if (props.link) return;
	emit('click', ev);
}

function getDecorationUrl(decoration: Decoration | DecorationEditorDecoration) {
	if (prefer.s.disableShowingAnimatedImages || prefer.s.dataSaver.avatar) return getStaticImageUrl(decoration.url);
	return decoration.url;
}

function getDecorationAngle(decoration: Decoration | DecorationEditorDecoration) {
	const angle = decoration.angle ?? 0;
	return angle === 0 ? undefined : `${angle * 360}deg`;
}

function getDecorationScale(decoration: Decoration | DecorationEditorDecoration) {
	const scale = decoration.scale ?? 1;
	const scaleX = decoration.flipH ? -scale : scale;
	return scaleX === 1 ? undefined : `${scaleX} ${scale}`;
}

function getDecorationOffset(decoration: Decoration | DecorationEditorDecoration) {
	const offsetX = decoration.offsetX ?? 0;
	const offsetY = decoration.offsetY ?? 0;
	return offsetX === 0 && offsetY === 0 ? undefined : `${offsetX * 100}% ${offsetY * 100}%`;
}

function getDecorationIsBrink(decoration: Decoration | DecorationEditorDecoration) {
	return 'blink' in decoration && decoration.blink === true;
}

const color = ref<string | undefined>();

watch(() => avatar.value.avatarBlurhash, () => {
	if (avatar.value.avatarBlurhash == null) return;
	color.value = extractAvgColorFromBlurhash(avatar.value.avatarBlurhash);
}, {
	immediate: true,
});
</script>

<style lang="scss" module>
@keyframes earwiggleleft {
	from { transform: rotate(37.6deg) skew(30deg); }
	25% { transform: rotate(10deg) skew(30deg); }
	50% { transform: rotate(20deg) skew(30deg); }
	75% { transform: rotate(0deg) skew(30deg); }
	to { transform: rotate(37.6deg) skew(30deg); }
}

@keyframes earwiggleright {
	from { transform: rotate(-37.6deg) skew(-30deg); }
	30% { transform: rotate(-10deg) skew(-30deg); }
	55% { transform: rotate(-20deg) skew(-30deg); }
	75% { transform: rotate(0deg) skew(-30deg); }
	to { transform: rotate(-37.6deg) skew(-30deg); }
}

@keyframes eartightleft {
	from { transform: rotate(37.6deg) skew(30deg); }
	50% { transform: rotate(37.4deg) skew(30deg); }
	to { transform: rotate(37.6deg) skew(30deg); }
}

@keyframes eartightright {
	from { transform: rotate(-37.6deg) skew(-30deg); }
	50% { transform: rotate(-37.4deg) skew(-30deg); }
	to { transform: rotate(-37.6deg) skew(-30deg); }
}

.root {
	position: relative;
	// 挂件可越出头像绘制，但不向父层传播滚动溢出。
	contain: layout;
	isolation: isolate;
	display: inline-block;
	vertical-align: bottom;
	flex-shrink: 0;
	border-radius: 100%;
	overflow: visible;
	line-height: 16px;
}

.inner {
	position: absolute;
	bottom: 0;
	left: 0;
	right: 0;
	top: 0;
	border-radius: 100%;
	z-index: 1;
	overflow: clip;
	object-fit: cover;
	width: 100%;
	height: 100%;
}

.indicator {
	position: absolute;
	z-index: 3;
	bottom: 0;
	right: 0;
	--MI-statusIconSize: 28%;
	min-width: 12px;
}

.square {
	border-radius: 20%;

	> .inner {
		border-radius: 20%;
	}
}

.cat {
	> .ears {
		contain: strict;
		position: absolute;
		top: -50%;
		left: -50%;
		width: 100%;
		height: 100%;
		padding: 50%;
		pointer-events: none;

		> .earLeft,
		> .earRight {
			contain: strict;
			display: inline-block;
			height: 50%;
			width: 50%;
			background: currentColor;

			&::after {
				contain: strict;
				content: '';
				display: block;
				width: 60%;
				height: 60%;
				margin: 20%;
				background: #df548f;
			}

		}

		> .earLeft {
			transform: rotate(37.5deg) skew(30deg);

			&, &::after {
				border-radius: 25% 75% 75%;
			}

		}

		> .earRight {
			transform: rotate(-37.5deg) skew(-30deg);

			&, &::after {
				border-radius: 75% 25% 75% 75%;
			}

		}
	}

	&.animation:hover {
		> .ears {
			> .earLeft {
				animation: earwiggleleft 1s infinite;
			}

			> .earRight {
				animation: earwiggleright 1s infinite;
			}
		}
	}
}

.decoration {
	position: absolute;
	// 挂件需覆盖在线状态，避免边框被状态图标截断。
	z-index: 4;
	top: -50%;
	left: -50%;
	width: 200%;
	// 延迟加载前图片没有尺寸，保留方形区域，避免高度为 0 时可视检测落到头像上方而不加载。
	aspect-ratio: auto 1;
	pointer-events: none;

	// 有尺寸但还没有 src 的图片会被浏览器画出默认边框，加载前先隐藏。
	&:not([src]) {
		visibility: hidden;
	}
}

.decorationBlink {
	animation: blink 1s infinite;
}

@keyframes blink {
	0%, 100% {
		filter: brightness(2);
	}
	50% {
		filter: brightness(1);
	}
}
</style>

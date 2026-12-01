<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<MkA :class="[$style.root, { [$style.isMe]: isMe }]" :to="url" :behavior="navigationBehavior">
	<img :class="$style.icon" :src="avatarUrl" alt="">
	<span :class="$style.content">
		<span>@{{ username }}</span>
		<span v-if="(host != localHost)" :class="$style.host">@{{ toUnicode(host) }}</span>
	</span>
</MkA>
</template>

<script lang="ts" setup>
import { toUnicode } from 'punycode.js';
import { computed } from 'vue';
import { host as localHost } from '@@/js/config.js';
import type { MkABehavior } from '@/components/global/MkA.vue';
import { $i } from '@/i.js';
import { getStaticImageUrl } from '@/utility/media-proxy.js';
import { prefer } from '@/preferences.js';

const props = defineProps<{
	username: string;
	host: string;
	navigationBehavior?: MkABehavior;
}>();

const canonical = computed(() => (props.host === localHost ? `@${props.username}` : `@${props.username}@${toUnicode(props.host)}`));

const url = computed(() => `/${canonical.value}`);

const isMe = computed(() => $i != null && (
	`@${props.username}@${toUnicode(props.host)}`.toLowerCase() === `@${$i.username}@${toUnicode(localHost)}`.toLowerCase()
));

const avatarUrl = computed(() => {
	const url = isMe.value && $i != null ? $i.avatarUrl : `/avatar/@${props.username}@${props.host}`;
	return prefer.s.disableShowingAnimatedImages || prefer.s.dataSaver.avatar ? getStaticImageUrl(url) : url;
});
</script>

<style lang="scss" module>
.root {
	--mention-color: var(--MI_THEME-fgTransparent);

	// 自动高度包含头像和内边距，文字仍与正文共用基线。
	display: inline-block;
	vertical-align: baseline;
	white-space: nowrap;
	padding: 1px 6px;
	border-radius: 999px;
	font: inherit;
	line-height: 1.2;
	color: var(--mention-color);
	background: color(from var(--MI_THEME-fg) srgb r g b / 0.06);
	text-decoration: none;

	&:hover,
	&:focus-visible {
		background: color(from var(--MI_THEME-fg) srgb r g b / 0.1);
		text-decoration: none;
	}

	&:focus-visible {
		outline: 2px solid var(--MI_THEME-focus);
		outline-offset: 2px;
	}

	&.isMe {
		--mention-color: var(--MI_THEME-mentionMe);
	}
}

.content {
	font: inherit;
}

.icon {
	display: inline-block;
	// 头像中心对齐当前字体的文字中线。
	vertical-align: -0.25em;
	width: 1.2em;
	height: 1.2em;
	object-fit: cover;
	margin: 0 0.25em 0 0;
	border-radius: 100%;
}

.host {
	opacity: 0.5;
}
</style>

<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<article :class="[$style.root, { [$style.compact]: compact, [$style.list]: list, [$style.plain]: plain, [$style.directory]: directory }]">
	<button type="button" class="_button" :class="$style.content" :aria-label="flash.title" @click="openFlash">
		<div :class="$style.head">
			<div :class="$style.thumb" aria-hidden="true"><i class="ti ti-apps"></i></div>
			<div :class="$style.nameGroup">
				<div :class="$style.name" :title="flash.title"><Mfm :text="flash.title" :plain="true" :nowrap="false"/></div>
				<span v-if="flash.visibility === 'private'" :class="$style.chip"><i class="ti ti-link" aria-hidden="true"></i>{{ i18n.ts._play.unlisted }}</span>
			</div>
		</div>
		<p :class="$style.summary" :title="normalizedSummary || i18n.ts._play.noSummary"><Mfm v-if="normalizedSummary" :text="normalizedSummary" :plain="true" :nowrap="false"/><span v-else>{{ i18n.ts._play.noSummary }}</span></p>
	</button>
	<footer :class="$style.meta">
		<MkA v-if="!compact" :to="userPage(flash.user)" :class="$style.author"><img :class="$style.avatar" :src="avatarUrl" alt=""/><MkUserName :class="$style.authorName" :user="flash.user" :nowrap="true"/></MkA>
		<div :class="$style.statistics">
			<span :class="$style.likes" :title="i18n.ts.numberOfLikes"><i :class="flash.isLiked ? 'ti ti-heart-filled' : 'ti ti-heart'" aria-hidden="true"></i>{{ i18n.tsx._play.likesCount({ count: number(flash.likedCount) }) }}</span>
			<span :class="$style.updatedAt">{{ i18n.ts.updatedAt }} <MkTime :time="flash.updatedAt"/></span>
		</div>
	</footer>
</article>
</template>

<script lang="ts" setup>
import { computed } from 'vue';
import * as Misskey from 'misskey-js';
import { userPage } from '@@/js/user.js';
import { i18n } from '@/i18n.js';
import { getUserAvatar } from '@/utility/get-user-avatar.js';
import { useGlobalEvent } from '@/events.js';
import number from '@/filters/number.js';
import { openFlash as openFlashDialog } from '@/utility/flash-dialog.js';

const props = withDefaults(defineProps<{
	flash: Misskey.entities.Flash;
	/** 作者推荐栏已展示作者，卡片不再重复作者信息。 */
	compact?: boolean;
	list?: boolean;
	plain?: boolean;
	/** 目录卡片与集市共用封面和紧凑排版。 */
	directory?: boolean;
}>(), {
	plain: false,
});

const emit = defineEmits<{
	(ev: 'deleted'): void;
}>();

const avatarUrl = computed(() => getUserAvatar(props.flash.user).avatarUrl);
const normalizedSummary = computed(() => props.flash.summary.replace(/\s+/g, ' ').trim());

function openFlash(event: MouseEvent) {
	const returnFocusTo = event.currentTarget instanceof HTMLElement ? event.currentTarget : null;
	openFlashDialog(props.flash, { returnFocusTo });
}

useGlobalEvent('flashDeleted', id => {
	if (id === props.flash.id) emit('deleted');
});
</script>

<style lang="scss" module>
.root {
	--app-text-secondary: color-mix(in srgb, var(--MI_THEME-fg) 80%, var(--MI_THEME-panel));
	--app-icon-size: 48px;
	--app-head-gap: 12px;
	display: flex;
	flex-direction: column;
	gap: 14px;
	width: 100%;
	height: 100%;
	min-width: 0;
	min-height: 200px;
	padding: var(--MI-cardPadding);
	box-sizing: border-box;
	border-radius: var(--MI-cardRadius);
	background: var(--MI_THEME-panel);
	color: var(--MI_THEME-fg);
	box-shadow: none;
	transition: box-shadow .18s ease;

	&:hover, &:focus-within {
		box-shadow: 0 0 12px var(--MI_THEME-shadow);
	}
}

.content {
	display: flex;
	flex: 1;
	flex-direction: column;
	gap: 12px;
	min-width: 0;
	color: inherit;
	text-align: start;
	text-decoration: none;
	&:hover { text-decoration: none; }
	&:focus-visible { outline: 2px solid var(--MI_THEME-focus); outline-offset: 4px; border-radius: var(--MI-radius); }
}

.head {
	display: flex;
	align-items: center;
	gap: var(--app-head-gap);
	min-width: 0;
}

.thumb {
	display: grid;
	place-items: center;
	flex-shrink: 0;
	width: var(--app-icon-size);
	height: var(--app-icon-size);
	box-sizing: border-box;
	border-radius: calc(var(--MI-radius) * 1.5);
	background: linear-gradient(145deg, var(--MI_THEME-accentedBg), color-mix(in srgb, var(--MI_THEME-accent) 5%, var(--MI_THEME-panelHighlight)));
	color: var(--MI_THEME-accent);
	box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--MI_THEME-accent) 12%, transparent);
	font-size: 23px;
}

.nameGroup {
	flex: 1;
	display: flex;
	flex-direction: column;
	gap: 4px;
	min-width: 0;
}

.name {
	display: -webkit-box;
	overflow: hidden;
	text-overflow: ellipsis;
	-webkit-box-orient: vertical;
	-webkit-line-clamp: 2;
	line-clamp: 2;
	color: var(--MI_THEME-fgHighlighted);
	font-size: 1.14rem;
	font-weight: 600;
	line-height: 1.45;
	overflow-wrap: anywhere;
}

.chip {
	align-self: flex-start;
	display: inline-flex;
	align-items: center;
	gap: 3px;
	padding: 1px 6px;
	border-radius: var(--MI-radius);
	background: var(--MI_THEME-panelHighlight);
	color: var(--app-text-secondary);
	font-size: .79rem;
	line-height: 1.5;
}

.summary {
	display: -webkit-box;
	min-height: 3.2em;
	margin: 0;
	overflow: hidden;
	text-overflow: ellipsis;
	-webkit-box-orient: vertical;
	-webkit-line-clamp: 2;
	line-clamp: 2;
	color: var(--app-text-secondary);
	font-size: 1rem;
	line-height: 1.6;
	overflow-wrap: anywhere;
}

.meta {
	display: flex;
	flex-direction: column;
	gap: 6px;
	min-width: 0;
	margin-top: auto;
	padding-top: 10px;
	border-top: var(--MI-divider);
	color: var(--app-text-secondary);
	font-size: .86rem;
	line-height: 1.5;
}

.author {
	display: inline-flex;
	align-self: flex-start;
	align-items: center;
	gap: 6px;
	max-width: 100%;
	min-width: 0;
	overflow: hidden;
	color: var(--app-text-secondary);
	font-size: .93rem;
	&:hover { color: var(--MI_THEME-link); text-decoration: underline; }
	&:focus-visible { outline: 2px solid var(--MI_THEME-focus); outline-offset: 2px; }
}

.authorName { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }

.avatar {
	flex-shrink: 0;
	width: 20px;
	height: 20px;
	border-radius: 50%;
}

.statistics {
	display: flex;
	flex-wrap: wrap;
	align-items: center;
	justify-content: space-between;
	gap: 4px 10px;
	min-width: 0;
	> span { display: inline-flex; flex-wrap: wrap; align-items: center; gap: 4px; }
	> .likes { flex-wrap: nowrap; gap: var(--MI-iconTextGap); white-space: nowrap; }
}

.likes { color: var(--MI_THEME-fg); font-variant-numeric: tabular-nums; }
.likes > i { color: var(--MI_THEME-accent); }
.likes > :global(.ti-heart-filled) { color: var(--MI_THEME-love); }
.updatedAt { margin-inline-start: auto; }

.compact {
	--app-icon-size: 32px;
	--app-head-gap: 8px;
	gap: 10px;
	height: auto;
	min-height: 0;
	padding: var(--MI-cardPadding);

	.thumb {
		font-size: 16px;
	}

	.name {
		font-size: 1rem;
	}

	.summary {
		min-height: 0;
		font-size: .93rem;
	}
	.meta { padding-top: 8px; font-size: .79rem; }
	.content { gap: 8px; }
}

.list {
	display: grid;
	grid-template-columns: minmax(0, 1fr) minmax(160px, 210px);
	align-items: center;
	gap: 24px;
	height: auto;
	min-height: 0;
	padding: var(--MI-cardPadding);
	.content { gap: 4px; }
	.summary { min-height: 0; margin-inline-start: calc(var(--app-icon-size) + var(--app-head-gap)); }
	.meta { margin-top: 0; padding-top: 0; border-top: 0; }
	.statistics { justify-content: flex-start; }
	.updatedAt { margin-inline-start: 0; }
}

.root.plain {
	height: auto;
	min-height: 0;
	padding: 0;
	border: 0;
	border-radius: 0;
	background: transparent;
	box-shadow: none;

	&:hover,
	&:focus-within {
		box-shadow: none;
	}
}

.root.directory {
	--app-icon-size: 40px;
	--app-head-gap: 10px;
	min-height: 0;
	box-shadow: none;
	transition: box-shadow .18s ease;

	&:hover,
	&:focus-within {
		box-shadow: 0 0 12px var(--MI_THEME-shadow);
	}
}

.directory:not(.list) {
	gap: 10px;
	padding: 12px;
	overflow: hidden;

	.thumb { border-radius: var(--MI-radius); box-shadow: none; font-size: 20px; }
	.content { gap: 8px; }
	.name { font-size: 1.05rem; line-height: 1.4; }
	.chip { font-size: .86rem; }
	.summary { min-height: 0; font-size: .92rem; line-height: 1.5; color: var(--MI_THEME-fgTransparent); }
	.meta { gap: 4px; margin-top: auto; padding-top: 4px; border-top: 0; font-size: .86rem; }
	.author { font-size: .88rem; }
	.statistics { font-size: .86rem; }
}

.directory.list {
	gap: 12px;
	padding: var(--MI-cardPadding);
	.thumb { border-radius: var(--MI-radius); box-shadow: none; font-size: 20px; }
	.name { font-size: 1.05rem; }
	.summary { font-size: .92rem; }
	.meta, .statistics { font-size: .86rem; }
	.author { font-size: .88rem; }
}

@container (max-width: 600px) {
	.list { grid-template-columns: minmax(0, 1fr); gap: 10px; }
	.list .meta { flex-direction: row; flex-wrap: wrap; align-items: center; gap: 6px 12px; padding-top: 10px; border-top: var(--MI-divider); }
	.list .author { flex: 1 1 100px; }
	.list .statistics { flex: 1 1 150px; }
}

@media (prefers-reduced-motion: reduce) {
	.root,
	.root.directory {
		transition: none;
	}
}
</style>

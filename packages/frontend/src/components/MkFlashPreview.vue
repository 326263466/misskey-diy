<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<article :class="[$style.root, { [$style.compact]: compact, [$style.list]: list, [$style.plain]: plain, [$style.directory]: directory }]">
	<button v-if="directory && !list" type="button" class="_button" :class="$style.visual" :aria-label="flash.title" @click="openFlash">
		<span :class="$style.glyph" aria-hidden="true"><i class="ti ti-apps"></i></span>
		<span v-if="flash.visibility === 'private'" :class="[$style.chip, $style.visualChip]"><i class="ti ti-link" aria-hidden="true"></i>{{ i18n.ts._play.unlisted }}</span>
	</button>
	<button type="button" class="_button" :class="$style.content" :aria-label="flash.title" @click="openFlash">
		<div :class="$style.head">
			<div v-if="!directory || list" :class="$style.thumb" aria-hidden="true"><i class="ti ti-apps"></i></div>
			<div :class="$style.nameGroup">
				<div :class="$style.name"><Mfm :text="flash.title" :plain="true" :nowrap="false"/></div>
				<span v-if="flash.visibility === 'private' && (!directory || list)" :class="$style.chip"><i class="ti ti-link" aria-hidden="true"></i>{{ i18n.ts._play.unlisted }}</span>
			</div>
		</div>
		<p :class="$style.summary" :title="flash.summary"><Mfm v-if="flash.summary.trim()" :text="flash.summary" :plain="true" :nowrap="false"/><span v-else>{{ i18n.ts._play.noSummary }}</span></p>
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
	--app-border: color-mix(in srgb, var(--MI_THEME-fg) 8%, var(--MI_THEME-panel));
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
	border: 1px solid var(--app-border);
	border-radius: var(--MI-cardRadius);
	background: var(--MI_THEME-panel);
	color: var(--MI_THEME-fg);
	box-shadow: 0 1px 3px color-mix(in srgb, var(--MI_THEME-shadow) 25%, transparent);
	transition: border-color .18s ease, box-shadow .18s ease;

	&:hover, &:focus-within {
		border-color: color-mix(in srgb, var(--MI_THEME-accent) 32%, var(--MI_THEME-panel));
		box-shadow: 0 5px 16px color-mix(in srgb, var(--MI_THEME-shadow) 55%, transparent);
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
	-webkit-box-orient: vertical;
	-webkit-line-clamp: 2;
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
	-webkit-box-orient: vertical;
	-webkit-line-clamp: 2;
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

.authorName { overflow: hidden; text-overflow: ellipsis; }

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
	min-height: 0;
	border: 0;
	box-shadow: none;
	transition: none;

	&:hover,
	&:focus-within {
		box-shadow: none;
	}
}

.directory:not(.list) {
	gap: 0;
	padding: 0;
	overflow: hidden;

	.content { gap: 5px; padding: var(--MI-cardPadding); }
	.name { font-size: 1em; }
	.summary { min-height: 0; font-size: .85em; }
	.meta { margin-top: auto; padding: 0 var(--MI-cardPadding) var(--MI-cardPadding); border-top: 0; }
	.author { font-size: .85em; }
	.statistics { font-size: .85em; }
	.content:focus-visible { outline-offset: -3px; }
}

.visual {
	position: relative;
	display: grid;
	place-items: center;
	aspect-ratio: 16 / 9;
	background: radial-gradient(circle at 20% 20%, var(--MI_THEME-accentedBg), transparent 70%), linear-gradient(135deg, var(--MI_THEME-panelHighlight), var(--MI_THEME-panel));
	width: 100%;

	&:focus-visible { outline: 2px solid var(--MI_THEME-focus); outline-offset: -3px; }
}

.glyph {
	display: grid;
	place-items: center;
	color: var(--MI_THEME-accent);
	font-size: 40px;
}

.visualChip {
	position: absolute;
	inset: 8px auto auto 8px;
	background: color-mix(in srgb, var(--MI_THEME-panel) 82%, transparent);
}

.directory.list {
	gap: 12px;
	padding: var(--MI-cardPadding);
	.name { font-size: 1em; }
	.summary { font-size: .85em; }
}

@container (max-width: 600px) {
	.list { grid-template-columns: minmax(0, 1fr); gap: 10px; }
	.list .meta { flex-direction: row; flex-wrap: wrap; align-items: center; gap: 6px 12px; padding-top: 10px; border-top: var(--MI-divider); }
	.list .author { flex: 1 1 100px; }
	.list .statistics { flex: 1 1 150px; }
}

@container flash-directory (max-width: 520px) {
	.directory:not(.list) {
		display: grid;
		grid-template-columns: 112px minmax(0, 1fr);
		grid-template-rows: minmax(0, 1fr) auto;
		.visual { grid-column: 1; grid-row: 1 / 3; aspect-ratio: auto; }
		.content { grid-column: 2; }
		.meta { grid-column: 2; }
		.glyph { font-size: 32px; }
	}
}

@container flash-directory (max-width: 360px) {
	.directory:not(.list) { grid-template-columns: 92px minmax(0, 1fr); }
}

@media (prefers-reduced-motion: reduce) {
	.root,
	.root.directory {
		transition: none;
	}
}
</style>

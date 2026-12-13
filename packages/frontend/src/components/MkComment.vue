<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<article ref="rootEl" :class="[$style.comment, { [$style.child]: child, [$style.replying]: replyOpen }]">
	<div v-if="$slots.muted" :class="$style.muted"><slot name="muted"></slot></div>
	<template v-else>
		<MkAvatar :user="user" :class="$style.avatar" link preview imageOnly/>
		<div :class="$style.commentBody">
		<p v-if="deletedText != null" role="status" :class="$style.deleted">{{ deletedText }}</p>
		<template v-else>
			<header :class="$style.meta">
				<div :class="$style.metaContent">
					<div :class="$style.identity">
						<MkUserNameGroup :user="user"><MkA :to="userPage(user)" :class="$style.userName"><MkUserName :user="user"/></MkA></MkUserNameGroup>
						<span v-if="user.id === authorId" class="_compactBadge"><span>{{ i18n.ts.author }}</span></span>
						<slot name="metadata"></slot>
					</div>
					<MkTime :time="createdAt" mode="absolute"/>
				</div>
			</header>
			<div v-if="replyTo" :class="[$style.quote, { [$style.quoteDeleted]: replyTo.isDeleted }]">
				<span :class="$style.quoteText">
					<template v-if="!replyTo.isDeleted">
						<MkUserNameGroup :user="replyTo.user"><span :class="$style.quoteUser">@<MkUserName :user="replyTo.user"/></span></MkUserNameGroup><span>：</span><Mfm :text="replyTo.text ?? ''" :plain="true"/>
					</template>
					<template v-else>{{ i18n.ts.deletedComment }}</template>
				</span>
			</div>
			<div :class="$style.text"><slot></slot></div>
			<div v-if="$slots.contentAfter" :class="$style.contentAfter"><slot name="contentAfter"></slot></div>
			<div v-if="$slots.actions || $slots.actionsAfter || repliesCount != null || likedCount != null || menu" :class="$style.actions">
				<slot name="actions" :actionClass="$style.action" :activeClass="$style.actionActive" :menuClass="$style.menu">
					<button v-if="repliesCount != null" type="button" class="_button" :class="[$style.action, { [$style.actionActive]: replyOpen }]" :aria-label="replyOpen ? i18n.ts._article.cancelReply : i18n.ts.reply" :aria-expanded="replyOpen" :disabled="replyDisabled" @click="emit('reply')"><i class="ti ti-message-circle" aria-hidden="true"></i><span>{{ repliesCount }}</span></button>
					<button v-if="likedCount != null" type="button" class="_button" :class="[$style.action, { [$style.actionActive]: isLiked }]" :aria-label="isLiked ? i18n.ts.unlike : i18n.ts.like" :aria-pressed="isLiked ?? false" :disabled="likeDisabled" @click="emit('like', $event)"><i :class="isLiked ? 'ti ti-heart-filled' : 'ti ti-heart'" aria-hidden="true"></i><span>{{ likedCount }}</span></button>
				</slot>
				<slot name="actionsAfter" :actionClass="$style.action" :dangerClass="$style.actionDanger"></slot>
				<button v-if="menu" ref="menuButton" type="button" class="_button" :class="[$style.action, $style.menu]" :aria-label="i18n.ts.more" aria-haspopup="menu" :aria-expanded="isPopupMenuOpen(menuButton)" :disabled="menuDisabled" @click="emit('menu', $event)"><i class="ti ti-dots" aria-hidden="true"></i></button>
			</div>
			<div v-if="$slots.reply" :class="$style.replyForm"><slot name="reply"></slot></div>
		</template>
		</div>
	</template>
</article>
</template>

<script lang="ts" setup>
import { inject, onBeforeUnmount, useTemplateRef } from 'vue';
import type { entities } from 'misskey-js';
import MkUserNameGroup from '@/components/MkUserNameGroup.vue';
import { isPopupMenuOpen } from '@/composables/use-popup-menu-anchor.js';
import { userPage } from '@@/js/user.js';
import { getScrollContainer, getStickyTop } from '@@/js/scroll.js';
import { i18n } from '@/i18n.js';
import { DI } from '@/di.js';
import { highlightTarget } from '@/utility/highlight-target.js';

defineProps<{
	user: entities.UserLite;
	createdAt: string;
	authorId?: string;
	child?: boolean;
	deletedText?: string;
	replyTo?: { id: string; text: string | null; user: entities.UserLite; isDeleted?: boolean } | null;
	repliesCount?: number;
	likedCount?: number;
	isLiked?: boolean;
	replyOpen?: boolean;
	replyDisabled?: boolean;
	likeDisabled?: boolean;
	menuDisabled?: boolean;
	menu?: boolean;
}>();

const emit = defineEmits<{
	(event: 'reply'): void;
	(event: 'like', ev: MouseEvent): void;
	(event: 'menu', ev: PointerEvent): void;
}>();
const rootEl = useTemplateRef('rootEl');
const menuButton = useTemplateRef('menuButton');
const cancelRouteScroll = inject(DI.routeScrollCancel, null);
let cancelHighlight: (() => void) | null = null;

function highlight(): (() => void) | null {
	cancelHighlight?.();
	cancelHighlight = null;
	const element = rootEl.value;
	if (!element?.isConnected || element.getClientRects().length === 0) return null;
	const container = getScrollContainer(element);
	const margin = Math.max(getStickyTop(element, container) + 16, parseFloat(window.getComputedStyle(element).scrollMarginTop) || 0);
	const top = element.getBoundingClientRect().top - (container?.getBoundingClientRect().top ?? 0)
		+ (container?.scrollTop ?? window.scrollY) - margin;
	// 评论异步加载后自行定位，停止外层对同一 hash 的滚动重试。
	cancelRouteScroll?.();
	cancelHighlight = highlightTarget(element, { scroll: { container: container ?? window, top } });
	return cancelHighlight;
}

onBeforeUnmount(() => cancelHighlight?.());
defineExpose({ rootEl, highlight });
</script>

<style lang="scss" module>
// 操作按钮比文字高约 6px，下方内边距相应减掉，让分割线两侧看起来等距。
.comment {
	display: grid;
	grid-column: 1 / -1;
	grid-template-columns: subgrid;
	position: relative;
	min-width: 0;
	scroll-margin-top: calc(var(--MI-stickyTop, 0px) + 16px);
	padding-block: var(--MI-commentGap) calc(var(--MI-commentGap) - 4px);
	border-radius: var(--MI-radius);
	transition: background-color .15s ease;
}
.replying {
	background: color-mix(in srgb, var(--MI_THEME-fg) 3.5%, transparent);
	margin-inline: -8px;
	padding-inline: 8px;
}
.child {
	--MI-commentColumnGap: var(--MI-commentReplyColumnGap, 10px);
	grid-template-columns: var(--MI-commentAvatarSize) minmax(0, 1fr);
	column-gap: var(--MI-commentColumnGap);
	padding-block: 8px 6px;
	border-top: var(--MI-commentChildDivider, none);
	border-radius: 0;
	&.replying {
		background: color-mix(in srgb, var(--MI_THEME-fg) 4.5%, transparent);
		border-radius: var(--MI-radius);
		padding-block: 7px 6px;
		margin-inline: -6px;
		padding-inline: 6px;
	}
}
.avatar { width: var(--MI-commentAvatarSize); height: var(--MI-commentAvatarSize); }
.commentBody { min-width: 0; }
.deleted { display: flex; align-items: center; min-height: var(--MI-commentAvatarSize); margin: 0; color: var(--MI_THEME-fgTransparentWeak); font-style: italic; }
.muted { grid-column: 1 / -1; width: 100%; text-align: center; color: var(--MI_THEME-fgTransparentWeak); }
.muted > button { padding: 8px; }
.muted > button:focus-visible { outline: 2px solid var(--MI_THEME-focus); }
// 评论使用正文字号，时间和底部操作略小。
.meta { display: flex; align-items: center; gap: var(--MI-userIdentityGap); min-width: 0; font-size: 1em; }
.metaContent { display: flex; flex: 1; flex-wrap: wrap; align-items: baseline; gap: 2px var(--MI-userIdentityGap); min-width: 0; }
.identity { display: flex; flex: 1 1 7em; align-items: center; gap: var(--MI-userIdentityGap); min-width: 0; max-width: 100%; }
.userName { min-width: 0; max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-weight: 600; }
.metaContent > time { flex: none; margin-inline-start: auto; color: var(--MI_THEME-fgTransparentWeak); font-size: .85em; line-height: 1.5; white-space: nowrap; }
.text { margin: 4px 0 0; line-height: 1.6; overflow-wrap: anywhere; }
.contentAfter { margin-top: 4px; }
.contentAfter:empty { display: none; }
.contentAfter > * + * { margin-top: 4px; }
// 引用用左侧细线与浅底色同正文区分，“@用户名：内容”同行紧凑排布，最多两行。
.quote {
	min-width: 0;
	margin-block: 6px 4px;
	padding: 3px 8px;
	border-inline-start: 2px solid color-mix(in srgb, var(--MI_THEME-fg) 22%, transparent);
	border-radius: 0 calc(var(--MI-radius) * .6) calc(var(--MI-radius) * .6) 0;
	background: color-mix(in srgb, var(--MI_THEME-fg) 3.5%, transparent);
	color: var(--MI_THEME-fgTransparentWeak);
	font-size: .9em;
	line-height: 1.45;
}
.quoteDeleted { border-inline-start-style: dashed; font-style: italic; }
.quoteUser { font-weight: 600; color: var(--MI_THEME-fg); }
.quoteUser:focus-visible { outline: 2px solid var(--MI_THEME-focus); outline-offset: 2px; }
.quoteText { min-width: 0; display: -webkit-box; overflow: hidden; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow-wrap: anywhere; }
.actions { display: flex; flex-wrap: wrap; align-items: center; justify-content: flex-start; gap: 4px 16px; margin-top: 4px; color: var(--MI_THEME-fgTransparentWeak); font-size: .92em; font-variant-numeric: tabular-nums; }
.action {
	display: inline-flex;
	align-items: center;
	justify-content: flex-start;
	gap: var(--MI-iconTextGap);
	min-width: 24px;
	min-height: 24px;
	border-radius: 6px;
	transition: color .14s ease;
}
.actions .action > i { font-size: 1em; }
.menu { flex-shrink: 0; min-width: 24px; justify-content: center; color: var(--MI_THEME-fgTransparentWeak); font-size: .95em; }
.action:hover:not(:disabled) { color: var(--MI_THEME-fg); }
.actionDanger:hover:not(:disabled) { color: var(--MI_THEME-error); }
.actionActive, .actionActive:hover:not(:disabled) { color: var(--MI_THEME-accent); }
.action:focus-visible { outline: 2px solid var(--MI_THEME-focus); }
.replyForm { margin-top: 6px; }
</style>

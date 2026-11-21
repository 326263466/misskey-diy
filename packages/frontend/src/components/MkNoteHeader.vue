<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<header :class="[$style.root, { [$style.detailLayout]: detailLayout, [$style.mini]: mini }]">
	<div :class="$style.primaryLine">
		<div :class="$style.authorLine">
			<slot name="avatar"></slot>
			<MkUserNameGroup :user="user">
				<span v-if="mock" :class="$style.name">
					<MkUserName :user="user"/>
				</span>
				<MkA v-else v-user-preview="user.id" :class="$style.name" :to="userPage(user)">
					<MkUserName :user="user"/>
				</MkA>
			</MkUserNameGroup>
			<MkUserRoles :user="user" compact/>
			<span v-if="showAuthorBadge" :class="$style.badge">{{ i18n.ts.author }}</span>
		</div>
		<div v-if="!mini && !detailLayout && (showVisibility || note.visibility !== 'public')" :class="$style.meta">
			<span v-if="!detailLayout && (showVisibility || note.visibility !== 'public')" :title="i18n.ts._visibility[note.visibility]">
				<i v-if="note.visibility === 'public'" class="ti ti-world"></i>
				<i v-if="note.visibility === 'home'" class="ti ti-home"></i>
				<i v-else-if="note.visibility === 'followers'" class="ti ti-lock"></i>
				<i v-else-if="note.visibility === 'specified'" ref="specified" class="ti ti-mail"></i>
			</span>
		</div>
		<template v-if="detailLayout">
			<MkTime v-if="showTime" :time="note.createdAt" mode="date" :class="$style.time"/>
			<span v-if="viewsCount != null" :class="$style.views" :title="i18n.ts.viewsCount"><i class="ti ti-eye" role="img" :aria-label="i18n.ts.viewsCount"></i><span>{{ viewsCount.toLocaleString() }}</span></span>
		</template>
		<component :is="mock ? 'span' : 'MkA'" v-else-if="mini && showTime" :class="$style.time" :to="mock ? undefined : `/notes/${note.id}`"><MkTime :time="note.createdAt" colored/></component>
		<MkA
			v-if="channel"
			:class="$style.channelLink"
			:to="`/channels/${channel.id}`"
			:title="channel.name"
			:aria-label="`${i18n.ts.channel}: ${channel.name}`"
			@click.stop
			@keydown.enter.stop
		>
			<i :class="navigationIcons.channels" aria-hidden="true"></i>
			<span :class="$style.channelName"><Mfm :text="channel.name" :plain="true" :nowrap="true"/></span>
		</MkA>
	</div>
	<div v-if="!mini && !detailLayout && (hasWork || showTime)" :class="$style.secondaryLine">
		<MkUserWork :user="user" :class="$style.work"/>
		<span v-if="hasWork && showTime" :class="$style.separator" aria-hidden="true">·</span>
		<component :is="mock ? 'span' : 'MkA'" v-if="showTime" :class="$style.time" :to="mock ? undefined : `/notes/${note.id}`">
			<MkTime :time="note.createdAt" colored/>
		</component>
	</div>
</header>
</template>

<script lang="ts" setup>
import { computed, inject } from 'vue';
import type * as Misskey from 'misskey-js';
import { i18n } from '@/i18n.js';
import { navigationIcons } from '@/navigation-icons.js';
import { userPage } from '@@/js/user.js';
import { DI } from '@/di.js';
import MkUserWork from '@/components/MkUserWork.vue';
import MkUserNameGroup from '@/components/MkUserNameGroup.vue';
import MkUserRoles from '@/components/MkUserRoles.vue';
import { useUserProfile } from '@/composables/use-user-profile.js';

const props = withDefaults(defineProps<{
	note: Misskey.entities.Note;
	showAuthorBadge?: boolean;
	showTime?: boolean;
	showVisibility?: boolean;
	detailLayout?: boolean;
	viewsCount?: number;
	/** 引用/转发卡片：头像内联名字行，时间紧跟用户名，不显示可见范围图标 */
	mini?: boolean;
}>(), {
	showTime: true,
});

const mock = inject(DI.mock, false);
const inChannel = inject(DI.inChannel, null);
const user = useUserProfile(() => props.note.user);
const hasWork = computed(() => Boolean(user.value.company?.trim() || user.value.jobTitle?.trim()));
const channel = computed(() => props.note.channel != null && inChannel?.value !== props.note.channel.id ? props.note.channel : null);
</script>

<style lang="scss" module>
.root {
	min-width: 0;
	max-width: 100%;
	color: var(--MI_THEME-fgTransparentWeak);
	line-height: 1.3;
}

.primaryLine {
	display: flex;
	align-items: center;
	gap: var(--MI-userIdentityGap);
	min-width: 0;
	max-width: 100%;
	white-space: nowrap;
}

.authorLine {
	display: flex;
	flex: 0 1 auto;
	align-items: center;
	gap: var(--MI-userIdentityGap);
	min-width: 0;
	max-width: 100%;
	overflow: hidden;
}

.name,
.account {
	color: inherit;
	font-size: 1em;
	font-weight: normal;
	text-decoration: none;
}

.name {
	flex: 0 1 auto;
	display: block;
	min-width: 0;
	margin: 0;
	padding: 0;
	color: var(--MI_THEME-fg);
	font-weight: bold;
	overflow: hidden;
	text-overflow: ellipsis;

	&:hover {
		text-decoration: underline;
	}
}

.badge {
	flex-shrink: 0;
	display: block;
	margin: 0;
	font-size: calc(1em - 2px);
	line-height: 1.3;
}

.meta {
	display: flex;
	flex: 0 1 auto;
	align-items: center;
	gap: var(--MI-userIdentityGap);
	min-width: 0;
	max-width: 100%;
	overflow: hidden;
	font-size: calc(1em - 2px);
	color: var(--MI_THEME-fgTransparentWeak);
}

.secondaryLine {
	display: flex;
	align-items: center;
	gap: var(--MI-userIdentityGap);
	min-width: 0;
	margin-top: 1px;
	color: var(--MI_THEME-fgTransparentWeak);
	font-size: .875em;
	line-height: 1.4;
}

.work {
	flex: 0 1 auto;
	margin: 0;
	font-size: inherit;
	line-height: inherit;
}

.account {
	flex: 0 1 auto;
	display: block;
	color: inherit;
	font-size: inherit;
	font-weight: normal;
	text-decoration: none;
	min-width: 0;
	overflow: hidden;
	text-overflow: ellipsis;

	&:hover {
		text-decoration: none;
	}
}

.separator {
	flex-shrink: 0;
}

.channelLink {
	flex: 1 1 auto;
	display: flex;
	align-items: center;
	justify-content: flex-end;
	gap: var(--MI-iconTextGap);
	min-width: auto;
	max-width: 50%;
	margin-left: auto;
	color: var(--MI_THEME-fgTransparentWeak);
	font-size: .85em;
	font-weight: normal;
	text-decoration: none;

	> i {
		flex: none;
		color: inherit;
	}

	&:hover .channelName {
		text-decoration: underline;
	}

	&:focus-visible {
		border-radius: 2px;
		outline: 2px solid var(--MI_THEME-focus);
		outline-offset: 2px;
	}
}

.channelName {
	min-width: 0;
	width: 0;
	flex-basis: content;
	overflow: hidden;
	color: inherit;
	text-overflow: ellipsis;
	white-space: nowrap;
}

.time {
	flex-shrink: 0;
	white-space: nowrap;
}

// mini 布局的时间内联在名字后，沿用原先次行的时间字号
.mini .time {
	font-size: .875em;
}

.detailLayout .primaryLine {
	font-size: .9em;
	line-height: 1.6;
}

.detailLayout .name {
	font-weight: normal;
	white-space: nowrap;
}

.detailLayout .time {
	flex-shrink: 1;
	min-width: 0;
	overflow: hidden;
	text-overflow: ellipsis;
}

.detailLayout .channelLink {
	// 详情页频道与日期同为辅助信息，避免频道在长标题行里显得过小。
	font-size: 1em;
}

.views {
	display: inline-flex;
	align-items: center;
	gap: var(--MI-iconTextGap);
	white-space: nowrap;
	font-variant-numeric: tabular-nums;

	> span {
		// 按数字字形居中，避免字体上下留白使数字看起来偏上。
		text-box-trim: trim-both;
		text-box-edge: cap alphabetic;
	}
}

</style>

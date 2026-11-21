<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<div ref="rootEl" class="_panel" :class="$style.root">
	<div class="_imageContainer" :class="$style.banner">
		<img v-if="user.bannerUrl" class="_imageBackground" :src="prefer.s.disableShowingAnimatedImages ? getStaticImageUrl(user.bannerUrl) : user.bannerUrl" alt=""/>
	</div>
	<MkA :to="userPage(user)">
		<MkAvatar :class="$style.avatar" :user="user" indicator/>
	</MkA>
	<div :class="$style.title" data-search-highlight>
		<div :class="$style.nameRow">
			<MkUserNameGroup :user="user">
				<MkA :class="$style.name" :to="userPage(user)"><span v-if="remarkName" :title="`${i18n.ts.name}: ${user.name ?? user.username}`">{{ remarkName }}</span><MkUserName v-else :user="user" :nowrap="true"/></MkA>
			</MkUserNameGroup>
			<MkUserRoles :user="user" compact/>
		</div>
		<p :class="$style.username"><MkAcct :user="user"/></p>
	</div>
	<span v-if="$i && $i.id !== user.id && user.isFollowed" :class="$style.followed">{{ i18n.ts.followsYou }}</span>
	<div :class="$style.description">
		<dl v-if="user.company || user.jobTitle" :class="$style.work">
			<div v-if="user.company">
				<dt>{{ i18n.ts._profile.company }}</dt>
				<dd>{{ user.company }}</dd>
			</div>
			<div v-if="user.jobTitle">
				<dt>{{ i18n.ts._profile.jobTitle }}</dt>
				<dd>{{ user.jobTitle }}</dd>
			</div>
		</dl>
		<div v-if="user.description" :class="$style.mfm" data-search-highlight>
			<Mfm :text="user.description" :author="user"/>
		</div>
		<span v-else style="color: var(--MI_THEME-fgTransparentWeak);">{{ i18n.ts.noAccountDescription }}</span>
	</div>
	<div :class="$style.status">
		<MkA :class="$style.statusItem" :to="userPage(user, 'notes')">
			<p :class="$style.statusItemLabel">{{ i18n.ts.notes }}</p><span :class="$style.statusItemValue">{{ number(user.notesCount) }}</span>
		</MkA>
		<MkA v-if="isFollowingVisibleForMe(user)" :class="$style.statusItem" :to="userPage(user, 'following')">
			<p :class="$style.statusItemLabel">{{ i18n.ts.following }}</p><span :class="$style.statusItemValue">{{ number(user.followingCount) }}</span>
		</MkA>
		<MkA v-if="isFollowersVisibleForMe(user)" :class="$style.statusItem" :to="userPage(user, 'followers')">
			<p :class="$style.statusItemLabel">{{ i18n.ts.followers }}</p><span :class="$style.statusItemValue">{{ number(user.followersCount) }}</span>
		</MkA>
	</div>
	<MkFollowButton v-if="user.id != $i?.id" :class="$style.follow" :user="user"/>
</div>
</template>

<script lang="ts" setup>
import { ref, unref, useTemplateRef, watch } from 'vue';
import * as Misskey from 'misskey-js';
import MkFollowButton from '@/components/MkFollowButton.vue';
import MkUserNameGroup from '@/components/MkUserNameGroup.vue';
import MkUserRoles from '@/components/MkUserRoles.vue';
import number from '@/filters/number.js';
import { userPage } from '@@/js/user.js';
import { i18n } from '@/i18n.js';
import { $i } from '@/i.js';
import { isFollowingVisibleForMe, isFollowersVisibleForMe } from '@/utility/isFfVisibleForMe.js';
import { getStaticImageUrl } from '@/utility/media-proxy.js';
import { prefer } from '@/preferences.js';
import { useUserStatistics } from '@/composables/use-user-statistics.js';
import { useUserStatisticsVisibility } from '@/composables/use-user-statistics-visibility.js';
import { useUserProfile } from '@/composables/use-user-profile.js';
import { useUserRemark } from '@/composables/use-user-remark.js';

const props = defineProps<{
	user: Misskey.entities.UserDetailed;
}>();

const sourceUser = ref(props.user);
const user = useUserProfile(sourceUser);
const rootEl = useTemplateRef('rootEl');
const cardVisible = useUserStatisticsVisibility(rootEl);
useUserStatistics(sourceUser, { active: cardVisible });
const remarkName = useUserRemark(() => unref(cardVisible) ? user.value.id : null);
watch(() => props.user, value => {
	sourceUser.value = value;
});
</script>

<style lang="scss" module>
.root {
	position: relative;
}

.banner {
	height: 84px;
	background-color: rgba(0, 0, 0, 0.1);
}

.avatar {
	display: block;
	position: absolute;
	top: 62px;
	left: 13px;
	z-index: 2;
	width: 58px;
	height: 58px;
	border: solid 4px var(--MI_THEME-panel);
}

.title {
	display: block;
	padding: 10px 12px 10px 88px;
}

.nameRow {
	display: flex;
	flex-wrap: wrap;
	align-items: center;
	gap: var(--MI-userIdentityGap);
	min-width: 0;
}

.name {
	display: inline-block;
	flex: 0 1 auto;
	min-width: 0;
	max-width: 100%;
	margin: 0;
	font-weight: bold;
	line-height: 16px;
	white-space: nowrap;
	overflow: hidden;
	text-overflow: ellipsis;
}

.username {
	display: block;
	margin: 0;
	line-height: 16px;
	font-size: 0.8em;
	color: var(--MI_THEME-fgTransparentWeak);
}

.followed {
	position: absolute;
	top: 12px;
	left: 12px;
	padding: 4px 8px;
	color: #fff;
	background: rgba(0, 0, 0, 0.7);
	font-size: 0.85em;
	border-radius: 6px;
}

.description {
	color: var(--MI_THEME-fgTransparent);
	padding: var(--MI-cardPadding);
	font-size: 0.8em;
	border-top: var(--MI-divider);
}

.mfm {
	display: -webkit-box;
	-webkit-line-clamp: 3;
	-webkit-box-orient: vertical;
	overflow: hidden;
}

.work {
	display: flex;
	flex-wrap: wrap;
	gap: 4px 16px;
	margin: 0 0 8px;

	> div {
		display: flex;
		gap: 6px;
		min-width: 0;
	}

	dt {
		flex-shrink: 0;
		color: var(--MI_THEME-fgTransparentWeak);
	}

	dd {
		color: var(--MI_THEME-fgTransparentWeak);
		margin: 0;
		min-width: 0;
		overflow-wrap: anywhere;
	}
}

.status {
	padding: var(--MI-cardPadding);
	border-top: var(--MI-divider);
}

.statusItem {
	color: var(--MI_THEME-fgTransparent);
	display: inline-block;
	width: 33%;
}

.statusItemLabel {
	margin: 0;
	font-size: 0.85em;
	color: var(--MI_THEME-fgTransparentWeak);
}

.statusItemValue {
	font-size: 1em;
	color: inherit;
}

.follow {
	position: absolute !important;
	top: 8px;
	right: 8px;
}
</style>

<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<div ref="rootEl" :class="[$style.root, { [$style.plain]: plain && !author, [$style.author]: author, _panel: author }]">
	<template v-if="author">
		<div :class="$style.authorHeader">
			<img v-if="bannerUrl" :class="$style.banner" :src="bannerUrl" alt=""/>
		</div>
		<div :class="$style.authorBody">
			<div :class="$style.authorIdentity">
				<MkAvatar :class="$style.authorAvatar" :user="user" imageOnly/>
				<div :class="$style.authorTitle">
					<div :class="$style.authorNameRow">
						<MkUserNameGroup :user="user">
							<MkA :class="$style.authorName" :to="userPage(user)"><MkUserName :user="user" :nowrap="true"/></MkA>
						</MkUserNameGroup>
						<MkUserRoles :user="user" compact/>
					</div>
					<span ref="descriptionEl" :class="$style.authorDescription" :title="descriptionClipped ? authorDescription || `@${acct(user)}` : undefined"><Mfm v-if="authorDescription" :text="authorDescription" :plain="true" :nowrap="true" :author="user"/><template v-else>@{{ acct(user) }}</template></span>
				</div>
			</div>
			<div :class="$style.statistics">
				<MkA :class="$style.statistic" :to="userPage(user, 'pages')">
					<span :class="$style.statisticValue">{{ articleStats ? number(articleStats.articlesCount) : '—' }}</span>
					<span :class="$style.statisticLabel">{{ i18n.ts._article.article }}</span>
				</MkA>
				<div :class="$style.statistic">
					<span :class="$style.statisticValue">{{ articleStats ? number(articleStats.articleViewsCount) : '—' }}</span>
					<span :class="$style.statisticLabel">{{ i18n.ts._article.views }}</span>
				</div>
				<button v-if="detailedUser && isFollowersVisibleForMe(detailedUser)" type="button" class="_button" :class="$style.statistic" @click="openUserFollowDialog(detailedUser, 'followers')">
					<span :class="$style.statisticValue">{{ number(detailedUser.followersCount) }}</span>
					<span :class="$style.statisticLabel">{{ i18n.ts.followers }}</span>
				</button>
				<div v-else :class="$style.statistic">
					<span :class="$style.statisticValue">{{ !detailedUser && cachedCard?.followersCount != null ? number(cachedCard.followersCount) : '—' }}</span>
					<span :class="$style.statisticLabel">{{ i18n.ts.followers }}</span>
				</div>
			</div>
			<div v-if="user.id !== $i?.id" :class="$style.actions">
				<MkFollowButton v-if="followUser" :class="[$style.action, $style.followAction]" :user="followUser" @update:user="sourceUser = $event"/>
				<MkA v-if="canChat" :class="[$style.action, $style.messageAction]" :to="`/chat/user/${user.id}`">{{ i18n.ts.directMessage }}</MkA>
			</div>
		</div>
	</template>
	<template v-else>
		<MkAvatar :class="$style.avatar" :user="user" title=""/>
		<div :class="$style.body">
			<div :class="$style.nameRow">
				<MkUserNameGroup :user="user">
					<span :class="$style.name"><MkUserName :user="user" :nowrap="true"/></span>
				</MkUserNameGroup>
				<MkUserRoles :user="user" compact/>
			</div>
			<span v-tooltip="subTooltip" :class="$style.sub"><slot name="sub"><span class="_monospace">@{{ acct(user) }}</span></slot></span>
		</div>
		<MkMiniChart v-if="chartValues" :class="$style.chart" :src="chartValues"/>
	</template>
</div>
</template>

<script lang="ts" setup>
import * as Misskey from 'misskey-js';
import { computed, onMounted, ref, useTemplateRef, watch } from 'vue';
import MkMiniChart from '@/components/MkMiniChart.vue';
import MkFollowButton from '@/components/MkFollowButton.vue';
import MkUserNameGroup from '@/components/MkUserNameGroup.vue';
import MkUserRoles from '@/components/MkUserRoles.vue';
import { misskeyApi, misskeyApiGet } from '@/utility/misskey-api.js';
import { acct, userPage } from '@@/js/user.js';
import { $i } from '@/i.js';
import { i18n } from '@/i18n.js';
import { prefer } from '@/preferences.js';
import number from '@/filters/number.js';
import { getStaticImageUrl } from '@/utility/media-proxy.js';
import { isFollowersVisibleForMe } from '@/utility/isFfVisibleForMe.js';
import { openUserFollowDialog } from '@/utility/user-follow-dialog.js';
import { publishUserProfileUpdate, useUserProfile } from '@/composables/use-user-profile.js';
import { useUserStatistics } from '@/composables/use-user-statistics.js';
import { useUserStatisticsVisibility } from '@/composables/use-user-statistics-visibility.js';
import { readAuthorCard, saveAuthorCard } from '@/utility/author-card-cache.js';

const props = withDefaults(defineProps<{
	user: Misskey.entities.User;
	withChart?: boolean;
	author?: boolean;
	cachePath?: string;
	preview?: boolean;
	subTooltip?: string;
	plain?: boolean;
}>(), {
	withChart: true,
	author: false,
	plain: false,
});

const chartValues = ref<number[] | null>(null);
const sourceUser = ref<Misskey.entities.UserDetailed | null>(null);
const cachedCard = computed(() => {
	const snapshot = props.cachePath ? readAuthorCard(props.cachePath) : null;
	return snapshot?.user.id === props.user.id ? snapshot : null;
});
const detailedUser = useUserProfile(sourceUser);
const user = useUserProfile(() => sourceUser.value ?? props.user);
const authorDescription = computed(() => {
	const description = detailedUser.value ? detailedUser.value.description : cachedCard.value?.description ?? ('description' in user.value ? user.value.description : null);
	return typeof description === 'string' ? description.trim().replace(/\s+/gu, ' ') : '';
});
const descriptionEl = useTemplateRef('descriptionEl');
const descriptionClipped = ref(false);
watch([descriptionEl, authorDescription], ([element], _, onCleanup) => {
	if (!element) return;
	const measure = () => { descriptionClipped.value = element.scrollWidth > element.clientWidth; };
	const observer = new ResizeObserver(measure);
	observer.observe(element);
	measure();
	onCleanup(() => observer.disconnect());
}, { flush: 'post' });
const articleStats = ref<Misskey.Endpoints['articles/stats']['res'] | null>(null);
const rootEl = useTemplateRef('rootEl');
const statisticsRootEl = computed(() => props.author ? rootEl.value : null);
useUserStatistics(sourceUser, { active: useUserStatisticsVisibility(statisticsRootEl, computed(() => props.author && !props.preview)) });
const bannerUrl = computed(() => {
	const url = detailedUser.value ? detailedUser.value.bannerUrl : cachedCard.value?.bannerUrl;
	return url && prefer.s.disableShowingAnimatedImages ? getStaticImageUrl(url) : url;
});
// 资料返回前按缓存的关系显示按钮；同一个按钮实例随后换成最新资料，不重新挂载。
const cachedRelation = computed(() => cachedCard.value?.relation ?? null);
const followUser = computed(() => detailedUser.value ?? (cachedRelation.value ? { ...user.value, ...cachedRelation.value } as Misskey.entities.UserDetailed : null));
const canChat = computed(() => $i?.policies.chatAvailability === 'available' && (detailedUser.value ?? cachedRelation.value)?.canChat && user.value.host == null);

// 按用户 ID 监听：缓存的作者换成文章返回的同一作者时不中断请求，关注、私信按钮不再推迟出现。
watch(() => [props.user.id, props.author, props.preview] as const, ([id, author, preview], previous, onCleanup) => {
	const value = props.user;
	// 同一用户重新加载时保留已取得的资料和统计，避免关注、私信按钮闪烁。
	const sameUser = previous?.[0] === id && previous[1] === author;
	if (!sameUser) {
		sourceUser.value = author && 'bannerUrl' in value ? value : null;
		articleStats.value = cachedCard.value?.user.id === id ? cachedCard.value.stats : null;
	}
	if (!author || preview) return;

	const controller = new AbortController();
	onCleanup(() => controller.abort());
	const previousProfile = user.value;
	misskeyApi('users/show', { userId: value.id }, undefined, controller.signal).then(result => {
		if (controller.signal.aborted) return;
		// 最新徽章可清除已撤销的佩戴，但不能覆盖请求期间刚保存的选择。
		if (user.value === previousProfile) publishUserProfileUpdate(result.id, { badgeRoles: result.badgeRoles, selectedBadgeRoleId: result.selectedBadgeRoleId, staffRole: result.staffRole });
		sourceUser.value = result;
	}).catch(() => { /* 资料加载失败时保留已有身份信息。 */ });
	misskeyApi('articles/stats', { userId: value.id }, undefined, controller.signal).then(result => {
		if (!controller.signal.aborted) articleStats.value = result;
	}).catch(() => { /* 未取得的统计保留占位，不显示虚构的零。 */ });
}, { immediate: true });

watch([detailedUser, articleStats], ([value, stats]) => {
	if (!props.cachePath || !value || props.preview) return;
	saveAuthorCard({
		path: props.cachePath, user: value, bannerUrl: value.bannerUrl, description: value.description, stats,
		followersCount: isFollowersVisibleForMe(value) ? value.followersCount : null,
		relation: { isFollowing: value.isFollowing, hasPendingFollowRequestFromYou: value.hasPendingFollowRequestFromYou, isLocked: value.isLocked, canChat: value.canChat },
	});
});

onMounted(() => {
	if (props.withChart && !props.author) {
		misskeyApiGet('charts/user/notes', { userId: props.user.id, limit: 16 + 1, span: 'day' }).then(res => {
			// 今日のぶんの値はまだ途中の値であり、それも含めると大抵の場合前日よりも下降しているようなグラフになってしまうため今日は弾く
			res.inc.splice(0, 1);
			chartValues.value = res.inc;
		});
	}
});
</script>

<style lang="scss" module>
$bodyTitleHieght: 18px;
$bodyInfoHieght: 16px;

.root {
	display: flex;
	align-items: center;
	padding: var(--MI-cardPadding);
	background: var(--MI_THEME-panel);
	border-radius: var(--MI-radius);
}

.root.plain {
	padding: 0;
	border-radius: 0;
	background: transparent;
}

.avatar {
	display: block;
	width: ($bodyTitleHieght + $bodyInfoHieght);
	height: ($bodyTitleHieght + $bodyInfoHieght);
	margin-right: 12px;
}

.body {
	flex: 1;
	min-width: 0;
	font-size: 0.9em;
	color: var(--MI_THEME-fg);
	padding-right: 8px;
}

.name {
	display: block;
	flex: 0 1 auto;
	min-width: 0;
	max-width: 100%;
	min-height: $bodyTitleHieght;
	white-space: nowrap;
	overflow: hidden;
	text-overflow: ellipsis;
	line-height: $bodyTitleHieght;
}

.nameRow,
.authorNameRow {
	display: flex;
	flex-wrap: wrap;
	align-items: center;
	gap: var(--MI-userIdentityGap);
	min-width: 0;
}

.sub {
	display: block;
	width: 100%;
	font-size: 95%;
	color: var(--MI_THEME-fgTransparentWeak);
	line-height: $bodyInfoHieght;
	white-space: nowrap;
	overflow: hidden;
	text-overflow: ellipsis;
}

.chart {
	height: 30px;
}

.author {
	display: block;
	padding: 0;
	overflow: clip;
	border-radius: var(--MI-cardRadius);
}

.authorHeader {
	position: relative;
	height: 54px;
	background: var(--MI-userBannerBg);
}

.banner {
	position: absolute;
	inset: 0;
	width: 100%;
	height: 100%;
	object-fit: cover;
}

.authorBody {
	display: flex;
	flex-direction: column;
	box-sizing: border-box;
	gap: 11px;
	padding: 0 16px 14px;
}

.authorIdentity {
	position: relative;
	display: flex;
	align-items: flex-start;
	gap: 10px;
	min-width: 0;
	width: 100%;
}

.authorAvatar {
	flex-shrink: 0;
	width: 48px;
	height: 48px;
	margin-top: -18px;
	box-shadow: 0 0 0 3px var(--MI_THEME-panel), 0 4px 12px color-mix(in srgb, var(--MI_THEME-shadow) 14%, transparent);
}

.authorTitle {
	display: flex;
	flex: 1;
	flex-direction: column;
	gap: 2px;
	min-width: 0;
	padding-top: 7px;
}

.authorName {
	flex: 0 1 auto;
	min-width: 0;
	font-size: 1.05rem;
	font-weight: 700;
	letter-spacing: -0.01em;
	line-height: 1.3;
	color: var(--MI_THEME-fg);
	overflow: hidden;
	white-space: nowrap;
	text-overflow: ellipsis;
	transition: color .15s ease;

	&:hover {
		color: var(--MI_THEME-accent);
		text-decoration: none;
	}
}

.authorDescription {
	display: block;
	font-size: .9rem;
	line-height: 1.35;
	color: var(--MI_THEME-fgTransparentWeak);
	overflow: hidden;
	white-space: nowrap;
	text-overflow: ellipsis;
}

.statistics {
	display: grid;
	grid-template-columns: repeat(3, minmax(0, 1fr));
	gap: 4px;
	padding-top: 9px;
	border-top: 1px solid color-mix(in srgb, var(--MI_THEME-fg) 6%, transparent);
}

.statistic {
	font: inherit;
	color: inherit;
	flex: 1;
	min-width: 0;
	display: flex;
	flex-direction: column;
	align-items: center;
	gap: 1px;
	padding: 2px;
	border-radius: 8px;
	text-decoration: none;
	transition: color .15s ease, background-color .15s ease;

	&:is(a, button):hover {
		background: color-mix(in srgb, var(--MI_THEME-fg) 4%, transparent);
		color: var(--MI_THEME-accent);
		text-decoration: none;
	}

	&:is(a, button):focus-visible {
		outline: 2px solid var(--MI_THEME-focus);
		outline-offset: -2px;
	}
}

.statisticValue {
	max-width: 100%;
	line-height: 1.25;
	font-size: 1.15rem;
	font-weight: 700;
	letter-spacing: -0.02em;
	font-variant-numeric: tabular-nums;
	white-space: nowrap;
	overflow: hidden;
	text-overflow: ellipsis;
}

.statisticLabel {
	line-height: 1.3;
	font-size: .9rem;
	white-space: nowrap;
	color: var(--MI_THEME-fgTransparentWeak);
}

.actions {
	position: relative;
	display: flex;
	gap: 8px;
	height: 34px;
	flex-shrink: 0;
}

// 叠加类名提高优先级，覆盖 MkFollowButton 的默认尺寸；关注按钮的状态配色由其统一提供。
.actions > .action.action {
	flex: 1;
	display: flex;
	align-items: center;
	justify-content: center;
	min-width: 0;
	width: auto;
	height: 34px;
	padding: 0 12px;
	box-sizing: border-box;
	border: 1px solid transparent;
	border-radius: 999px;
	font-size: .95rem;
	font-weight: 600;
	text-decoration: none;
	-webkit-backdrop-filter: none;
	backdrop-filter: none;
	transition: background-color .15s ease, color .15s ease, border-color .15s ease, box-shadow .15s ease, transform .1s ease;

	&:focus-visible { outline: 2px solid var(--MI_THEME-focus); outline-offset: 2px; }
	&:not(:disabled):active { transform: scale(.96); }
	&:disabled { cursor: progress; opacity: .7; }
}

// 私信：胶囊描边按钮，悬停轻柔填充主题浅底。
.actions > .messageAction.messageAction {
	color: var(--MI_THEME-accent);
	background: transparent;
	border-color: color-mix(in srgb, var(--MI_THEME-accent) 36%, transparent);

	&:hover {
		background: var(--MI_THEME-accentedBg);
		border-color: var(--MI_THEME-accent);
	}
}

@media (prefers-reduced-motion: reduce) {
	.actions > .action.action { transition: none; &:not(:disabled):active { transform: none; } }
}
</style>

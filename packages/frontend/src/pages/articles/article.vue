<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<PageWithHeader :hideHeader="!mobileLayout" hideTitle embedded :pageScroll="!inWindow" :class="[$style.page, { [$style.mobile]: mobileLayout }]">
	<template v-if="mobileLayout" #header-actions>
		<div :class="$style.mobileHeader">
			<button type="button" class="_button" :class="$style.mobileHeaderButton" :aria-label="i18n.ts.goBack" @click="goBack"><i class="ti ti-arrow-left" aria-hidden="true"></i></button>
			<button type="button" class="_button" :class="$style.mobileHeaderButton" :disabled="!article" :aria-label="i18n.ts.share" @click="share"><i :class="navigationIcons.share" aria-hidden="true"></i></button>
		</div>
	</template>
	<div v-if="(mobileLayout || !sidebarVisible) && active && pageActive && headings.length > 0" :class="$style.floatingToc">
		<XArticleToc :headings="headings" :previewId="previewId" compact floating/>
	</div>
	<component :is="mobileLayout && prefer.s.enablePullToRefresh ? MkPullToRefresh : 'div'" :refresher="refreshArticle" class="_pageBody" :class="[$style.reader, { [$style.inWindow]: inWindow }]" :aria-busy="loading && !article">
		<div :class="$style.layout">
			<aside v-if="!mobileLayout" :class="$style.sideActions" :aria-label="i18n.ts._article.article" :data-detail-actions="active && pageActive ? 'true' : undefined">
				<button type="button" class="_button" :class="[$style.sideAction, { [$style.liked]: article?.isLiked }]" :aria-label="article?.isLiked ? i18n.ts.unlike : i18n.ts.like" :aria-pressed="article?.isLiked ?? false" :disabled="liking" @click="toggleLike"><i :class="article?.isLiked ? 'ti ti-heart-filled' : 'ti ti-heart'" aria-hidden="true"></i><span :class="$style.count" aria-hidden="true">{{ article?.likedCount ?? 0 }}</span></button>
				<button type="button" class="_button" :class="$style.sideAction" :aria-label="i18n.ts._article.comment" @click="comments?.focus()"><i class="ti ti-message-circle" aria-hidden="true"></i><span :class="$style.count" aria-hidden="true">{{ commentsCount }}</span></button>
				<button type="button" class="_button" :class="[$style.sideAction, { [$style.favorited]: isFavorited }]" :aria-label="isFavorited ? i18n.ts.unfavorite : i18n.ts.favorite" :aria-pressed="isFavorited" :disabled="favoriting" @click="toggleFavorite"><i :class="isFavorited ? 'ti ti-star-filled' : 'ti ti-star'" aria-hidden="true"></i></button>
				<button type="button" class="_button" :class="$style.sideAction" :aria-label="i18n.ts.share" @click="share"><i :class="navigationIcons.share" aria-hidden="true"></i></button>
				<MkAbuseReportButton :target="article ? { type: 'article', article } : null" :authorId="authorUser?.id" iconOnly showToGuests :class="$style.sideAction"/>
			</aside>
			<div v-if="article" class="_gaps_m _cardStack" :class="$style.content">
				<article class="_panel _panelPadding" :class="[$style.article, { [$style.withFloatingToc]: mobileLayout && headings.length > 0 }]" @contextmenu.stop="onContextmenu">
					<header class="_gaps_s" :class="$style.articleHeader">
						<div :class="$style.titleRow">
							<h1 :class="$style.title">{{ article.title }}</h1>
						</div>
						<div :class="$style.meta">
							<MkUserNameGroup :user="article.user"><MkA :to="userPage(article.user)" :class="$style.author"><MkUserName :user="article.user" :class="$style.authorName"/></MkA></MkUserNameGroup>
							<MkTime :time="article.createdAt" mode="absolute" precision="minute"/>
							<span :class="$style.views" :title="i18n.ts.viewsCount"><i class="ti ti-eye" role="img" :aria-label="i18n.ts.viewsCount"></i>{{ (article.articleViews ?? 0).toLocaleString() }}</span>
							<span v-if="article.updatedAt !== article.createdAt" :class="$style.updatedAt">{{ i18n.ts.updatedAt }}<MkTime :time="article.updatedAt" mode="absolute" precision="minute"/></span>
							<MkA v-if="article.userId === $i?.id" :to="`/articles/edit/${article.id}`" :class="$style.edit">{{ i18n.ts.edit }}</MkA>
							<button v-if="article.userId === $i?.id" type="button" class="_textButton" :class="$style.edit" @click="editCommentRules">{{ i18n.ts._commentPolicy.title }}</button>
						</div>
						<div v-if="!mobileLayout" class="_buttons" :class="$style.inlineActions">
							<MkButton small :primary="article.isLiked" :disabled="liking" :aria-label="article.isLiked ? i18n.ts.unlike : i18n.ts.like" :aria-pressed="article.isLiked" @click="toggleLike"><i class="ti ti-heart" aria-hidden="true"></i> {{ article.likedCount }}</MkButton>
							<MkButton small @click="comments?.focus()"><i class="ti ti-message-circle" aria-hidden="true"></i> {{ i18n.ts._article.comment }} {{ commentsCount }}</MkButton>
							<MkButton small :primary="isFavorited" :disabled="favoriting" :aria-pressed="isFavorited" @click="toggleFavorite"><i class="ti ti-star" aria-hidden="true"></i> {{ isFavorited ? i18n.ts.unfavorite : i18n.ts.favorite }}</MkButton>
							<MkButton small @click="share"><i :class="navigationIcons.share" aria-hidden="true"></i> {{ i18n.ts.share }}</MkButton>
							<MkAbuseReportButton :target="{ type: 'article', article }"/>
							<MkButton small :wait="loading" @click="fetchArticle"><i class="ti ti-refresh" aria-hidden="true"></i> {{ i18n.ts.reload }}</MkButton>
						</div>
					</header>
					<div class="_gaps_m" :aria-busy="loading" :inert="loading">
						<div ref="articleBodyEl">
							<MkMarkdown :previewId="previewId" :text="articleBody(article)" @catalog="headings = $event"/>
						</div>
						<MkTipSection :key="article.id" :class="$style.tipSection" :recipient="article.user" targetType="page" :targetId="article.id"/>
					</div>
					<div v-if="article.articleTags?.length" :class="$style.tags"><MkA v-for="tag in article.articleTags" :key="tag" :to="`/articles/tag/${encodeURIComponent(tag)}`">#{{ tag }}</MkA></div>
				</article>
				<MkComments ref="comments" :source="{ type: 'article', articleId: article.id, authorId: article.userId, count: commentsCount, commentPolicy: article.commentPolicy, commentMinFollowDays: article.commentMinFollowDays, canComment }" :panel="!mobileLayout" :composerDocked="mobileLayout && active && pageActive" @countChange="updateCommentsCount" @accessDenied="refreshCommentAccess"/>
			</div>
			<MkError v-else-if="failed" @retry="fetchArticle"/>
			<div v-else :class="$style.content" data-content-loading>
				<MkLoading/>
			</div>
		</div>
		<aside v-if="!inWindow && !mobileLayout" ref="sidebarEl" :class="$style.sidebar" :data-article-sidebar="active && pageActive && sidebarVisible ? 'true' : undefined">
			<template v-if="sidebarVisible && active && pageActive">
				<!-- 缓存和正式数据共用一个卡片实例，文章加载完成时不重建，头像和横幅不重新淡入。 -->
				<MkUserCardMini v-if="authorUser" :user="authorUser" :withChart="false" :cachePath="authorPath" author/>
				<div v-else :class="$style.authorSkeleton" aria-busy="true">
					<div :class="$style.skeletonBanner" aria-hidden="true"></div>
					<div :class="$style.skeletonIdentity" aria-hidden="true"><span></span><span></span></div>
					<div :class="$style.skeletonStats" aria-hidden="true"><span v-for="index in 3" :key="index"></span></div>
					<div :class="$style.skeletonAction" aria-hidden="true"></div>
				</div>
				<div v-if="article" data-page-column :class="$style.sidebarSticky" @wheel="onSidebarWheel">
					<XArticleToc v-if="headings.length > 0" :headings="headings" :previewId="previewId" :compact="false"/>
					<MkDetailRecommendations :excludeId="article.id"/>
				</div>
			</template>
		</aside>
	</component>
</PageWithHeader>
</template>

<script lang="ts" setup>
import { computed, inject, onActivated, onBeforeUnmount, onDeactivated, ref, useId, useTemplateRef, watch } from 'vue';
import type { Ref } from 'vue';
import type { entities } from 'misskey-js';
import { url } from '@@/js/config.js';
import { getScrollContainer } from '@@/js/scroll.js';
import MkMarkdown from '@/components/MkMarkdown.vue';
import type { MarkdownHeading } from '@/components/MkMarkdown.vue';
import MkButton from '@/components/MkButton.vue';
import MkTipSection from '@/components/MkTipSection.vue';
import MkUserCardMini from '@/components/MkUserCardMini.vue';
import MkUserNameGroup from '@/components/MkUserNameGroup.vue';
import MkDetailRecommendations from '@/components/MkDetailRecommendations.vue';
import MkComments from '@/components/MkComments.vue';
import MkPullToRefresh from '@/components/MkPullToRefresh.vue';
import XArticleToc from '@/pages/articles/article.toc.vue';
import { DI } from '@/di.js';
import { $i } from '@/i.js';
import { pleaseLogin } from '@/utility/please-login.js';
import { i18n } from '@/i18n.js';
import { navigationIcons } from '@/navigation-icons.js';
import { commentSettings } from '@/types/comments.js';
import { chooseCommentPolicy } from '@/utility/comment-policy.js';
import { useGlobalEvent } from '@/events.js';
import { definePage } from '@/page.js';
import { prefer } from '@/preferences.js';
import { articleBody, isArticle, takePublishedArticle } from '@/utility/article.js';
import { misskeyApi } from '@/utility/misskey-api.js';
import { isAccountSessionErrorHandled } from '@/utility/account-session-error.js';
import { openShareDialog } from '@/utility/share-dialog.js';
import { likeBurst } from '@/utility/confetti.js';
import { useArticleReading } from '@/composables/use-article-engagement.js';
import { useArticleCapture } from '@/composables/use-article-capture.js';
import { userPage } from '@@/js/user.js';
import { useRouter } from '@/router.js';
import { getArticleMenu } from '@/utility/get-article-menu.js';
import { readAuthorCard } from '@/utility/author-card-cache.js';
import { getAbuseReportMenu } from '@/utility/abuse-report.js';
import { deviceKind } from '@/utility/device-kind.js';
import type { MenuItem } from '@/types/menu.js';
import MkAbuseReportButton from '@/components/MkAbuseReportButton.vue';
import * as os from '@/os.js';

const props = defineProps<{ articleId: string }>();
const router = useRouter();
const mobileLayout = inject<Readonly<Ref<boolean>>>('mobileLayout', computed(() => deviceKind === 'smartphone' || window.innerWidth <= 500));
const article = ref<entities.Page | null>(null);
const failed = ref<unknown>(null);
const loading = ref(true);
const liking = ref(false);
const favoriting = ref(false);
const isFavorited = ref(false);
const canComment = ref(false);
const commentsCount = ref(0);
let commentsRevision = 0;

function updateCommentsCount(count: number) {
	commentsRevision++;
	commentsCount.value = count;
}

const comments = useTemplateRef('comments');
const previewId = `article-${useId()}`;
const headings = ref<MarkdownHeading[]>([]);
const active = ref(true);
const pageActive = inject(DI.pageActive, ref(true));
const articleBodyEl = useTemplateRef('articleBodyEl');
useArticleCapture(() => article.value, {
	active: () => active.value && pageActive.value && !loading.value,
	updated: value => {
		const changed = article.value && (article.value.commentPolicy !== value.commentPolicy || article.value.commentMinFollowDays !== value.commentMinFollowDays);
		article.value = value;
		if (changed) refreshCommentAccess();
	},
	unavailable: () => { article.value = null; failed.value = { code: 'NO_SUCH_ARTICLE' }; headings.value = []; },
});
useArticleReading(
	() => article.value ? { id: article.value.id, text: articleBody(article.value) } : null,
	articleBodyEl,
	() => active.value && pageActive.value && !loading.value,
);
const detailActionsLoading = inject(DI.detailActionsLoading, ref(true));
const inWindow = inject<boolean>('inWindow', false);
const authorPath = computed(() => `/articles/${props.articleId}`);
const cachedAuthor = computed(() => readAuthorCard(authorPath.value));
const authorUser = computed(() => article.value?.user ?? cachedAuthor.value?.user ?? null);
const sidebarEl = useTemplateRef('sidebarEl');
const sidebarVisible = ref(false);
// 列宽和断点由外壳 CSS 首屏决定，这里只决定目录在哪一列挂载。
watch(sidebarEl, (element, _previous, onCleanup) => {
	sidebarVisible.value = false;
	if (!element) return;
	const updateVisibility = () => { sidebarVisible.value = element.getBoundingClientRect().width > 0; };
	const observer = new ResizeObserver(updateVisibility);
	observer.observe(element);
	updateVisibility();
	onCleanup(() => observer.disconnect());
}, { flush: 'post' });
onActivated(() => { active.value = true; });
onDeactivated(() => { active.value = false; });

// 右栏吸顶区本身可以滚动。还没吸顶时，滚轮先滚动页面，让作者卡移出；吸顶后才在右栏内滚动目录和推荐。
function onSidebarWheel(ev: WheelEvent) {
	const region = ev.currentTarget as HTMLElement;
	const page = getScrollContainer(region.parentElement);
	if (page == null || ev.deltaY === 0) return;
	const down = ev.deltaY > 0;
	const stickyBoundary = page.getBoundingClientRect().top + page.clientTop + (parseFloat(getComputedStyle(page).paddingTop) || 0) + (parseFloat(getComputedStyle(region).top) || 0);
	const stuck = region.getBoundingClientRect().top <= stickyBoundary + 1;
	const regionCanScroll = down ? region.scrollTop + region.clientHeight < region.scrollHeight - 1 : region.scrollTop > 0;
	if (stuck && regionCanScroll) return;
	const pageCanScroll = down ? page.scrollTop + page.clientHeight < page.scrollHeight - 1 : page.scrollTop > 0;
	if (!pageCanScroll) return;
	ev.preventDefault();
	const unit = ev.deltaMode === WheelEvent.DOM_DELTA_LINE ? 16 : ev.deltaMode === WheelEvent.DOM_DELTA_PAGE ? page.clientHeight : 1;
	page.scrollBy({ top: ev.deltaY * unit, behavior: 'instant' });
}

let request = 0;

function restorePublishedArticle() {
	const published = takePublishedArticle(router, props.articleId);
	if (published === undefined) return false;
	if (published === null) {
		void fetchArticle();
		return true;
	}
	request++;
	article.value = published.article;
	canComment.value = published.canComment;
	commentsCount.value = published.commentsCount;
	isFavorited.value = published.isFavorited;
	headings.value = [];
	failed.value = null;
	loading.value = false;
	if (active.value && pageActive.value) detailActionsLoading.value = false;
	return true;
}

watch(() => active.value && pageActive.value, visible => {
	if (visible) restorePublishedArticle();
});
useGlobalEvent('userRelationshipChanged', id => {
	const current = article.value;
	if (active.value && pageActive.value && current?.userId === id && (current.commentPolicy === 'followers' || current.commentPolicy === 'mutuals')) void fetchArticle();
});

async function refreshArticle() {
	if (!loading.value) await Promise.all([fetchArticle(), comments.value?.reload()]);
}

function refreshCommentAccess() {
	canComment.value = false;
	void fetchArticle();
}

async function editCommentRules() {
	const current = article.value;
	if (!current || current.userId !== $i?.id) return;
	const choice = await chooseCommentPolicy(commentSettings(current));
	if (!choice || article.value?.id !== current.id || (choice.commentPolicy === current.commentPolicy && choice.commentMinFollowDays === current.commentMinFollowDays)) return;
	try {
		await os.apiWithDialog('pages/update', { pageId: current.id, ...choice });
		if (article.value?.id === current.id) refreshCommentAccess();
	} catch { /* The API dialog displays the error. */ }
}

async function fetchArticle() {
	const sequence = ++request;
	const currentComments = commentsRevision;
	loading.value = true;
	failed.value = null;
	try {
		const result = await misskeyApi('articles/show', { articleId: props.articleId });
		if (sequence !== request) return;
		if (!isArticle(result.article)) throw new Error('Not an article');
		article.value = result.article;
		canComment.value = result.canComment;
		if (currentComments === commentsRevision) commentsCount.value = result.commentsCount;
		isFavorited.value = result.isFavorited;
	} catch (error) {
		if (sequence !== request) return;
		failed.value = error;
		if ((error as { code?: string } | null)?.code === 'NO_SUCH_ARTICLE') {
			article.value = null;
			headings.value = [];
			return;
		}
		if (article.value && !isAccountSessionErrorHandled(error)) os.toast(i18n.ts.somethingHappened, 'error');
	} finally {
		if (sequence === request) {
			loading.value = false;
			if (active.value && pageActive.value) detailActionsLoading.value = false;
		}
	}
}

async function toggleLike(event: MouseEvent) {
	if (!article.value || liking.value) return;
	const target = event.currentTarget;
	if (!await pleaseLogin()) return;
	const current = article.value;
	if (!current || liking.value) return;
	const liked = !current.isLiked;
	liking.value = true;
	try {
		const result = await misskeyApi('articles/like', { articleId: current.id, liked });
		current.likedCount = result.likedCount;
		current.isLiked = result.isLiked;
		if (liked && result.isLiked) likeBurst(target);
	} catch (error) { if (!isAccountSessionErrorHandled(error)) os.toast(i18n.ts.somethingHappened, 'error'); } finally { liking.value = false; }
}

async function toggleFavorite() {
	if (!article.value || favoriting.value) return;
	if (!await pleaseLogin()) return;
	const current = article.value;
	if (!current || favoriting.value) return;
	favoriting.value = true;
	try {
		const result = await misskeyApi('articles/favorite', { articleId: current.id, favorited: !isFavorited.value });
		if (article.value?.id === current.id) isFavorited.value = result.isFavorited;
	} catch (error) { if (!isAccountSessionErrorHandled(error)) os.toast(i18n.ts.somethingHappened, 'error'); } finally { favoriting.value = false; }
}

function share() {
	if (!article.value) return;
	openShareDialog({ title: article.value.title, text: article.value.summary ?? undefined, url: `${url}/articles/${article.value.id}` });
}

function goBack() {
	if (router.canGoBack.value) router.back();
	else router.push('/');
}

function articleMenu(): MenuItem[] {
	const current = article.value;
	if (!current) return [];
	const menu = getArticleMenu(current, router, 'detail');
	if (!mobileLayout.value) return menu;
	const items: MenuItem[] = [];
	if ($i && current.userId !== $i.id) items.push(getAbuseReportMenu({ type: 'article', article: current }, () => article.value?.id === current.id));
	if (items.length > 0) items.push({ type: 'divider' });
	return [...items, ...menu];
}

function onContextmenu(event: PointerEvent) {
	if (!article.value || window.getSelection()?.toString()) return;
	if (event.target instanceof Element && event.target.closest('a[href], img, video, audio, input, textarea, select')) return;
	os.contextMenu(articleMenu(), event);
}

watch(() => props.articleId, () => {
	article.value = null;
	headings.value = [];
	if (!restorePublishedArticle()) void fetchArticle();
}, { immediate: true });
onBeforeUnmount(() => { request++; });
definePage(() => ({ title: article.value?.title || i18n.ts._article.article, documentTitle: article.value?.title ?? null, icon: 'ti ti-file-text' }));
</script>

<style lang="scss" module>
@use '../../styles/layout.scss' as layout;
@use '../../styles/page-header.scss';

.page.mobile {
	--MI-pageHeaderRadius: 0px;
	background: var(--MI_THEME-panel);
	color: var(--MI_THEME-fg);
	border-radius: 0;
}

.mobile {
	:global([data-page-header]) > div > div:has(> .mobileHeader) {
		flex: 1;
		min-width: 0;
		max-width: none;
		padding: 0;
	}

	.reader {
		grid-template-columns: minmax(0, 1fr);
		padding-inline: env(safe-area-inset-left, 0px) env(safe-area-inset-right, 0px);
	}
	.layout { display: block; }
	.content { gap: 0; }
	.article { border-radius: 0; }
	.withFloatingToc .titleRow { padding-inline-end: 52px; }
	.title { font-size: 1.45em; line-height: 1.4; }
}

.floatingToc {
	position: sticky;
	top: calc(var(--MI-stickyTop, 0px) + 12px);
	z-index: 1;
	display: flex;
	justify-content: flex-end;
	height: 0;
	padding-inline-end: max(12px, env(safe-area-inset-right, 0px));
	pointer-events: none;
}

.mobileHeader {
	display: flex;
	align-items: center;
	justify-content: space-between;
	gap: 2px;
	width: 100%;
	min-height: var(--MI-mobileHeaderHeight);
	padding: 0 max(8px, env(safe-area-inset-right, 0px)) 0 max(8px, env(safe-area-inset-left, 0px));
	box-sizing: border-box;
	background: var(--MI_THEME-panel);
	color: var(--MI_THEME-fg);
}
.mobileHeaderButton {
	@include page-header.action;
	--height: var(--MI-mobileTouchTarget);
	--MI-headerActionSize: var(--MI-mobileTouchTarget);
	color: var(--MI_THEME-fg);
	font-size: 1em;
	line-height: 1;

	&:disabled { opacity: .5; }
	&:focus-visible { outline: 2px solid var(--MI_THEME-focus); outline-offset: -2px; }
}
.reader {
	display: grid;
	grid-template-columns: var(--MI-detailColumns, minmax(0, 1fr));
	column-gap: var(--MI-detailColumnGap, 0px);
	align-items: stretch;

	&.inWindow { grid-template-columns: minmax(0, 1fr); }
}
.layout { min-width: 0; container-type: inline-size; }
.sidebar {
	display: var(--MI-detailSidebarDisplay, none);
	flex-direction: column;
	gap: var(--MI-cardGap);
	min-width: 0;
	align-self: stretch;

	> * { flex-shrink: 0; }
}
// 作者卡自然滚出视口；目录和推荐一起吸顶，整栏仍随正文滚动。
.sidebarSticky {
	@include layout.pageColumnScroll(var(--MI-stickyTop, 0px));
	display: flex;
	flex-direction: column;
	gap: var(--MI-cardGap);

	> * { flex-shrink: 0; }
}
.authorSkeleton {
	display: flex;
	flex-direction: column;
	gap: 11px;
	padding-bottom: 14px;
	overflow: clip;
	border-radius: var(--MI-cardRadius);
	background: var(--MI_THEME-panel);
}
.skeletonBanner { height: 54px; background: var(--MI-userBannerBg); }
.skeletonIdentity {
	position: relative; display: flex; align-items: flex-start; gap: 10px; padding: 0 16px;
	> span { width: 48px; height: 48px; margin-top: -29px; flex-shrink: 0; border-radius: 50%; background: var(--MI_THEME-panelHighlight); box-shadow: 0 0 0 3px var(--MI_THEME-panel); }
	> span + span { width: 112px; height: 32px; margin-top: 2px; border-radius: var(--MI-cardRadius); box-shadow: none; }
}
.skeletonStats { display: flex; justify-content: space-around; align-items: center; height: 38px; margin-inline: 16px; padding-top: 9px; border-top: 1px solid color-mix(in srgb, var(--MI_THEME-fg) 6%, transparent); }
.skeletonStats > span { width: 36px; height: 28px; border-radius: var(--MI-cardRadius); background: var(--MI_THEME-panelHighlight); }
.skeletonAction { height: 32px; margin-inline: 16px; border-radius: 999px; background: var(--MI_THEME-panelHighlight); }
.article { position: relative; display: flex; flex-direction: column; gap: 4px; min-width: 0; }
.articleHeader { padding-block-end: 4px; border-bottom: var(--MI-divider); }
.content { min-width: 0; }
.titleRow { display: flex; align-items: flex-start; justify-content: space-between; gap: 16px; }
.titleRow > .title { min-width: 0; flex: 1; }
.title { margin: 0; font-size: 1.7em; overflow-wrap: anywhere; color: var(--MI_THEME-fg); }
.meta { display: flex; flex-wrap: wrap; align-items: center; gap: var(--MI-userIdentityGap); min-width: 0; white-space: nowrap; color: var(--MI_THEME-fgTransparentWeak); font-size: .9em; line-height: 1.6; }
.author { display: inline-flex; align-items: center; min-width: 0; max-width: 100%; }
.authorName { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.edit { margin-inline-start: auto; flex-shrink: 0; white-space: nowrap; }
.views, .updatedAt { display: inline-flex; align-items: center; gap: var(--MI-userIdentityGap); white-space: nowrap; }
.views { gap: var(--MI-iconTextGap); }
.updatedAt { min-width: 0; flex-wrap: wrap; }
.tags { display: flex; align-self: flex-start; flex-wrap: wrap; gap: 8px; }
.tags > a { padding: 5px 10px; border-radius: 4px; color: var(--MI_THEME-accent); background: var(--MI_THEME-accentedBg); font-size: .9em; }
// _gaps_m 提供 21px 间距，与打赏组件的留白合计 60px。
.tipSection { margin-top: calc(60px - 21px); }
.sideActions { display: none; }
.sideAction { position: relative; display: grid; place-items: center; width: 48px; height: 48px; border-radius: 50%; background: var(--MI_THEME-panel); color: var(--MI_THEME-fgTransparentWeak); font-size: 20px; line-height: 1; transition: color .15s ease; }
// 悬停和已操作统一用主题色，图标与角标同步变色。
.sideAction:hover:not(:disabled), .sideAction:focus-visible, .sideAction.liked, .sideAction.favorited { color: var(--MI_THEME-accent); }
.sideAction:disabled { cursor: wait; opacity: 0.6; }
.count { position: absolute; top: 0; right: -6px; padding: 2px 5px; border-radius: var(--MI-radius); background: var(--MI_THEME-fgTransparentWeak); color: var(--MI_THEME-panel); font-size: 11px; line-height: 1; transition: background-color .15s ease; }
.sideAction:hover:not(:disabled) > .count, .sideAction:focus-visible > .count, .sideAction.liked > .count { background: var(--MI_THEME-accent); color: var(--MI_THEME-fgOnAccent); }
@media (prefers-reduced-motion: reduce) { .sideAction, .count { transition: none; } }
@container (min-width: 700px) {
	.layout { display: grid; grid-template-columns: 64px minmax(0, 1fr); gap: var(--MI-margin); align-items: start; }
	.sideActions { position: sticky; top: layout.stickyColumnTop(calc(var(--MI-stickyTop, 0px) + 48px)); display: flex; flex-direction: column; align-items: center; gap: 20px; margin-top: 48px; }
	.inlineActions { display: none; }
}
</style>

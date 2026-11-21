<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<article
	v-if="!unavailable"
	ref="rootEl"
	:class="[$style.root, {
		_panel: !plain,
		[$style.previewOnly]: previewOnly,
		[$style.plain]: plain,
		[$style.featured]: variant === 'featured',
		[$style.compact]: variant === 'compact',
		[$style.grid]: variant === 'grid',
		[$style.withoutCover]: !article.eyeCatchingImage,
	}]"
	@contextmenu.stop="onContextmenu"
>
	<div :class="$style.body">
		<component :is="previewOnly ? 'div' : 'MkA'" :to="previewOnly ? undefined : `/articles/${article.id}`" :target="previewOnly ? undefined : '_blank'" :class="$style.link" @contextmenu.capture.stop="onContextmenu">
			<h2 :class="$style.title" :title="article.title" data-search-highlight>{{ article.title }}</h2>
			<p v-if="summary" :class="[$style.summary, { [$style.searchSummary]: searchQuery }]" :title="summary" data-search-highlight>{{ summary }}</p>
		</component>
		<div v-if="variant === 'grid'" :class="$style.gridMeta">
			<div :class="$style.gridCategory">
				<component :is="previewOnly ? 'span' : 'MkA'" v-if="gridCategory" :to="previewOnly ? undefined : gridCategoryPath" :title="gridCategory">{{ gridCategory }}</component>
			</div>
			<div :class="$style.gridStats">
				<span :title="i18n.ts._article.views"><i class="ti ti-eye" aria-hidden="true"></i>{{ numberFormat.format(article.articleViews ?? 0) }}</span>
				<span :title="i18n.ts.like"><i class="ti ti-thumb-up" aria-hidden="true"></i>{{ numberFormat.format(article.likedCount ?? 0) }}</span>
			</div>
		</div>
		<div v-else :class="$style.meta">
			<div :class="$style.details">
				<MkUserNameGroup :user="article.user">
					<component :is="previewOnly ? 'span' : 'MkA'" :to="previewOnly ? undefined : userPage(article.user)" :class="$style.author" :title="article.user.name ?? article.user.username"><MkUserName :user="article.user"/></component>
				</MkUserNameGroup>
				<span :class="$style.statsDivider" aria-hidden="true"></span>
				<span :class="$style.likes" :title="i18n.ts._article.views"><i class="ti ti-eye" aria-hidden="true"></i>{{ numberFormat.format(article.articleViews ?? 0) }}</span>
				<span :class="$style.likes" :title="i18n.ts.like"><i class="ti ti-thumb-up" aria-hidden="true"></i>{{ numberFormat.format(article.likedCount ?? 0) }}</span>
				<MkA v-if="!previewOnly && article.userId === $i?.id" :to="`/articles/edit/${article.id}`" class="_textButton" :class="$style.edit">{{ i18n.ts.edit }}</MkA>
			</div>
			<div v-if="category || tags.length > 0" :class="$style.tags">
				<component :is="previewOnly ? 'span' : 'MkA'" v-if="category" :to="previewOnly ? undefined : `/articles/category/${encodeURIComponent(category.id)}`" :class="$style.tag" :title="category.name">{{ category.name }}</component>
				<component :is="previewOnly ? 'span' : 'MkA'" v-for="tag in tags" :key="tag" :to="previewOnly ? undefined : `/articles/tag/${encodeURIComponent(tag)}`" :class="$style.tag" :title="tag">{{ tag }}</component>
			</div>
		</div>
		<div v-if="variant === 'grid'" :class="$style.gridFooter">
			<div :class="$style.gridAuthor">
				<MkAvatar :user="article.user" :class="$style.gridAvatar" :link="!previewOnly" :preview="!previewOnly"/>
				<component :is="previewOnly ? 'span' : 'MkA'" :to="previewOnly ? undefined : userPage(article.user)" :class="$style.gridAuthorName" :title="article.user.name ?? article.user.username"><MkUserName :user="article.user"/></component>
			</div>
			<MkTime :time="article.createdAt" mode="date" :class="$style.gridDate"/>
		</div>
	</div>
	<component :is="previewOnly || !article.eyeCatchingImage ? 'div' : 'MkA'" v-if="variant === 'grid' || article.eyeCatchingImage" :to="previewOnly || !article.eyeCatchingImage ? undefined : `/articles/${article.id}`" :target="previewOnly || !article.eyeCatchingImage ? undefined : '_blank'" :class="$style.coverLink" :aria-label="article.title" @contextmenu.capture.stop="onContextmenu">
		<MkMediaImage v-if="article.eyeCatchingImage" :image="article.eyeCatchingImage" cover disableImageLink :controls="false" :class="$style.cover"/>
		<div v-else :class="$style.coverPlaceholder" aria-hidden="true"><i class="ti ti-photo"></i></div>
	</component>
</article>
</template>

<script lang="ts" setup>
import { computed, inject, ref, useTemplateRef, watch } from 'vue';
import type { entities } from 'misskey-js';
import MkMediaImage from '@/components/MkMediaImage.vue';
import MkAvatar from '@/components/global/MkAvatar.vue';
import MkTime from '@/components/global/MkTime.vue';
import MkUserNameGroup from '@/components/MkUserNameGroup.vue';
import { userPage } from '@@/js/user.js';
import { $i } from '@/i.js';
import { i18n } from '@/i18n.js';
import { instance } from '@/instance.js';
import { useRouter } from '@/router.js';
import { getArticleMenu } from '@/utility/get-article-menu.js';
import { articleBody } from '@/utility/article.js';
import { searchExpression, searchSnippet } from '@/utility/search-highlight.js';
import { useArticleExposure } from '@/composables/use-article-engagement.js';
import { useArticleCapture } from '@/composables/use-article-capture.js';
import { useContentCaptureVisibility } from '@/composables/use-content-capture-visibility.js';
import { DI } from '@/di.js';
import * as os from '@/os.js';

const props = withDefaults(defineProps<{
	article: entities.Page;
	previewOnly?: boolean;
	searchQuery?: string;
	plain?: boolean;
	variant?: 'list' | 'featured' | 'compact' | 'grid';
}>(), {
	plain: false,
	variant: 'list',
});
const router = useRouter();
const rootEl = useTemplateRef('rootEl');
const pageActive = inject(DI.pageActive, ref(true));
const emit = defineEmits<{ updated: [article: entities.Page]; unavailable: [] }>();
const article = ref(props.article);
const unavailable = ref(false);
watch(() => props.article, value => { article.value = value; unavailable.value = false; });
const captureVisible = useContentCaptureVisibility(rootEl);
useArticleCapture(() => props.article, {
	active: () => !props.previewOnly && pageActive.value && captureVisible.value,
	updated: value => { article.value = value; emit('updated', value); },
	unavailable: () => { unavailable.value = true; emit('unavailable'); },
});
useArticleExposure(() => article.value, rootEl, () => !props.previewOnly && pageActive.value);
const category = computed(() => instance.articleCategories?.find(item => item.id === article.value.articleCategoryId));
const tags = computed(() => article.value.articleTags?.slice(0, 3) ?? []);
const gridCategory = computed(() => category.value?.name ?? tags.value[0] ?? '');
const gridCategoryPath = computed(() => category.value ? `/articles/category/${encodeURIComponent(category.value.id)}` : tags.value[0] ? `/articles/tag/${encodeURIComponent(tags.value[0])}` : undefined);
const summary = computed(() => {
	const supplied = article.value.summary?.trim() ?? '';
	const body = article.value.content ? articleBody(article.value).replace(/!?\[([^\]]*)\]\([^)]*\)/gu, '$1').replace(/[#*_`>~]/gu, '').replace(/\s+/gu, ' ').trim() : '';
	const query = props.searchQuery ?? '';
	const expression = searchExpression(query);
	if (expression) {
		if (expression.test(supplied)) return searchSnippet(supplied, query);
		expression.lastIndex = 0;
		if (expression.test(body)) return searchSnippet(body, query);
	}
	return supplied || body.slice(0, 256);
});
const numberFormat = new Intl.NumberFormat('en', { notation: 'compact', maximumFractionDigits: 1 });

function onContextmenu(event: PointerEvent) {
	if (props.previewOnly) return;
	if (window.getSelection()?.toString()) return;
	os.contextMenu(getArticleMenu(article.value, router), event);
}
</script>

<style lang="scss" module>
.root {
	container: articlePreview / inline-size;
	display: flex;
	align-items: stretch;
	gap: 20px;
	padding: var(--MI-cardPadding);
	min-width: 0;
	text-align: left;

	// 与频道列表卡片的悬停反馈一致，但连续列表行不显示描边。
	&:not(.previewOnly):not(.plain):not(.featured):not(.compact) {
		position: relative;
		transition:
			background-color .18s ease,
			box-shadow .18s ease;

		&:hover {
			z-index: 1;
			background: var(--MI_THEME-panelHighlight);
			box-shadow: 0 4px 16px color-mix(in srgb, var(--MI_THEME-shadow) 35%, transparent);
		}

		&:active {
			background: color-mix(in srgb, var(--MI_THEME-panelHighlight) 72%, var(--MI_THEME-panel));
		}
	}
}

.root.plain {
	padding: 0;
	border-radius: 0;
	background: transparent;
	box-shadow: none;
}

.body { display: flex; flex-direction: column; justify-content: space-between; flex: 1; min-width: 0; min-height: 90px; }
.link { display: block; min-width: 0; &:hover { text-decoration: none; } }
.title { margin: 0 0 6px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: var(--MI_THEME-fg); font-size: 16px; font-weight: 600; line-height: 24px; }
.summary { margin: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: var(--MI_THEME-fgTransparentWeak); font-size: 13px; line-height: 22px; }
.searchSummary {
	display: -webkit-box;
	-webkit-box-orient: vertical;
	-webkit-line-clamp: 3;
	white-space: normal;
	overflow-wrap: anywhere;
}
.coverLink {
	position: relative;
	display: block;
	flex: 0 0 135px;
	border-radius: var(--MI-cardRadius);
	overflow: clip;

	> .cover {
		position: absolute;
		inset: 0;
		display: block;
		width: 100%;
		height: 100%;
		object-fit: cover;
	}
}

.meta {
	display: flex;
	flex-wrap: nowrap;
	align-items: center;
	justify-content: space-between;
	gap: var(--MI-userIdentityGap);
	min-width: 0;
	margin-top: 12px;
	color: var(--MI_THEME-fgTransparentWeak);
	font-size: 12px;
	line-height: 20px;
	white-space: nowrap;
}

.details {
	display: flex;
	align-items: center;
	flex: 1;
	gap: var(--MI-userIdentityGap);
	min-width: 0;
}

.author { min-width: 0; max-width: 12em; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: inherit; }
.statsDivider { flex-shrink: 0; height: 1em; border-inline-start: var(--MI-divider); }
.likes { display: inline-flex; align-items: center; flex-shrink: 0; gap: var(--MI-iconTextGap); white-space: nowrap; }
.edit { flex-shrink: 0; color: inherit; }
.tags { display: flex; align-items: center; justify-content: flex-end; gap: var(--MI-userIdentityGap); min-width: 0; max-width: 45%; margin-left: auto; }
.tag { min-width: 0; padding: 0 6px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; border-radius: 2px; background: var(--MI_THEME-buttonBg); color: inherit; }

@media (max-width: 500px) {
	.root { gap: 12px; }
	.body { min-height: 84px; }
}

@container articlePreview (max-width: 520px) {
	.coverLink { flex-basis: clamp(64px, 26cqi, 96px); }
}

.root.featured,
.root.compact {
	transition: background-color .18s ease;

	&:hover { background: var(--MI_THEME-panelHighlight); }

	.title {
		display: -webkit-box;
		-webkit-box-orient: vertical;
		-webkit-line-clamp: 2;
		margin: 0;
		white-space: normal;
		overflow-wrap: anywhere;
	}

	.link:focus-visible,
	.coverLink:focus-visible {
		outline: 2px solid var(--MI_THEME-focus);
		outline-offset: -2px;
	}

}

.root.featured {
	flex-direction: column;
	gap: 0;
	padding: 0;

	.coverLink {
		order: -1;
		flex: 0 0 auto;
		aspect-ratio: 2;
		max-height: 220px;
		border-radius: 0;
	}

	.body {
		gap: 12px;
		min-height: 0;
		padding: var(--MI-cardPadding);
	}

	.title {
		font-size: 20px;
		line-height: 1.5;
	}

	.summary {
		display: -webkit-box;
		-webkit-box-orient: vertical;
		-webkit-line-clamp: 2;
		margin-top: 8px;
		white-space: normal;
		overflow-wrap: anywhere;
	}

	.meta { margin-top: auto; }

	&.withoutCover {
		min-height: 260px;
		background: color-mix(in srgb, var(--MI_THEME-accent) 5%, var(--MI_THEME-panel));

		.body { padding: var(--MI-cardPadding); }
		.summary { -webkit-line-clamp: 4; }
	}
}

.root.compact {
	display: grid;
	grid-template-columns: minmax(0, 1fr) 80px;
	grid-template-rows: minmax(0, 1fr) auto;
	gap: 12px;
	padding: var(--MI-cardPadding);

	.body { display: contents; }
	.link { grid-column: 1; grid-row: 1; }
	.summary { display: none; }
	.meta { grid-column: 1 / -1; grid-row: 2; margin-top: 0; }
	.tags .tag:not(:first-child) { display: none; }
	&.withoutCover { grid-template-columns: minmax(0, 1fr); }

	.coverLink {
		grid-column: 2;
		grid-row: 1;
		align-self: center;
		height: 96px;
	}
}

.root.grid {
	flex-direction: column;
	gap: 0;
	padding: 0;
	overflow: clip;
	background: var(--MI_THEME-panel);
	transition: background-color .18s ease, box-shadow .18s ease;

	&:hover {
		background: var(--MI_THEME-panelHighlight);
		box-shadow: 0 4px 16px color-mix(in srgb, var(--MI_THEME-shadow) 35%, transparent);
	}

	&:active {
		background: color-mix(in srgb, var(--MI_THEME-panelHighlight) 72%, var(--MI_THEME-panel));
	}

	.body {
		gap: 0;
		min-height: 0;
		padding: var(--MI-cardPadding);
	}

	.link:focus-visible,
	.coverLink:focus-visible,
	.gridAuthorName:focus-visible {
		outline: 2px solid var(--MI_THEME-focus);
		outline-offset: -2px;
	}

	.title {
		margin: 0;
		font-size: 16px;
		line-height: 24px;
	}

	.summary {
		display: block;
		margin-top: 6px;
		-webkit-line-clamp: initial;
		-webkit-box-orient: initial;
		white-space: nowrap;
	}

	.link { min-height: 52px; }

	.coverLink {
		order: -1;
		flex: 0 0 auto;
		width: 100%;
		aspect-ratio: 16 / 10;
		border-radius: 0;
	}

	.gridMeta {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--MI-userIdentityGap);
		min-width: 0;
		margin-top: 12px;
		color: var(--MI_THEME-fgTransparentWeak);
		font-size: 12px;
		line-height: 20px;
	}

	.gridCategory {
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
		color: var(--MI_THEME-accent);
	}

	.gridStats {
		display: flex;
		align-items: center;
		gap: var(--MI-userIdentityGap);
		flex-shrink: 0;

		> span {
			display: inline-flex;
			align-items: center;
			gap: var(--MI-iconTextGap);
			white-space: nowrap;
		}
	}

	.gridFooter {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--MI-userIdentityGap);
		min-width: 0;
		margin-top: 12px;
		padding-top: 12px;
		border-top: var(--MI-divider);
		color: var(--MI_THEME-fgTransparentWeak);
		font-size: 12px;
		line-height: 20px;
	}

	.gridAuthor {
		display: flex;
		align-items: center;
		gap: var(--MI-userIdentityGap);
		min-width: 0;
	}

	.gridAvatar {
		flex-shrink: 0;
		width: 24px;
		height: 24px;
	}

	.gridAuthorName,
	.gridDate {
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.gridAuthorName {
		color: inherit;
	}

	.gridDate {
		flex-shrink: 0;
	}

	.coverPlaceholder {
		display: grid;
		place-items: center;
		width: 100%;
		height: 100%;
		background: color-mix(in srgb, var(--MI_THEME-accent) 7%, var(--MI_THEME-panelHighlight));
		color: var(--MI_THEME-fgTransparentWeak);
		font-size: 32px;
	}
}
</style>

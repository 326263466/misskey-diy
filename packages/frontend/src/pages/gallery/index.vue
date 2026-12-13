<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<PageWithHeader hideHeader :loading="loading" :class="$style.root">
	<template v-if="!requiresSignin && ($i || tab === 'explore')" #header>
		<MkPageHeader hideTitle tabsInline translucentOnScroll :class="$style.toolbar" :tabs="$i ? sections : []" :tab="tab" @update:tab="selectSection">
			<template #actions>
				<div :class="$style.controls">
					<button v-if="tab === 'explore'" type="button" class="_button" :class="$style.sort" :title="sortLabel" :aria-label="sortLabel" aria-haspopup="menu" :aria-expanded="sortMenuOpen" @click="showSortMenu">
						<i class="ti ti-arrows-sort" aria-hidden="true"></i>
						<span>{{ sortLabel }}</span>
						<i class="ti ti-chevron-down" :class="$style.sortChevron" aria-hidden="true"></i>
					</button>
					<MkButton v-if="$i" type="routerLink" to="/gallery/new" small :class="$style.create" :aria-label="i18n.ts.postToGallery" :title="i18n.ts.postToGallery">
						<i class="ti ti-plus" aria-hidden="true"></i>
						<span :class="$style.createLabel">{{ i18n.ts.postToGallery }}</span>
					</MkButton>
				</div>
			</template>
		</MkPageHeader>
	</template>
	<div class="_pageBody _gaps">
		<MkPagination v-if="paginator" v-slot="{ items }" :paginator="paginator" pageEmpty>
			<div :class="$style.items">
				<MkGalleryPostPreview v-for="item in items" :key="item.id" :post="'post' in item ? item.post : item"/>
			</div>
		</MkPagination>
		<MkResult v-else type="empty" :text="i18n.ts.signinRequired">
			<MkButton primary @click="pleaseLogin()">{{ i18n.ts.login }}</MkButton>
		</MkResult>
	</div>
</PageWithHeader>
</template>

<script lang="ts" setup>
import { ref, computed, markRaw } from 'vue';
import MkButton from '@/components/MkButton.vue';
import MkPageHeader from '@/components/global/MkPageHeader.vue';
import MkPagination from '@/components/MkPagination.vue';
import MkGalleryPostPreview from '@/components/MkGalleryPostPreview.vue';
import { $i } from '@/i.js';
import { definePage } from '@/page.js';
import { i18n } from '@/i18n.js';
import * as os from '@/os.js';
import { PagedPaginator } from '@/utility/paged-paginator.js';
import { pleaseLogin } from '@/utility/please-login.js';
import { useRouter } from '@/router.js';

const router = useRouter();
const sections = [
	{ key: 'explore', title: i18n.ts._gallery.all, to: '/gallery' },
	{ key: 'my', title: i18n.ts._gallery.my, to: '/gallery/my' },
	{ key: 'liked', title: i18n.ts._gallery.liked, to: '/gallery/liked' },
] as const;

const routeName = router.current.route.path === '/gallery' ? router.current.child?.route.name : undefined;
const tab = sections.find(item => item.key === routeName)?.key ?? 'explore';
const requiresSignin = tab !== 'explore' && !$i;

function selectSection(key: string) {
	const section = sections.find(item => item.key === key);
	if (section) router.pushByPath(section.to);
}

const gallerySort = ref<'recent' | 'popular'>('recent');
const sortOptions = [
	{ value: 'recent' as const, label: i18n.ts._article.latest },
	{ value: 'popular' as const, label: i18n.ts.featured },
];
const sortLabel = computed(() => sortOptions.find(option => option.value === gallerySort.value)!.label);
const sortMenuOpen = ref(false);

async function showSortMenu(event: MouseEvent) {
	if (sortMenuOpen.value) return;
	let selectedSort = gallerySort.value;
	sortMenuOpen.value = true;
	try {
		await os.popupMenu(sortOptions.map(option => ({
			text: option.label,
			active: option.value === gallerySort.value,
			action: () => {
				selectedSort = option.value;
			},
		})), event.currentTarget, { anchorAlign: 'end' });
	} finally {
		sortMenuOpen.value = false;
	}
	gallerySort.value = selectedSort;
}

const recentPostsPaginator = markRaw(new PagedPaginator('gallery/posts'));
const popularPostsPaginator = markRaw(new PagedPaginator('gallery/featured'));
const myPostsPaginator = markRaw(new PagedPaginator('i/gallery/posts'));
const likedPostsPaginator = markRaw(new PagedPaginator('i/gallery/likes'));
const paginator = computed(() => requiresSignin ? null
	: tab === 'my' ? myPostsPaginator
	: tab === 'liked' ? likedPostsPaginator
	: gallerySort.value === 'popular' ? popularPostsPaginator : recentPostsPaginator);
const loading = computed(() => paginator.value?.fetching.value ?? false);

definePage(() => ({
	title: i18n.ts.gallery,
	icon: 'ti ti-library-photo',
}));
</script>

<style lang="scss" module>
.root {
	min-width: 0;
	container: gallery-directory / inline-size;
	background: transparent;
}

.controls {
	display: flex;
	align-items: center;
	gap: 6px;
	min-width: 0;
	margin-inline-start: auto;
}

.sort {
	display: inline-flex;
	align-items: center;
	justify-content: center;
	gap: 4px;
	height: 36px;
	padding: 0 6px;
	box-sizing: border-box;
	border: 0;
	background: transparent;
	color: var(--MI_THEME-fgTransparent);
	font-size: 1rem;
	font-weight: 500;
	white-space: nowrap;
	&:hover, &[aria-expanded="true"] { color: var(--MI_THEME-fg); }
	&:focus-visible { outline: 2px solid var(--MI_THEME-focus); outline-offset: 2px; }
}

.sortChevron { font-size: 1rem; }

.toolbar .create {
	display: flex;
	flex-shrink: 0;
	align-items: center;
	height: 36px;
	padding: 0 10px;
	font-size: 1rem;
	background: transparent;
	color: var(--MI_THEME-fgTransparent);
	&:not(:disabled, [aria-disabled='true']):is(:hover, :active) { color: var(--MI_THEME-fg); background: transparent; }
}

.items {
	display: grid;
	grid-template-columns: repeat(4, minmax(0, 1fr));
	gap: var(--MI-cardGap);
}

@container gallery-directory (max-width: 980px) {
	.items { grid-template-columns: repeat(3, minmax(0, 1fr)); }
}

@container gallery-directory (max-width: 680px) {
	.items { grid-template-columns: repeat(2, minmax(0, 1fr)); }
}

@container gallery-directory (max-width: 540px) {
	.sort { width: 36px; padding: 0; }
	.sort > span,
	.sortChevron { display: none; }
	.toolbar .create { display: grid; place-items: center; width: 36px; padding: 0; border-radius: var(--MI-radius); }
	.createLabel { display: none; }
}

@container gallery-directory (max-width: 380px) {
	.items { grid-template-columns: minmax(0, 1fr); }
}
</style>

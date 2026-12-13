<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<div :class="[$style.root, { [$style.mobile]: mobileLayout }]" :style="{ '--MI-articleLayoutHeaderHeight': `${mobileHeaderHeight}px` }">
	<header v-if="mobileLayout" ref="mobileHeaderEl" :class="$style.mobileHeader">
		<div :class="$style.mobileToolbar">
			<MkA v-if="$i" class="_button" :class="$style.account" to="/my/menu" :aria-label="`${i18n.ts.account}: @${$i.username}`">
				<MkAvatar :user="$i" :class="$style.avatar" imageOnly/>
			</MkA>
			<span v-else :class="$style.account" aria-hidden="true"><i class="ti ti-user-circle" :class="$style.guestAvatar"></i></span>
			<MkSearchBar v-model="searchQuery" :class="$style.search" iconOnly :ariaLabel="i18n.ts.search" :placeholder="i18n.ts._search.placeholder" @search="search"/>
			<MkA to="/shop" :class="$style.market"><i class="ti ti-shopping-cart" aria-hidden="true"></i>{{ i18n.ts._marketplace.title }}</MkA>
		</div>
		<nav class="_tabList" :class="$style.categoryNavigation" :aria-label="i18n.ts._article.categories">
			<MkA class="_button _tabUnderline" :class="[$style.category, { [$style.active]: !activeCategory && !activeTag, _tabUnderlineAnimated: prefer.s.animation }]" to="/" :aria-current="!activeCategory && !activeTag ? 'page' : undefined">{{ i18n.ts._article.allCategories }}</MkA>
			<MkA v-for="category in categories" :key="category.id" class="_button _tabUnderline" :class="[$style.category, { [$style.active]: activeCategory === category.id, _tabUnderlineAnimated: prefer.s.animation }]" :to="`/articles/category/${encodeURIComponent(category.id)}`" :aria-current="activeCategory === category.id ? 'page' : undefined">{{ category.name }}</MkA>
		</nav>
	</header>
	<div v-else class="_panel _card _panelPadding" :class="$style.categories">
		<label :for="categoryId" :class="$style.label">{{ i18n.ts._article.categories }}</label>
		<CategoryPicker :id="categoryId" v-model="selectedCategory" :title="i18n.ts._article.categories" :nullLabel="i18n.ts._article.allCategories"/>
	</div>
	<div :class="$style.content">
		<NestedRouterView :initialRoute="initialRoute"/>
	</div>
</div>
</template>

<script lang="ts" setup>
import MkSearchBar from '@/components/MkSearchBar.vue';
import { computed, inject, provide, ref, useId, useTemplateRef, watch } from 'vue';
import type { Ref } from 'vue';
import type { PageMetadata } from '@/page.js';
import CategoryPicker from '@/pages/articles/category-picker.vue';
import { i18n } from '@/i18n.js';
import { definePage, provideMetadataReceiver } from '@/page.js';
import { useRouter } from '@/router.js';
import { $i } from '@/i.js';
import { instance } from '@/instance.js';
import { deviceKind } from '@/utility/device-kind.js';
import { prefer } from '@/preferences.js';
import { DI } from '@/di.js';

const router = useRouter();
const mobileLayout = inject<Readonly<Ref<boolean>>>('mobileLayout', computed(() => deviceKind === 'smartphone' || window.innerWidth <= 500));
const mobileHeaderEl = useTemplateRef('mobileHeaderEl');
const mobileHeaderHeight = ref(0);
const parentStickyTop = inject(DI.currentStickyTop, ref(0));
provide(DI.currentStickyTop, computed(() => parentStickyTop.value + mobileHeaderHeight.value));
watch(mobileHeaderEl, (element, _previous, onCleanup) => {
	mobileHeaderHeight.value = element?.offsetHeight ?? 0;
	if (!element) return;
	const observer = new ResizeObserver(() => {
		if (element.getClientRects().length > 0) mobileHeaderHeight.value = element.offsetHeight;
	});
	observer.observe(element);
	onCleanup(() => observer.disconnect());
}, { flush: 'post' });
const searchQuery = ref('');
const categories = computed(() => instance.articleCategories ?? []);
const categoryId = useId();
const initialRoute = router.current.route.name === 'index' ? router.current : router.resolve('/')!;
const activeCategory = ref(initialRoute.child?.props.get('categoryId') as string | undefined);
const activeTag = ref(initialRoute.child?.props.get('tag') as string | undefined);
const selectedCategory = computed({
	get: () => activeCategory.value ?? null,
	set: (categoryId: string | null) => router.pushByPath(categoryId ? `/articles/category/${encodeURIComponent(categoryId)}` : '/'),
});
const metadata = ref<PageMetadata>({ title: i18n.ts.home, icon: 'ti ti-home' });

router.useListener('change', ({ resolved }) => {
	if (resolved.route.name !== 'index') return;
	activeCategory.value = resolved.child?.props.get('categoryId') as string | undefined;
	activeTag.value = resolved.child?.props.get('tag') as string | undefined;
});

function search() {
	const query = searchQuery.value.trim();
	if (!query) return;
	router.pushByPath(`/search?${new URLSearchParams({ q: query }).toString()}`);
}

definePage(computed(() => metadata.value));
provideMetadataReceiver(getter => { metadata.value = getter(); });
</script>

<style lang="scss" module>
.root {
	display: flex;
	flex-direction: column;
	gap: var(--MI-pageHeaderGap);
	min-height: 0;
}

.mobile {
	margin-top: calc(-1 * var(--MI-mobileLocalHeaderGap, 0px));
	gap: var(--MI-mobileLocalHeaderGap, 0px);

	.content { --MI-mobileLocalHeaderGap: 0px; }
}

.mobileHeader {
	position: sticky;
	top: calc(-1 * var(--MI-mobileLocalHeaderGap, 0px));
	z-index: 2;
	flex-shrink: 0;
	background: var(--MI_THEME-panel);
}

.mobileToolbar {
	display: flex;
	align-items: center;
	gap: 8px;
	height: var(--MI-mobileHeaderHeight);
	box-sizing: border-box;
	padding: 0 max(var(--MI-margin), env(safe-area-inset-right, 0px)) 0 max(var(--MI-margin), env(safe-area-inset-left, 0px));
}

.account {
	display: grid;
	place-items: center;
	flex-shrink: 0;
	width: 44px;
	height: 44px;
	border-radius: 50%;

	&:focus-visible {
		outline: 2px solid var(--MI_THEME-focus);
		outline-offset: -2px;
	}
}

.avatar {
	width: 32px;
	height: 32px;
}

.guestAvatar {
	font-size: 32px;
	color: var(--MI_THEME-fgTransparentWeak);
}

.search {
	--MI-searchHeight: var(--MI-mobileSearchHeight);
	flex: 1;
}

.market {
	display: inline-flex;
	flex-shrink: 0;
	align-items: center;
	min-height: var(--MI-mobileTouchTarget);
	gap: 4px;
}

.categoryNavigation {
	display: flex;
	padding-inline: max(var(--MI-margin), env(safe-area-inset-left, 0px)) max(var(--MI-margin), env(safe-area-inset-right, 0px));
	overflow-x: auto;
	scrollbar-width: none;
	border-bottom: var(--MI-divider);

	&::-webkit-scrollbar {
		display: none;
	}
}

.category {
	position: relative;
	display: flex;
	align-items: center;
	justify-content: center;
	flex-shrink: 0;
	min-height: var(--MI-mobileTabHeight);
	color: var(--MI_THEME-fg);
	white-space: nowrap;

	&:hover {
		text-decoration: none;
	}

	&:focus-visible {
		outline: 2px solid var(--MI_THEME-focus);
		outline-offset: -2px;
	}

	&.active {
		--MI-tabUnderlineOpacity: 1;
		font-weight: bold;
	}
}

.categories {
	display: var(--MI-articleCategorySelectorDisplay, block);
	flex-shrink: 0;
}

.label {
	display: block;
	margin-bottom: var(--MI-marginHalf);
	font-size: .9em;
}

.content {
	min-width: 0;
	min-height: 0;
}

</style>

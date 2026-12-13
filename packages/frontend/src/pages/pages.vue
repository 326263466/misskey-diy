<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<PageWithHeader hideHeader :loading="paginator?.fetching.value ?? false" :class="$style.root">
	<template v-if="!requiresSignin && $i" #header>
		<MkPageHeader hideTitle tabsInline translucentOnScroll :class="$style.toolbar" :tabs="sections" :tab="tab" @update:tab="selectSection">
			<template #actions>
				<MkButton type="routerLink" to="/pages/new" small :class="$style.create" :aria-label="i18n.ts._pages.newPage" :title="i18n.ts._pages.newPage">
					<i class="ti ti-plus" aria-hidden="true"></i>
					<span :class="$style.createLabel">{{ i18n.ts._pages.newPage }}</span>
				</MkButton>
			</template>
		</MkPageHeader>
	</template>
	<div class="_pageBody _gaps">
		<MkPagination v-if="paginator" v-slot="{ items }" :paginator="paginator" pageEmpty>
			<div :class="$style.items">
				<MkPagePreview v-for="page in items.map(item => 'page' in item ? item.page : item)" :key="page.id" :page="page" :class="$style.card"/>
			</div>
		</MkPagination>
		<MkResult v-else type="empty" :text="i18n.ts.signinRequired">
			<MkButton primary @click="pleaseLogin()">{{ i18n.ts.login }}</MkButton>
		</MkResult>
	</div>
</PageWithHeader>
</template>

<script lang="ts" setup>
import { markRaw } from 'vue';
import MkButton from '@/components/MkButton.vue';
import MkPageHeader from '@/components/global/MkPageHeader.vue';
import MkPagePreview from '@/components/MkPagePreview.vue';
import MkPagination from '@/components/MkPagination.vue';
import { $i } from '@/i.js';
import { i18n } from '@/i18n.js';
import { definePage } from '@/page.js';
import { PagedPaginator } from '@/utility/paged-paginator.js';
import { pleaseLogin } from '@/utility/please-login.js';
import { useRouter } from '@/router.js';

const router = useRouter();
const sections = [
	{ key: 'featured', title: i18n.ts._pages.featured, to: '/pages' },
	{ key: 'my', title: i18n.ts._pages.my, to: '/pages/my' },
	{ key: 'liked', title: i18n.ts._pages.liked, to: '/pages/liked' },
] as const;

const routeName = router.current.route.path === '/pages' ? router.current.child?.route.name : undefined;
const tab = sections.find(item => item.key === routeName)?.key ?? 'featured';
const requiresSignin = tab !== 'featured' && !$i;

function selectSection(key: string) {
	const section = sections.find(item => item.key === key);
	if (section) router.pushByPath(section.to);
}

const paginator = requiresSignin ? null
	: tab === 'my' ? markRaw(new PagedPaginator('i/pages'))
	: tab === 'liked' ? markRaw(new PagedPaginator('i/page-likes'))
	: markRaw(new PagedPaginator('pages/featured'));

definePage(() => ({
	title: i18n.ts.pages,
	icon: 'ti ti-file-description',
}));
</script>

<style lang="scss" module>
.root {
	min-width: 0;
	container: pages-directory / inline-size;
	background: transparent;
}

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
	grid-template-columns: repeat(3, minmax(0, 1fr));
	align-items: stretch;
	gap: var(--MI-cardGap);
	min-width: 0;
}

.card {
	min-width: 0;
}

@container pages-directory (max-width: 820px) {
	.items {
		grid-template-columns: repeat(2, minmax(0, 1fr));
	}
}

@container pages-directory (max-width: 540px) {
	.toolbar .create {
		display: grid;
		place-items: center;
		width: 36px;
		padding: 0;
		border-radius: var(--MI-radius);
	}

	.createLabel {
		display: none;
	}

	.items {
		grid-template-columns: minmax(0, 1fr);
	}
}
</style>

<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<div ref="results">
	<MkPagination v-if="submittedQuery" :paginator="paginator" pageEmpty>
		<template #empty><div :class="$style.state" role="status"><i class="ti ti-search" aria-hidden="true"></i><span class="_emptyStateText">{{ i18n.ts.nothing }}</span></div></template>
		<template #loading><div :class="$style.state"><MkLoading inline showLabel/></div></template>
		<template #default="{ items }">
			<div :class="$style.grid">
				<MkArticlePreview v-for="article in items" :key="article.id" :article="article" :searchQuery="submittedQuery" variant="grid"/>
			</div>
		</template>
	</MkPagination>
</div>
</template>

<script lang="ts" setup>
import { computed, markRaw, useTemplateRef } from 'vue';
import { i18n } from '@/i18n.js';
import { useSearchHighlight } from '@/composables/use-search-highlight.js';
import MkArticlePreview from '@/components/MkArticlePreview.vue';
import MkPagination from '@/components/MkPagination.vue';
import { Paginator } from '@/utility/paginator.js';
import { searchErrorMessage } from '@/utility/search-error.js';

const props = withDefaults(defineProps<{
	query?: string;
}>(), {
	query: '',
});

const submittedQuery = computed(() => props.query.trim());
useSearchHighlight(useTemplateRef('results'), submittedQuery);
const paginator = computed(() => markRaw(new Paginator('articles/list', {
	limit: 12,
	getErrorMessage: searchErrorMessage,
	params: { query: submittedQuery.value, sort: 'latest' },
})));
</script>

<style lang="scss" module>
@use '../styles/search.scss' as search;

.state {
	@include search.previewState;
}

.grid {
	display: grid;
	grid-template-columns: repeat(auto-fill, minmax(min(280px, 100%), 1fr));
	gap: var(--MI-cardGap);
}
</style>

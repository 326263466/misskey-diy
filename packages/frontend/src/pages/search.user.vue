<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<div ref="results">
	<MkUserList v-if="submittedQuery" :paginator="paginator" pageEmpty/>
</div>
</template>

<script lang="ts" setup>
import { computed, markRaw, useTemplateRef } from 'vue';
import { useSearchHighlight } from '@/composables/use-search-highlight.js';
import MkUserList from '@/components/MkUserList.vue';
import { instance } from '@/instance.js';
import { PagedPaginator } from '@/utility/paged-paginator.js';
import { searchErrorMessage } from '@/utility/search-error.js';

const props = withDefaults(defineProps<{
	query?: string;
}>(), { query: '' });

const submittedQuery = computed(() => props.query.trim());
useSearchHighlight(useTemplateRef('results'), submittedQuery);
const paginator = computed(() => markRaw(new PagedPaginator('users/search', {
	pageSize: 10,
	getErrorMessage: searchErrorMessage,
	params: {
		query: submittedQuery.value,
		origin: instance.federation === 'none' ? 'local' : 'combined',
	},
})));
</script>

<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<div ref="results">
	<MkNotesTimeline v-if="submittedQuery" :key="submittedQuery" :paginator="paginator" :withControl="false" pageEmpty noGap/>
</div>
</template>

<script lang="ts" setup>
import { computed, markRaw, useTemplateRef } from 'vue';
import { useSearchHighlight } from '@/composables/use-search-highlight.js';
import { instance } from '@/instance.js';
import MkNotesTimeline from '@/components/MkNotesTimeline.vue';
import { Paginator } from '@/utility/paginator.js';
import { searchErrorMessage } from '@/utility/search-error.js';

const props = withDefaults(defineProps<{
	query?: string;
}>(), { query: '' });

const submittedQuery = computed(() => props.query.trim());
useSearchHighlight(useTemplateRef('results'), submittedQuery);
const paginator = computed(() => markRaw(new Paginator('notes/search', {
	limit: 10,
	getErrorMessage: searchErrorMessage,
	offsetMode: true,
	canFetchDetection: 'limit',
	params: {
		query: submittedQuery.value,
		...(instance.federation === 'none' || instance.noteSearchableScope === 'local' ? { host: '.' } : {}),
		sort: 'time',
		order: 'desc',
	},
})));
</script>

<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<div :class="$style.root">
	<MkInput
		v-model="searchQuery"
		:placeholder="i18n.ts._chat.searchMessages"
		:aria-label="i18n.ts._chat.searchMessages"
		:maxLength="256"
		type="search"
		@enter="submitSearch"
		@compositionstart="composing = true"
		@compositionend="composing = false"
	>
		<template #prefix><i class="ti ti-search"></i></template>
	</MkInput>

	<section v-if="fetching || searched || failed" :aria-label="i18n.ts.searchResult" :aria-busy="fetching">
		<MkLoading v-if="fetching"/>
		<MkError v-else-if="failed" @retry="search"/>
		<div v-else-if="searchResults.length > 0" :class="$style.results">
			<button v-for="message in searchResults" :key="message.id" type="button" class="_button" :class="$style.result" @click="emit('select', message.id)">
				<MkAvatar :user="message.fromUser" :link="false" :preview="false" :class="$style.avatar"/>
				<span :class="$style.content">
					<span :class="$style.header">
						<MkUserName :user="message.fromUser" :class="$style.name"/>
						<MkTime :time="message.createdAt" mode="absolute" precision="minute" omitDateIfToday :class="$style.time"/>
					</span>
					<Mfm :text="message.text || message.file?.name || (message.redPacket ? i18n.ts._redPacket.title : i18n.ts._chat.messageUnavailable)" :plain="true" :nowrap="true" :noEmojiTooltip="true" :author="message.fromUser" :class="$style.summary"/>
				</span>
			</button>
		</div>
		<MkResult v-else type="notFound" :class="$style.empty"/>
		<div v-if="canFetchMore && !fetching && !fetchingMore && !failedMore" v-appear.scroll="fetchMore" :class="$style.sentinel" aria-hidden="true"></div>
		<MkLoading v-if="fetchingMore"/>
		<MkButton v-else-if="canFetchMore && !fetching" full @click="fetchMore">{{ failedMore ? i18n.ts.retry : i18n.ts.loadMore }}</MkButton>
	</section>
</div>
</template>

<script lang="ts" setup>
import { onBeforeUnmount, ref, watch } from 'vue';
import type * as Misskey from 'misskey-js';
import { i18n } from '@/i18n.js';
import { misskeyApi } from '@/utility/misskey-api.js';
import MkInput from '@/components/MkInput.vue';
import MkButton from '@/components/MkButton.vue';
import { REMOTE_SEARCH_DELAY } from '@/composables/use-search-query.js';

const props = defineProps<{
	userId?: string;
	roomId?: string;
}>();

const emit = defineEmits<{
	(event: 'select', messageId: string): void;
}>();

const searchQuery = ref('');
const PAGE_SIZE = 20;
const composing = ref(false);
const searched = ref(false);
const searchResults = ref<Misskey.entities.ChatMessage[]>([]);
const fetching = ref(false);
const failed = ref(false);
const canFetchMore = ref(false);
const fetchingMore = ref(false);
const failedMore = ref(false);
let cursor: string | undefined;
let searchTimer: number | undefined;
let searchController: AbortController | null = null;
let requestRevision = 0;
let disposed = false;

function resetSearch() {
	window.clearTimeout(searchTimer);
	searchTimer = undefined;
	requestRevision++;
	searchController?.abort();
	searchController = null;
	searchResults.value = [];
	searched.value = false;
	fetching.value = false;
	failed.value = false;
	canFetchMore.value = false;
	fetchingMore.value = false;
	failedMore.value = false;
	cursor = undefined;
}

function submitSearch() {
	if (composing.value) return;
	if (searchTimer != null || failed.value) void search();
}

async function search() {
	resetSearch();
	const query = searchQuery.value.trim();
	if (!query || disposed || composing.value) return;
	const controller = new AbortController();
	searchController = controller;
	const revision = requestRevision;
	fetching.value = true;
	try {
		const result = await misskeyApi('chat/messages/search', {
			query,
			roomId: props.roomId,
			userId: props.userId,
			limit: PAGE_SIZE + 1,
		}, undefined, controller.signal);
		if (disposed || controller.signal.aborted || revision !== requestRevision) return;
		searchResults.value = result.slice(0, PAGE_SIZE);
		canFetchMore.value = result.length > PAGE_SIZE;
		cursor = searchResults.value.at(-1)?.id;
		searched.value = true;
	} catch {
		if (!disposed && !controller.signal.aborted && revision === requestRevision) failed.value = true;
	} finally {
		if (!disposed && revision === requestRevision) {
			fetching.value = false;
			if (searchController === controller) searchController = null;
		}
	}
}

async function fetchMore() {
	if (disposed || composing.value || fetching.value || fetchingMore.value || !canFetchMore.value || !cursor) return;
	const controller = new AbortController();
	searchController = controller;
	const revision = requestRevision;
	const untilId = cursor;
	fetchingMore.value = true;
	failedMore.value = false;
	try {
		const result = await misskeyApi('chat/messages/search', {
			query: searchQuery.value.trim(),
			roomId: props.roomId,
			userId: props.userId,
			limit: PAGE_SIZE + 1,
			untilId,
		}, undefined, controller.signal);
		if (disposed || controller.signal.aborted || revision !== requestRevision) return;
		const page = result.slice(0, PAGE_SIZE);
		const existing = new Set(searchResults.value.map(message => message.id));
		searchResults.value.push(...page.filter(message => !existing.has(message.id)));
		cursor = page.at(-1)?.id;
		canFetchMore.value = result.length > PAGE_SIZE && cursor !== untilId;
	} catch {
		if (!disposed && !controller.signal.aborted && revision === requestRevision) failedMore.value = true;
	} finally {
		if (!disposed && revision === requestRevision) fetchingMore.value = false;
		if (searchController === controller) searchController = null;
	}
}

function scheduleSearch() {
	resetSearch();
	if (!searchQuery.value.trim() || disposed || composing.value) return;
	fetching.value = true;
	searchTimer = window.setTimeout(() => { void search(); }, REMOTE_SEARCH_DELAY);
}

watch([() => searchQuery.value.trim(), () => props.roomId, () => props.userId, composing], scheduleSearch, { flush: 'sync' });
onBeforeUnmount(() => {
	disposed = true;
	resetSearch();
});
</script>

<style lang="scss" module>
.root {
	display: flex;
	flex-direction: column;
	gap: 12px;
	padding: 16px;
}

.results {
	display: flex;
	flex-direction: column;
	gap: 4px;
}

.empty { padding: 0; }
.sentinel { height: 1px; }

.result {
	display: grid;
	grid-template-columns: 32px minmax(0, 1fr);
	align-items: center;
	gap: 10px;
	width: 100%;
	padding: 8px 0;
	border-radius: 8px;
	text-align: left;

	&:first-child { padding-top: 0; }
	&:last-child { padding-bottom: 0; }

	&:hover {
		background: var(--MI_THEME-buttonHoverBg);
	}

	&:focus-visible {
		outline: 2px solid var(--MI_THEME-accent);
		outline-offset: 2px;
	}
}

.avatar {
	width: 32px;
	height: 32px;
}

.content {
	min-width: 0;
}

.header {
	display: flex;
	flex-wrap: wrap;
	align-items: center;
	gap: 8px;
}

.name {
	flex: 1;
	min-width: 0;
	font-size: 13px;
	font-weight: 600;
}

.time {
	flex-shrink: 0;
	max-width: 100%;
	overflow-wrap: anywhere;
	font-size: 12px;
	color: var(--MI_THEME-fgTransparentWeak);
}

.summary {
	display: block;
	min-width: 0;
	max-width: 100%;
	margin-top: 2px;
	overflow: hidden;
	text-overflow: ellipsis;
	white-space: nowrap;
	font-size: 13px;
	line-height: 20px;
	color: var(--MI_THEME-fgTransparentWeak);
}
</style>

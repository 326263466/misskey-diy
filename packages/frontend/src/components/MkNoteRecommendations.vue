<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<section v-if="notes.length > 0" class="_panel" :class="$style.root" :aria-labelledby="titleId">
	<h2 :id="titleId" :class="$style.title">{{ i18n.ts._noteDetail.related }}</h2>
	<ol :class="$style.list">
		<li v-for="note in notes" :key="note.id" :ref="el => setNoteElement(note.id, el)">
			<MkA :to="`/notes/${note.id}`" :class="$style.item">
				<span :class="$style.text"><Mfm :text="getNoteSummary(note)" :plain="true" :author="note.user" :emojiUrls="note.emojis"/></span>
				<span :class="$style.meta">{{ i18n.tsx._noteDetail.stats({ likes: note.likeCount ?? 0, comments: note.repliesCount }) }}</span>
			</MkA>
		</li>
	</ol>
</section>
</template>

<script lang="ts" setup>
import { computed, inject, onActivated, onDeactivated, ref, shallowReactive, useId, watch } from 'vue';
import * as Misskey from 'misskey-js';
import { $i } from '@/i.js';
import { instance } from '@/instance.js';
import { i18n } from '@/i18n.js';
import { DI } from '@/di.js';
import { checkNoteWordMute } from '@/composables/use-note.js';
import { useNoteViews } from '@/composables/use-note-views.js';
import { misskeyApi } from '@/utility/misskey-api.js';
import { getNoteSummary } from '@/utility/get-note-summary.js';

const LIMIT = 5;

const props = withDefaults(defineProps<{
	excludeId?: string | null;
}>(), {
	excludeId: null,
});

const titleId = useId();
const candidates = ref<Misskey.entities.Note[]>([]);
const notes = computed(() => candidates.value.filter(note => !$i || (
	!checkNoteWordMute(note, $i, $i.mutedWords) && !checkNoteWordMute(note, $i, $i.hardMutedWords)
)).slice(0, LIMIT));
const noteElements = shallowReactive(new Map<string, HTMLElement>());
const pageActive = inject(DI.pageActive, ref(true));
const activated = ref(true);
const exposureEnabled = computed(() => pageActive.value && activated.value);
onActivated(() => { activated.value = true; });
onDeactivated(() => { activated.value = false; });

for (let index = 0; index < LIMIT; index++) {
	const note = computed(() => notes.value[index]);
	useNoteViews(
		computed(() => note.value ? noteElements.get(note.value.id) : null),
		computed(() => note.value ? (Misskey.note.isPureRenote(note.value) ? note.value.renoteId ?? note.value.id : note.value.id) : ''),
		exposureEnabled,
	);
}

function setNoteElement(id: string, element: unknown): void {
	if (element instanceof HTMLElement) noteElements.set(id, element);
	else noteElements.delete(id);
}

const scope = computed<'global' | 'local' | null>(() => {
	const policies = $i == null ? instance.policies : $i.policies;
	if (policies?.gtlAvailable) return 'global';
	if (policies?.ltlAvailable) return 'local';
	return null;
});

watch(() => [props.excludeId, scope.value, $i?.id] as const, async ([excludeId, currentScope], _previous, onCleanup) => {
	const controller = new AbortController();
	onCleanup(() => controller.abort());
	candidates.value = [];
	if (currentScope == null || excludeId == null) return;
	try {
		const result = await misskeyApi('notes/recommended', {
			scope: currentScope,
			sourceNoteId: excludeId,
			recommendationId: crypto.randomUUID(),
			limit: LIMIT + 1,
		}, undefined, controller.signal);
		if (controller.signal.aborted) return;
		candidates.value = result.filter(note => {
			const contentId = Misskey.note.isPureRenote(note) ? note.renoteId : note.id;
			return note.id !== excludeId && contentId !== excludeId && getNoteSummary(note).trim() !== '';
		});
	} catch {
		// 推荐只是补充内容，加载失败时不显示卡片。
	}
}, { immediate: true });
</script>

<style lang="scss" module>
@use '@/styles/card-header.scss';

.root {
	min-width: 0;
	overflow: hidden;
}

.title {
	@include card-header.title;
	margin: 0;
	padding-inline: var(--MI-cardPadding);
}

.list {
	margin: 0;
	padding: 0 var(--MI-marginHalf) var(--MI-marginHalf);
	list-style: none;
}

.item {
	display: flex;
	flex-direction: column;
	gap: 6px;
	padding: 10px calc(var(--MI-cardPadding) - var(--MI-marginHalf));
	border-radius: var(--MI-radius);
	color: var(--MI_THEME-fg);
	text-decoration: none;
	transition: background-color .15s ease;

	&:hover {
		text-decoration: none;
		background: var(--MI_THEME-panelHighlight);

		> .text { text-decoration: underline; text-underline-offset: 2px; }
	}

	&:focus-visible { outline: 2px solid var(--MI_THEME-focus); outline-offset: -2px; }
}

// 帖子没有标题，正文最多显示两行。
.text {
	display: -webkit-box;
	-webkit-box-orient: vertical;
	-webkit-line-clamp: 2;
	line-clamp: 2;
	overflow: hidden;
	overflow-wrap: anywhere;
	line-height: 1.5;
	transition: color .15s ease;
}

.meta {
	color: var(--MI_THEME-fgTransparentWeak);
	font-size: .9em;
}

@media (prefers-reduced-motion: reduce) {
	.item, .text { transition: none; }
}
</style>

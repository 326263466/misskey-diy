<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<div :class="[$style.root, { [$style.collapsed]: collapsed }]">
	<div>
		<span v-if="note.isHidden" :class="$style.hiddenContent">
			<span :class="$style.hiddenContentTitle"><i class="ti ti-lock" aria-hidden="true"></i>{{ i18n.ts.invisibleNote }}</span>
			<span :class="$style.hiddenContentDivider" aria-hidden="true"></span>
		</span>
		<span v-if="note.isDeleted" style="color: var(--MI_THEME-fgTransparentWeak);">({{ getDeletedText(note.deletedBy) }})</span>
		<span v-else-if="note.deletedAt" style="color: var(--MI_THEME-fgTransparentWeak);">({{ i18n.ts.deletedNote }})</span>
		<Mfm v-if="note.text" :text="note.text" :parsedNodes="displayNodes" :author="note.user" :nyaize="'respect'" :emojiUrls="note.emojis"/>
		<span v-if="note.renoteId && note.renoteId !== note.replyId" :class="$style.rp">RN: ...</span>
	</div>
	<details v-if="note.files && note.files.length > 0" :class="$style.attachments">
		<summary>({{ i18n.tsx.withNFiles({ n: note.files.length }) }})</summary>
		<MkMediaList :mediaList="note.files" :user="note.user" :variant="compactMedia ? 'comment' : 'default'"/>
	</details>
	<details v-if="note.poll">
		<summary>{{ i18n.ts.poll }}</summary>
		<MkPoll
			:noteId="note.id"
			:multiple="note.poll.multiple"
			:expiresAt="note.poll.expiresAt"
			:choices="note.poll.choices"
			:author="note.user"
			:emojiUrls="note.emojis"
		/>
	</details>
	<span v-if="note.hasPoll && note.poll == null">({{ i18n.ts.poll }})</span>
	<button v-if="isLong && collapsed" :class="$style.fade" class="_button" @click="collapsed = false">
		<span class="_textAction" :class="$style.fadeLabel">{{ i18n.ts.showMore }}<i class="ti ti-arrow-right" aria-hidden="true"></i></span>
	</button>
	<button v-else-if="isLong && !collapsed" :class="$style.showLess" class="_button" @click="collapsed = true">
		<span class="_textAction" :class="$style.showLessLabel">{{ i18n.ts.showLess }}<i class="ti ti-arrow-right" aria-hidden="true"></i></span>
	</button>
</div>
</template>

<script lang="ts" setup>
import { computed, ref, watch } from 'vue';
import * as Misskey from 'misskey-js';
import { shouldCollapsed } from '@@/js/collapsed.js';
import MkMediaList from '@/components/MkMediaList.vue';
import MkPoll from '@/components/MkPoll.vue';
import { i18n } from '@/i18n.js';
import { getNoteDisplayNodes, getNoteThreadAuthor } from '@/utility/note-display.js';
import { getNoteTopics } from '@/utility/note-topics.js';
import { getDeletedText } from '@/utility/deleted-note.js';

const props = defineProps<{
	note: Misskey.entities.Note;
	relocateTags?: boolean;
	compactMedia?: boolean;

	// Undefined infers the thread author; null preserves all mentions.
	omitMentionOf?: Misskey.entities.UserLite | null;
}>();

const displayNodes = computed(() => {
	const nodes = getNoteDisplayNodes(props.note, props.omitMentionOf === undefined ? getNoteThreadAuthor(props.note) : props.omitMentionOf);
	return props.relocateTags ? getNoteTopics(props.note, nodes).nodes : nodes;
});

const isLong = computed(() => shouldCollapsed(props.note, []));

const collapsed = ref(isLong.value);
watch(isLong, long => {
	if (!long) collapsed.value = false;
});
</script>

<style lang="scss" module>
.root {
	overflow-wrap: break-word;

	&.collapsed {
		position: relative;
		max-height: 9em;
		overflow: clip;

		> .fade {
			display: block;
			position: absolute;
			bottom: 0;
			left: 0;
			width: 100%;
			height: 64px;
			background: linear-gradient(0deg, var(--MI_THEME-panel), color(from var(--MI_THEME-panel) srgb r g b / 0));

			> .fadeLabel {
				display: inline-block;
				background: var(--MI_THEME-panel);
				padding: 6px 10px;
				font-size: 0.8em;
				border-radius: 999px;
				box-shadow: 0 2px 6px rgb(0 0 0 / 20%);
			}

			&:hover {
				> .fadeLabel {
					background: var(--MI_THEME-panelHighlight);
				}
			}
		}
	}
}

.attachments { margin-top: 4px; }

.hiddenContent {
	display: flex;
	flex-direction: column;
	align-items: stretch;
	gap: 12px;
	margin: 4px 0;
	padding: 16px 20px;
	border-radius: var(--MI-radius);
	background: color-mix(in srgb, var(--MI_THEME-fg) 8%, var(--MI_THEME-panel));
	color: var(--MI_THEME-fg);
	font-size: 0.92em;
	font-weight: 500;
	line-height: 1.5;
	box-sizing: border-box;
}

.hiddenContentTitle {
	display: flex;
	align-items: center;
	gap: 6px;
}

.hiddenContentTitle > i {
	flex: 0 0 auto;
	color: var(--MI_THEME-accent);
}

.hiddenContentDivider {
	display: block;
	width: 100%;
	border-top: var(--MI-divider);
}

.rp {
	margin-left: 4px;
	font-style: oblique;
	color: var(--MI_THEME-renote);
}

.showLess {
	width: 100%;
	margin-top: 14px;
	position: sticky;
	bottom: calc(var(--MI-stickyBottom, 0px) + 14px);
}

.showLessLabel {
	display: inline-block;
	background: var(--MI_THEME-popup);
	padding: 6px 10px;
	font-size: 0.8em;
	border-radius: 999px;
	box-shadow: 0 2px 6px rgb(0 0 0 / 20%);
}
</style>

<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<MkReactionList :canAdd="canAdd && $i != null && displayedReactions.length > 0" @add="emit('add', $event)">
	<XReaction
		v-for="[reaction, count] in displayedReactions"
		:key="reaction"
		:reaction="reaction"
		:reactionEmojis="props.reactionEmojis"
		:count="count"
		:noteId="props.noteId"
		:myReactions="myReactions"
		@reactionToggled="onMockToggleReaction"
	/>
</MkReactionList>
</template>

<script lang="ts" setup>
import type * as Misskey from 'misskey-js';
import { computed, inject } from 'vue';
import MkReactionList from '@/components/MkReactionList.vue';
import { isSupportedEmoji } from '@@/js/emojilist.js';
import { getEmojiNameFromReaction, isLocalCustomEmojiReaction } from '@@/js/emoji-name.js';
import XReaction from '@/components/MkReactionsViewer.reaction.vue';
import { $i } from '@/i.js';
import { prefer } from '@/preferences.js';
import { customEmojisMap } from '@/custom-emojis.js';
import { DI } from '@/di.js';
import { getMyReactions, isEmojiReaction, normalizeReaction } from '@/utility/normalize-reaction.js';

const props = defineProps<{
	noteId: Misskey.entities.Note['id'];
	reactions: Misskey.entities.Note['reactions'];
	reactionEmojis: Misskey.entities.Note['reactionEmojis'];
	myReactions?: string[];
	canAdd?: boolean;
}>();

const mock = inject(DI.mock, false);

const emit = defineEmits<{
	(ev: 'mockUpdateMyReaction', emoji: string, delta: number): void;
	(ev: 'add', event: MouseEvent): void;
}>();

const myReactions = computed(() => getMyReactions(props));

// 服务器按首次回应时间给出顺序，新增种类追加在末尾；计数变化不改变位置。
const reactions = computed<[string, number][]>((previous = []) => {
	const counts = new Map<string, number>(previous.map(([reaction]) => [reaction, 0]));
	for (const [reaction, count] of Object.entries(props.reactions)) {
		if (!isEmojiReaction(reaction) || count <= 0) continue;
		const normalized = normalizeReaction(reaction);
		counts.set(normalized, (counts.get(normalized) ?? 0) + count);
	}
	for (const reaction of myReactions.value) {
		if (!counts.get(reaction)) counts.set(reaction, 1);
	}
	return [...counts].filter(([, count]) => count > 0);
});

const displayedReactions = computed(() => {
	if (!$i || !prefer.r.showAvailableReactionsFirstInNote.value) return reactions.value;
	const { available = [], unavailable = [] } = Object.groupBy(reactions.value, ([reaction]) => {
		const canReact = isLocalCustomEmojiReaction(reaction)
			? customEmojisMap.has(getEmojiNameFromReaction(reaction))
			: isSupportedEmoji(reaction);
		return canReact ? 'available' : 'unavailable';
	});
	return [...available, ...unavailable];
});

function onMockToggleReaction(emoji: string, count: number) {
	if (!mock) return;
	const entry = reactions.value.find(([reaction]) => reaction === emoji);
	if (entry) emit('mockUpdateMyReaction', emoji, count - entry[1]);
}
</script>


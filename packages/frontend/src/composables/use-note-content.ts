/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { reactive, watch } from 'vue';
import type * as Misskey from 'misskey-js';
import type { NoteEditContent } from '@/events.js';
import { useGlobalEvent } from '@/events.js';

export function useNoteContent(source: Misskey.entities.Note): Misskey.entities.Note {
	const note = reactive({ ...source });
	let deleted = source.isDeleted === true;
	watch(() => [source.text, source.emojis, source.tags, source.files, source.fileIds, source.reactionAcceptance] as const, ([text, emojis, tags, files, fileIds, reactionAcceptance]) => {
		if (!deleted) Object.assign(note, { text, emojis, tags, files, fileIds, reactionAcceptance });
	});
	watch(() => [source.channelId, source.channel, source.visibility, source.localOnly] as const, ([channelId, channel, visibility, localOnly]) => {
		if (!deleted) Object.assign(note, Object.fromEntries(Object.entries({ channelId, channel, visibility, localOnly }).filter(([, value]) => value !== undefined)));
	});
	watch(() => [source.commentPolicy, source.commentMinFollowDays, source.canComment] as const, ([commentPolicy, commentMinFollowDays, canComment]) => {
		if (!deleted) Object.assign(note, { commentPolicy, commentMinFollowDays, canComment });
	});
	useGlobalEvent('noteEdited', (id, content) => {
		if (id === note.id && !deleted) {
			if (content.commentPolicy && (content.commentPolicy !== note.commentPolicy || content.commentMinFollowDays !== note.commentMinFollowDays)) note.canComment = undefined;
			const fields = Object.fromEntries(Object.entries(content).filter(([, value]) => value !== undefined)) as NoteEditContent;
			Object.assign(note, fields);
		}
	});
	useGlobalEvent('noteDeleted', (id, _replyId, _renoteId, deletedBy) => {
		if (id === note.id) {
			deleted = true;
			note.deletedBy = deletedBy ?? note.deletedBy;
		}
	});
	return note;
}

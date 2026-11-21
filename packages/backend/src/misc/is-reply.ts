/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

// Publication metadata stays in the existing column; thread muting uses its canonical ID.
export const HIDDEN_REPLY_THREAD_PREFIX = 'reply-hidden:';
export const DELETED_REPLY_THREAD_PREFIX = `${HIDDEN_REPLY_THREAD_PREFIX}deleted:`;

export function isDeletedReply(note: { threadId?: string | null; isDeleted?: boolean }): boolean {
	return note.isDeleted === true || note.threadId?.startsWith(DELETED_REPLY_THREAD_PREFIX) === true;
}

export function getNoteThreadId(note: { id: string; threadId?: string | null }): string {
	const threadId = note.threadId ?? note.id;
	if (threadId.startsWith(DELETED_REPLY_THREAD_PREFIX)) return threadId.slice(DELETED_REPLY_THREAD_PREFIX.length);
	return threadId.startsWith(HIDDEN_REPLY_THREAD_PREFIX) ? threadId.slice(HIDDEN_REPLY_THREAD_PREFIX.length) : threadId;
}

/** A reply that stays attached to its parent instead of appearing as a standalone post. */
export function isOrdinaryReply(note: {
	replyId?: string | null;
	renoteId?: string | null;
	threadId?: string | null;
	isPublishedReply?: boolean;
}): boolean {
	if (note.replyId == null || note.renoteId != null) return false;
	// Packed notes carry the derived flag; repository entities use threadId.
	if (note.isPublishedReply !== undefined) return !note.isPublishedReply;
	if (note.threadId !== undefined) return note.threadId == null || note.threadId.startsWith(HIDDEN_REPLY_THREAD_PREFIX);
	return true;
}

/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import type { entities } from 'misskey-js';
import type { PostFormProps } from '@/types/post-form.js';
import type { PollEditorModelValue } from '@/components/MkPollEditor.vue';
import { readLegacyPostText } from '@/utility/legacy-post-content.js';

export type PostComposerDraft = {
	text: string;
	hashtags: string;
	withHashtags: boolean;
	files: entities.DriveFile[];
	poll: PollEditorModelValue | null;
	visibility: entities.Note['visibility'];
	localOnly: boolean;
	visibleUsers: entities.UserLite[];
	reactionAcceptance: entities.Note['reactionAcceptance'];
	channel: PostFormProps['channel'];
	audienceBeforeChannel?: { visibility: entities.Note['visibility']; localOnly: boolean; visibleUsers: entities.UserLite[] };
	draftHasReply: boolean;
	reply?: entities.Note | null;
	renote?: entities.Note | null;
	quoteId: string | null;
	publishReply: boolean;
	scheduledAt: number | null;
	redPacket: entities.RedPacketsCreateResponse | null;
	pendingRedPacketPost: entities.NotesCreateRequest | null;
	postAccount: entities.UserDetailed | null;
	serverDraftId: string | null;
	serverDraftContent: { text: string | null; replyId: string | null } | null;
};

export type PostComposerSession = { props: PostFormProps; draft?: PostComposerDraft; minimized: boolean };
const storageKey = (accountId: string) => `misskey:postComposer:${accountId}`;

export function readPostComposerSession(accountId: string): PostComposerSession | null {
	try {
		const saved = JSON.parse(window.sessionStorage.getItem(storageKey(accountId)) ?? 'null');
		if (![1, 2].includes(saved?.version) || !saved.props || typeof saved.props !== 'object' || typeof saved.minimized !== 'boolean') return null;
		if (saved.version === 1) {
			// Upgrade retained browser content once; the removed fields are never saved again.
			const upgrade = (value: Record<string, unknown> | null | undefined) => {
				if (!value || typeof value !== 'object') return;
				value.text = readLegacyPostText(value);
				delete value.cw;
				delete value.useCw;
			};
			if (typeof saved.props.initialCw === 'string' && saved.props.initialCw) {
				saved.props.initialText = readLegacyPostText({ text: saved.props.initialText, ...{ cw: saved.props.initialCw } });
			}
			delete saved.props.initialCw;
			for (const key of ['editingNote', 'initialNote', 'reply', 'renote']) upgrade(saved.props[key]);
			if (saved.draft) {
				upgrade(saved.draft);
				for (const key of ['pendingRedPacketPost', 'serverDraftContent', 'reply', 'renote']) upgrade(saved.draft[key]);
			}
		}
		if (saved.draft) {
			const draft = saved.draft;
			if (typeof draft.text !== 'string' || typeof draft.hashtags !== 'string' || !Array.isArray(draft.files) || !Array.isArray(draft.visibleUsers)) return null;
			if (!['public', 'home', 'followers', 'specified'].includes(draft.visibility)) return null;
			if (['withHashtags', 'localOnly', 'publishReply', 'draftHasReply'].some(key => typeof draft[key] !== 'boolean')) return null;
			if (['quoteId', 'serverDraftId'].some(key => draft[key] !== null && typeof draft[key] !== 'string')) return null;
			if (['poll', 'redPacket', 'pendingRedPacketPost', 'postAccount', 'serverDraftContent'].some(key => draft[key] !== null && (typeof draft[key] !== 'object' || Array.isArray(draft[key])))) return null;
			if (draft.scheduledAt !== null && (typeof draft.scheduledAt !== 'number' || !Number.isFinite(draft.scheduledAt))) return null;
		}
		return { props: saved.props, draft: saved.draft, minimized: saved.minimized };
	} catch { return null; }
}

export function savePostComposerSession(accountId: string, session: PostComposerSession): boolean {
	try {
		window.sessionStorage.setItem(storageKey(accountId), JSON.stringify({ version: 2, ...session }));
		return true;
	} catch { return false; }
}

export function clearPostComposerSession(accountId: string): void {
	try { window.sessionStorage.removeItem(storageKey(accountId)); } catch { /* Storage may be unavailable. */ }
}

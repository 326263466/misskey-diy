/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import type { entities } from 'misskey-js';

export const COMMENT_FILE_LIMIT = 3;

export const commentPolicies = ['everyone', 'followers', 'mutuals', 'closed'] as const;
export type CommentPolicy = typeof commentPolicies[number];
export type CommentSettings = { commentPolicy: CommentPolicy; commentMinFollowDays: number };

export function commentSettings(source?: { commentPolicy?: unknown; commentMinFollowDays?: unknown } | null): CommentSettings {
	const commentPolicy = commentPolicies.find(policy => policy === source?.commentPolicy) ?? 'everyone';
	const days = source?.commentMinFollowDays;
	return { commentPolicy, commentMinFollowDays: commentPolicy === 'followers' && typeof days === 'number' && Number.isInteger(days) && days >= 0 && days <= 365 ? days : 0 };
}

export type CommentSource = {
	type: 'article';
	articleId: string;
	authorId: string;
	count: number;
	commentPolicy?: CommentPolicy;
	commentMinFollowDays?: number;
	canComment?: boolean;
} | {
	type: 'note';
	note: entities.Note;
	threadAuthor?: entities.UserLite | null;
	initialCount?: number;
};

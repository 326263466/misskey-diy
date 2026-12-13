/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import type { EntityManager } from 'typeorm';
import { commentPolicies } from '@/types.js';
import type { CommentPolicy } from '@/types.js';
import type { IdService } from '@/core/IdService.js';
import { MiFollowing } from '@/models/Following.js';

export type { CommentPolicy };
export type CommentSettings = {
	commentPolicy: CommentPolicy;
	commentMinFollowDays: number;
};

export const commentPolicyParams = {
	commentPolicy: { type: 'string', enum: commentPolicies },
	commentMinFollowDays: { type: 'integer', minimum: 0, maximum: 365 },
} as const;

export const packedCommentSettings = {
	commentPolicy: { ...commentPolicyParams.commentPolicy, optional: false, nullable: false },
	commentMinFollowDays: { ...commentPolicyParams.commentMinFollowDays, optional: false, nullable: false },
} as const;

export const commentNotAllowedError = {
	message: 'The author’s comment settings do not allow this reply.',
	code: 'COMMENT_NOT_ALLOWED', id: 'c457c2bb-8b23-4e1e-a452-f56ebd4e568d',
	kind: 'permission', httpStatusCode: 403,
} as const;

export const invalidCommentSettingsError = {
	message: 'Invalid comment settings.',
	code: 'INVALID_COMMENT_SETTINGS', id: '21ec3454-d6ee-4756-beae-95e578a3d6c8',
} as const;

export function resolveCommentSettings(input: Partial<CommentSettings>, current?: CommentSettings): CommentSettings | null {
	const commentPolicy = input.commentPolicy ?? current?.commentPolicy ?? 'everyone';
	const commentMinFollowDays = input.commentMinFollowDays ?? (commentPolicy === 'followers' ? current?.commentMinFollowDays ?? 0 : 0);
	if (!commentPolicies.includes(commentPolicy) || !Number.isInteger(commentMinFollowDays) || commentMinFollowDays < 0 || commentMinFollowDays > 365) return null;
	if (commentPolicy !== 'followers' && commentMinFollowDays !== 0) return null;
	return { commentPolicy, commentMinFollowDays };
}

export async function canCommentOnContent(
	manager: EntityManager,
	idService: Pick<IdService, 'parse'>,
	content: CommentSettings & { userId: string },
	viewerId: string | null | undefined,
): Promise<boolean> {
	if (viewerId == null || content.commentPolicy === 'closed') return false;
	if (content.commentPolicy === 'everyone' || content.userId === viewerId) return true;
	const viewerFollowsAuthor = { followerId: viewerId, followeeId: content.userId };
	if (content.commentPolicy === 'mutuals') {
		const count = await manager.countBy(MiFollowing, [viewerFollowsAuthor, { followerId: content.userId, followeeId: viewerId }]);
		return count === 2;
	}
	if (content.commentPolicy !== 'followers') return false;
	const following = await manager.findOne(MiFollowing, { where: viewerFollowsAuthor, select: { id: true } });
	if (!following) return false;
	if (content.commentMinFollowDays === 0) return true;
	// A new follow after an unfollow has a new ID and starts a new waiting period.
	const followedAt = idService.parse(following.id).date.getTime();
	return Date.now() - followedAt >= content.commentMinFollowDays * 86_400_000;
}

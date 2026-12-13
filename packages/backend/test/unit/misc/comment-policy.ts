/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import type { EntityManager } from 'typeorm';
import { afterEach, describe, expect, test, vi } from 'vitest';
import { mock } from 'vitest-mock-extended';
import { canCommentOnContent, resolveCommentSettings } from '@/misc/comment-policy.js';
import type { CommentSettings } from '@/misc/comment-policy.js';
import { MiFollowing } from '@/models/Following.js';

describe('comment permissions', () => {
	const author = 'original-author';
	const reader = 'reader';
	const following = { commentPolicy: 'followers', commentMinFollowDays: 90 } as const;
	const parse = (id: string) => ({ date: new Date(id) });
	afterEach(() => vi.restoreAllMocks());

	test('defaults to open; partial edits preserve the duration only when followers are selected', () => {
		expect(resolveCommentSettings({})).toEqual({ commentPolicy: 'everyone', commentMinFollowDays: 0 });
		expect(resolveCommentSettings({}, following)).toEqual(following);
		expect(resolveCommentSettings({ commentPolicy: 'mutuals' }, following)).toEqual({ commentPolicy: 'mutuals', commentMinFollowDays: 0 });
		expect(resolveCommentSettings({ commentMinFollowDays: 365 }, following)?.commentMinFollowDays).toBe(365);
		expect(resolveCommentSettings({ commentPolicy: 'closed', commentMinFollowDays: 1 }, following)).toBeNull();
		for (const days of [-1, 0.5, 366]) expect(resolveCommentSettings({ commentMinFollowDays: days }, following)).toBeNull();
	});

	test.each(['everyone', 'followers', 'mutuals', 'closed'] as const)('%s: signed-out readers cannot comment; closing includes the author', async policy => {
		const manager = mock<EntityManager>();
		const content = { commentPolicy: policy, commentMinFollowDays: 0, userId: author };
		expect(await canCommentOnContent(manager, { parse }, content, null)).toBe(false);
		expect(await canCommentOnContent(manager, { parse }, content, author)).toBe(policy !== 'closed');
	});

	test('continuous following qualifies at the exact threshold; unfollowing and starting again resets it', async () => {
		const manager = mock<EntityManager>();
		const content = { ...following, userId: author };
		const startedAt = Date.UTC(2025, 0, 1);
		const threshold = startedAt + following.commentMinFollowDays * 86_400_000;
		const first = Object.assign(new MiFollowing(), { id: new Date(startedAt).toISOString() });
		manager.findOne.mockResolvedValue(first);
		const now = vi.spyOn(Date, 'now').mockReturnValue(threshold - 1);
		const canReply = () => canCommentOnContent(manager, { parse }, content, reader);
		expect(await canReply()).toBe(false);
		now.mockReturnValue(threshold);
		expect(await canReply()).toBe(true);
		manager.findOne.mockResolvedValue(null);
		expect(await canReply()).toBe(false);
		manager.findOne.mockResolvedValue(Object.assign(new MiFollowing(), { id: new Date(threshold).toISOString() }));
		expect(await canReply()).toBe(false);
		expect(await canCommentOnContent(manager, { parse }, { ...content, commentMinFollowDays: 0 }, reader)).toBe(true);
	});

	test('one-way follows do not qualify as mutuals', async () => {
		const manager = mock<EntityManager>();
		const settings: CommentSettings = { commentPolicy: 'mutuals', commentMinFollowDays: 0 };
		const canReply = () => canCommentOnContent(manager, { parse }, { ...settings, userId: author }, reader);
		manager.countBy.mockResolvedValue(1);
		expect(await canReply()).toBe(false);
		manager.countBy.mockResolvedValue(2);
		expect(await canReply()).toBe(true);
	});
});

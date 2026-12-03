/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { EventEmitter } from 'node:events';
import { afterEach, expect, test, vi } from 'vitest';
import { UserListChannel } from '@/server/api/stream/channels/user-list.js';

const member = { userId: 'member', withReplies: false };
const post = { id: 'post', userId: member.userId, visibility: 'public' };

function setup() {
	const subscriber = new EventEmitter();
	const getMany = vi.fn().mockResolvedValue([member]);
	const release = vi.fn().mockResolvedValue(undefined);
	const createQueryRunner = vi.fn(() => ({ release }));
	const withMyRenoteReaction = vi.fn(async note => note);
	const sendMessageToWs = vi.fn();
	const empty = new Set<string>();
	const channel = new UserListChannel(
		{ exists: async () => true } as never,
		{
			manager: { connection: { createQueryRunner } },
			createQueryBuilder: () => ({ select: () => ({ where: () => ({ getMany }) }) }),
		} as never,
		{ id: 'channel', connection: { user: { id: 'viewer' }, subscriber, sendMessageToWs, userMutedInstances: empty, userIdsWhoMeMuting: empty, blockedUserIds: empty, mutingChannels: empty } } as never,
		{ withMyRenoteReaction } as never,
		{ filter: async (note: unknown) => note } as never,
	);
	const update = () => subscriber.emit('userListStream:list', { type: 'internalMembershipUpdated', body: { userId: member.userId } });
	return { channel, update, getMany, release, createQueryRunner, withMyRenoteReaction, sendMessageToWs };
}

afterEach(() => { vi.useRealTimers(); });

test('published replies follow REST list rules while private parents and ordinary comments stay out', async () => {
	const { channel, sendMessageToWs, createQueryRunner, release } = setup();
	await channel.init({ listId: 'list' });
	expect(createQueryRunner).toHaveBeenCalledWith('master');
	expect(release).toHaveBeenCalledOnce();
	const reply = { ...post, replyId: 'parent', reply: { userId: 'third', visibility: 'public' } };
	await channel['onNote']({ ...reply, isPublishedReply: false } as never);
	await channel['onNote']({ ...reply, isPublishedReply: true, reply: { ...reply.reply, visibility: 'specified', visibleUserIds: [] } } as never);
	expect(sendMessageToWs).not.toHaveBeenCalled();
	await channel['onNote']({ ...reply, isPublishedReply: true } as never);
	expect(sendMessageToWs).toHaveBeenCalledOnce();
	channel.dispose();
});

test('revokes a member while packing and recovers from a failed membership read', async () => {
	vi.useFakeTimers();
	const { channel, update, getMany, withMyRenoteReaction, sendMessageToWs } = setup();
	await channel.init({ listId: 'list' });
	const packing = Promise.withResolvers<typeof post>();
	withMyRenoteReaction.mockReturnValueOnce(packing.promise);
	const dispatch = channel['onNote'](post as never);
	await Promise.resolve();
	expect(withMyRenoteReaction).toHaveBeenCalledOnce();
	getMany.mockRejectedValueOnce(new Error('transient')).mockResolvedValueOnce([member]);
	update();
	packing.resolve(post);
	await dispatch;
	await channel['onNote'](post as never);
	expect(sendMessageToWs).not.toHaveBeenCalled();
	await vi.advanceTimersByTimeAsync(1000);
	await channel['onNote'](post as never);
	expect(getMany).toHaveBeenCalledTimes(3);
	expect(sendMessageToWs).toHaveBeenCalledOnce();
	channel.dispose();
});

test('ignores superseded reads and cancels retries on disposal', async () => {
	vi.useFakeTimers();
	const { channel, update, getMany, sendMessageToWs } = setup();
	await channel.init({ listId: 'list' });
	const stale = Promise.withResolvers<typeof member[]>();
	getMany.mockReturnValueOnce(stale.promise).mockResolvedValueOnce([]);
	update();
	update();
	await vi.advanceTimersByTimeAsync(0);
	stale.resolve([member]);
	await vi.advanceTimersByTimeAsync(0);
	await channel['onNote'](post as never);
	expect(sendMessageToWs).not.toHaveBeenCalled();
	getMany.mockRejectedValueOnce(new Error('database unavailable'));
	update();
	await vi.advanceTimersByTimeAsync(0);
	channel.dispose();
	await vi.advanceTimersByTimeAsync(60000);
	expect(getMany).toHaveBeenCalledTimes(4);
});

/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { describe, expect, test, vi } from 'vitest';
import { FanoutTimelineService, type FanoutTimelineName } from '@/core/FanoutTimelineService.js';
import { NoteCreateService } from '@/core/NoteCreateService.js';
import { MiNote } from '@/models/Note.js';
import type { EntityManager } from 'typeorm';

describe('channel-inclusive timeline cache version', () => {
	test.each<[FanoutTimelineName, string]>([
		['homeTimeline:user', 'list:v2:homeTimeline:user'],
		['homeTimelineWithFiles:user', 'list:v2:homeTimelineWithFiles:user'],
		['localTimeline', 'list:v2:localTimeline'],
		['localTimelineWithFiles', 'list:v2:localTimelineWithFiles'],
		['localTimelineWithReplies', 'list:v2:localTimelineWithReplies'],
		['localTimelineWithReplyTo:user', 'list:v2:localTimelineWithReplyTo:user'],
		['channelTimeline:channel', 'list:channelTimeline:channel'],
		['userTimeline:user', 'list:userTimeline:user'],
		['userListTimeline:list', 'list:userListTimeline:list'],
	])('uses the same key for every operation on %s', async (timeline, key) => {
		const pipeline = { lpush: vi.fn(), ltrim: vi.fn(), lrange: vi.fn(), eval: vi.fn(), exec: vi.fn().mockResolvedValue([[null, []]]) };
		const redis = { pipeline: () => pipeline, lrange: vi.fn().mockResolvedValue([]), del: vi.fn(), lrem: vi.fn(), lindex: vi.fn().mockResolvedValue(null), lpush: vi.fn() };
		const parse = vi.fn(() => ({ date: new Date() }));
		const service = new FanoutTimelineService(redis as never, { parse } as never);
		vi.spyOn(Math, 'random').mockReturnValue(0);
		service.push(timeline, 'note', 100, pipeline as never);
		expect(pipeline.lpush).toHaveBeenCalledWith(key, 'note');
		expect(pipeline.ltrim).toHaveBeenCalledWith(key, 0, 99);
		service.updateFiles(timeline, 'note', true, 100, pipeline as never);
		expect(pipeline.eval.mock.calls[0][2]).toBe(key);
		for (const [until, since] of [[null, null], ['z', null], [null, 'a'], ['z', 'a']]) {
			await service.get(timeline, until, since);
		}
		expect(redis.lrange.mock.calls.every(([readKey]) => readKey === key)).toBe(true);
		await service.getMulti([timeline]);
		expect(pipeline.lrange).toHaveBeenCalledWith(key, 0, -1);
		await service.purge(timeline);
		expect(redis.del).toHaveBeenCalledWith(key);
		await service.remove(timeline, 'note');
		expect(redis.lrem).toHaveBeenCalledWith(key, 1, 'note');
		parse.mockReturnValue({ date: new Date(0) });
		service.push(timeline, 'old-note', 100, pipeline as never);
		await Promise.resolve();
		expect(redis.lindex).toHaveBeenCalledWith(key, -1);
		expect(redis.lpush).toHaveBeenCalledWith(key, 'old-note');
	});
});

describe('channel edit timeline membership', () => {
	function setup() {
		const pipeline = { exec: vi.fn().mockResolvedValue([]) };
		const updateFiles = vi.fn();
		const service = Object.assign(Object.create(NoteCreateService.prototype), {
			meta: { enableFanoutTimeline: true, perUserHomeTimelineCacheMax: 100, perUserListTimelineCacheMax: 100, perLocalUserUserTimelineCacheMax: 100 },
			config: { perChannelMaxNoteCacheCount: 100 },
			redisForTimelines: { pipeline: () => pipeline },
			fanoutTimelineService: { updateFiles },
			followingsRepository: { find: vi.fn().mockResolvedValue([{ followerId: 'follower', withReplies: false }]) },
			channelFollowingsRepository: { find: vi.fn(async ({ where }) => [{ followerId: `${where.followeeId}-follower` }]) },
			userListMembershipsRepository: { find: vi.fn().mockResolvedValue([{ userListId: 'list', userListUserId: 'follower', withReplies: false }]) },
		}) as NoteCreateService;
		const make = (channelId: string | null, fileIds: string[] = []) => new MiNote({
			id: 'note', userId: 'author', userHost: null, replyId: null, renoteId: null, visibility: 'home', localOnly: false, channelId, fileIds,
		});
		return { service, pipeline, updateFiles, make };
	}

	test('moves only the affected membership and keeps the original home visibility', async () => {
		const { service, pipeline, updateFiles, make } = setup();
		await service.updateChannelTimelines(make(null), make('destination'));
		const membership = new Map(updateFiles.mock.calls.map(([timeline, _id, included]) => [timeline, included]));
		expect(membership.get('userTimeline:author')).toBe(false);
		expect(membership.get('userListTimeline:list')).toBe(false);
		expect(membership.get('channelTimeline:destination')).toBe(true);
		expect(membership.get('homeTimeline:destination-follower')).toBe(true);
		expect(membership.get('homeTimeline:follower')).toBe(true);
		expect(membership.get('homeTimelineWithFiles:follower')).toBe(false);
		expect(membership.has('localTimeline')).toBe(false);
		expect(pipeline.exec).toHaveBeenCalledOnce();
	});

	test('removes old-channel followers while retaining author followers', async () => {
		const { service, updateFiles, make } = setup();
		await service.updateChannelTimelines(make('source', ['file']), make('destination', ['file']));
		const membership = new Map(updateFiles.mock.calls.map(([timeline, _id, included]) => [timeline, included]));
		expect(membership.get('channelTimeline:source')).toBe(false);
		expect(membership.get('homeTimeline:source-follower')).toBe(false);
		expect(membership.get('homeTimelineWithFiles:source-follower')).toBe(false);
		expect(membership.get('homeTimeline:follower')).toBe(true);
		expect(membership.get('homeTimelineWithFiles:destination-follower')).toBe(true);
	});

	test('restores ordinary user/list membership when clearing a channel', async () => {
		const { service, updateFiles, make } = setup();
		await service.updateChannelTimelines(make('source'), make(null));
		const membership = new Map(updateFiles.mock.calls.map(([timeline, _id, included]) => [timeline, included]));
		expect(membership.get('channelTimeline:source')).toBe(false);
		expect(membership.get('userTimelineWithChannel:author')).toBe(false);
		expect(membership.get('userTimeline:author')).toBe(true);
		expect(membership.get('userListTimeline:list')).toBe(true);
	});

	test('uses the existing transaction connection for membership reads', async () => {
		const { service, make } = setup();
		const transaction = { getRepository: vi.fn(() => ({ find: vi.fn().mockResolvedValue([]) })) };
		const original = service as unknown as Record<string, { find: ReturnType<typeof vi.fn> }>;
		for (const key of ['followingsRepository', 'channelFollowingsRepository', 'userListMembershipsRepository']) {
			original[key].find.mockRejectedValue(new Error('Must not acquire a second connection'));
		}
		await service.updateChannelTimelines(make('source'), make(null), transaction as unknown as EntityManager);
		expect(transaction.getRepository).toHaveBeenCalled();
		for (const key of ['followingsRepository', 'channelFollowingsRepository', 'userListMembershipsRepository']) {
			expect(original[key].find).not.toHaveBeenCalled();
		}
	});
});

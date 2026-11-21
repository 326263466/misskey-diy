/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { setTimeout } from 'node:timers/promises';
import * as Redis from 'ioredis';
import { Inject, Injectable, OnApplicationShutdown } from '@nestjs/common';
import { ReplyError } from 'ioredis';
import { DI } from '@/di-symbols.js';
import type { MiUser } from '@/models/User.js';
import type { MiGroupedNotification, MiNotification } from '@/models/Notification.js';
import { bindThis } from '@/decorators.js';
import { GlobalEventService } from '@/core/GlobalEventService.js';
import { PushNotificationService } from '@/core/PushNotificationService.js';
import { NotificationEntityService } from '@/core/entities/NotificationEntityService.js';
import { IdService } from '@/core/IdService.js';
import { CacheService } from '@/core/CacheService.js';
import type { Config } from '@/config.js';
import { UserListService } from '@/core/UserListService.js';
import { FilterUnionByProperty } from '@/types.js';
import { trackPromise } from '@/misc/promise-tracker.js';
import type { Packed } from '@/misc/json-schema.js';

const NOTIFICATION_PAGE_CHUNK_SIZE = 100;
const NOTIFICATION_PAGE_SCAN_LIMIT = 1000;

type NotificationPageCursor = { id: string; streamId: string };
type NotificationPageGroup = {
	value: MiGroupedNotification;
	last: MiNotification;
	cursor: NotificationPageCursor;
};

function compareNotificationStreamIds(a: string, b: string): number {
	const [aTime, aSequence] = a.split('-').map(value => BigInt(value));
	const [bTime, bSequence] = b.split('-').map(value => BigInt(value));
	if (aTime !== bTime) return aTime < bTime ? -1 : 1;
	return aSequence === bSequence ? 0 : aSequence < bSequence ? -1 : 1;
}

@Injectable()
export class NotificationService implements OnApplicationShutdown {
	#shutdownController = new AbortController();

	constructor(
		@Inject(DI.config)
		private config: Config,

		@Inject(DI.redis)
		private redisClient: Redis.Redis,

		private notificationEntityService: NotificationEntityService,
		private idService: IdService,
		private globalEventService: GlobalEventService,
		private pushNotificationService: PushNotificationService,
		private cacheService: CacheService,
		private userListService: UserListService,
	) {
	}

	@bindThis
	public async readAllNotification(
		userId: MiUser['id'],
		force = false,
	) {
		const latestReadNotificationId = await this.redisClient.get(`latestReadNotification:${userId}`);

		const latestNotificationIdsRes = await this.redisClient.xrevrange(
			`notificationTimeline:${userId}`,
			'+',
			'-',
			'COUNT', 1);
		const latestNotificationId = latestNotificationIdsRes[0]?.[0];

		if (latestNotificationId == null) return;

		this.redisClient.set(`latestReadNotification:${userId}`, latestNotificationId);

		if (force || latestReadNotificationId == null || (latestReadNotificationId < latestNotificationId)) {
			return this.postReadAllNotifications(userId);
		}
	}

	@bindThis
	private postReadAllNotifications(userId: MiUser['id']) {
		this.globalEventService.publishMainStream(userId, 'readAllNotifications');
		this.pushNotificationService.pushNotification(userId, 'readAllNotifications', undefined);
	}

	@bindThis
	public createNotification<T extends MiNotification['type']>(
		notifieeId: MiUser['id'],
		type: T,
		data: Omit<FilterUnionByProperty<MiNotification, 'type', T>, 'type' | 'id' | 'createdAt' | 'notifierId'>,
		notifierId?: MiUser['id'] | null,
	) {
		trackPromise(
			this.#createNotificationInternal(notifieeId, type, data, notifierId),
		);
	}

	/** Wait for storage so the first signed-in response already includes the unread message. */
	@bindThis
	public createSystemNotification(notifieeId: MiUser['id'], message: 'welcome') {
		return this.#createNotificationInternal(notifieeId, 'system', { message });
	}

	/** 登录审计需要接住通知存储失败，避免后台任务产生未处理的拒绝。 */
	@bindThis
	public createLoginNotification(
		notifieeId: MiUser['id'],
		data: Omit<FilterUnionByProperty<MiNotification, 'type', 'login'>, 'type' | 'id' | 'createdAt' | 'notifierId'>,
	) {
		return this.#createNotificationInternal(notifieeId, 'login', data);
	}

	async #createNotificationInternal<T extends MiNotification['type']>(
		notifieeId: MiUser['id'],
		type: T,
		data: Omit<FilterUnionByProperty<MiNotification, 'type', T>, 'type' | 'id' | 'createdAt' | 'notifierId'>,
		notifierId?: MiUser['id'] | null,
	): Promise<MiNotification | null> {
		const profile = await this.cacheService.userProfileCache.fetch(notifieeId);

		// 古いMisskeyバージョンのキャッシュが残っている可能性がある
		// eslint-disable-next-line @typescript-eslint/no-unnecessary-condition
		const recieveConfig = (profile.notificationRecieveConfig ?? {})[type];
		if (recieveConfig?.type === 'never') {
			return null;
		}

		// 退群通知属于群管理结果，不能按操作者的社交关系过滤。
		if (notifierId && type !== 'chatRoomMemberRemoved') {
			if (notifieeId === notifierId) {
				return null;
			}

			const [mutings, blocking, blocked] = await Promise.all([
				this.cacheService.userMutingsCache.fetch(notifieeId),
				this.cacheService.userBlockingCache.fetch(notifieeId),
				this.cacheService.userBlockedCache.fetch(notifieeId),
			]);
			if (mutings.has(notifierId) || blocking.has(notifierId) || blocked.has(notifierId)) {
				return null;
			}

			if (recieveConfig?.type === 'following') {
				const isFollowing = await this.cacheService.userFollowingsCache.fetch(notifieeId).then(followings => Object.hasOwn(followings, notifierId));
				if (!isFollowing) {
					return null;
				}
			} else if (recieveConfig?.type === 'follower') {
				const isFollower = await this.cacheService.userFollowingsCache.fetch(notifierId).then(followings => Object.hasOwn(followings, notifieeId));
				if (!isFollower) {
					return null;
				}
			} else if (recieveConfig?.type === 'mutualFollow') {
				const [isFollowing, isFollower] = await Promise.all([
					this.cacheService.userFollowingsCache.fetch(notifieeId).then(followings => Object.hasOwn(followings, notifierId)),
					this.cacheService.userFollowingsCache.fetch(notifierId).then(followings => Object.hasOwn(followings, notifieeId)),
				]);
				if (!(isFollowing && isFollower)) {
					return null;
				}
			} else if (recieveConfig?.type === 'followingOrFollower') {
				const [isFollowing, isFollower] = await Promise.all([
					this.cacheService.userFollowingsCache.fetch(notifieeId).then(followings => Object.hasOwn(followings, notifierId)),
					this.cacheService.userFollowingsCache.fetch(notifierId).then(followings => Object.hasOwn(followings, notifieeId)),
				]);
				if (!isFollowing && !isFollower) {
					return null;
				}
			} else if (recieveConfig?.type === 'list') {
				const isMember = await this.userListService.membersCache.fetch(recieveConfig.userListId).then(members => members.has(notifierId));
				if (!isMember) {
					return null;
				}
			}
		}

		const createdAt = new Date();
		let notification: FilterUnionByProperty<MiNotification, 'type', T>;
		let redisId: string;

		do {
			notification = {
				id: this.idService.gen(),
				createdAt,
				type: type,
				...(notifierId ? {
					notifierId,
				} : {}),
				...data,
			} as unknown as FilterUnionByProperty<MiNotification, 'type', T>;

			try {
				redisId = (await this.redisClient.xadd(
					`notificationTimeline:${notifieeId}`,
					'MAXLEN', '~', this.config.perUserNotificationsMaxCount.toString(),
					this.toXListId(notification.id),
					'data', JSON.stringify(notification)))!;
			} catch (e) {
				// The ID specified in XADD is equal or smaller than the target stream top item で失敗することがあるのでリトライ
				if (e instanceof ReplyError) continue;
				throw e;
			}

			break;
			// eslint-disable-next-line @typescript-eslint/no-unnecessary-condition
		} while (true);

		const packed = await this.notificationEntityService.pack(notification, notifieeId, {});

		if (packed == null) {
			await this.redisClient.xdel(`notificationTimeline:${notifieeId}`, redisId);
			return null;
		}

		// Publish notification event
		this.globalEventService.publishMainStream(notifieeId, 'notification', packed);

		// 2秒経っても(今回作成した)通知が既読にならなかったら「未読の通知がありますよ」イベントを発行する
		// テスト通知の場合は即時発行
		const interval = notification.type === 'test' ? 0 : 2000;
		setTimeout(interval, 'unread notification', { signal: this.#shutdownController.signal }).then(async () => {
			const latestReadNotificationId = await this.redisClient.get(`latestReadNotification:${notifieeId}`);
			if (latestReadNotificationId && (latestReadNotificationId >= redisId)) return;
			// 等待期间新建的屏蔽或拉黑也须生效，不能再推送已隐藏的内容。
			if (notifierId && type !== 'chatRoomMemberRemoved') {
				const [mutings, blocking, blocked] = await Promise.all([
					this.cacheService.userMutingsCache.fetch(notifieeId),
					this.cacheService.userBlockingCache.fetch(notifieeId),
					this.cacheService.userBlockedCache.fetch(notifieeId),
				]);
				if (mutings.has(notifierId) || blocking.has(notifierId) || blocked.has(notifierId)) return;
			}

			this.globalEventService.publishMainStream(notifieeId, 'unreadNotification', packed);
			this.pushNotificationService.pushNotification(notifieeId, 'notification', packed);
		}, () => { /* aborted, ignore it */ });

		return notification;
	}

	@bindThis
	public async flushAllNotifications(userId: MiUser['id']) {
		await Promise.all([
			this.redisClient.del(`notificationTimeline:${userId}`),
			this.redisClient.del(`latestReadNotification:${userId}`),
		]);
		this.globalEventService.publishMainStream(userId, 'notificationFlushed');
	}

	@bindThis
	public dispose(): void {
		this.#shutdownController.abort();
	}

	private toXListId(id: string): string {
		const { date, additional } = this.idService.parseFull(id);
		// Redis Stream sequenceはunit64制約があるため、収まらない場合は下位64bitを取る
		return date.toString() + '-' + BigInt.asUintN(64, additional).toString();
	}

	@bindThis
	public async getNotifications(
		userId: MiUser['id'],
		{
			sinceId,
			untilId,
			limit = 20,
			includeTypes,
			excludeTypes,
		}: {
			sinceId?: string,
			untilId?: string,
			limit?: number,
			// any extra types are allowed, those are no-op
			includeTypes?: (MiNotification['type'] | string)[],
			excludeTypes?: (MiNotification['type'] | string)[],
		},
	): Promise<MiNotification[]> {
		let sinceTime = sinceId ? this.toXListId(sinceId) : null;
		let untilTime = untilId ? this.toXListId(untilId) : null;

		let notifications: MiNotification[];
		for (; ;) {
			let notificationsRes: [id: string, fields: string[]][];

			// sinceidのみの場合は古い順、そうでない場合は新しい順。 QueryService.makePaginationQueryも参照
			if (sinceTime && !untilTime) {
				notificationsRes = await this.redisClient.xrange(
					`notificationTimeline:${userId}`,
					'(' + sinceTime,
					'+',
					'COUNT', limit);
			} else {
				notificationsRes = await this.redisClient.xrevrange(
					`notificationTimeline:${userId}`,
					untilTime ? '(' + untilTime : '+',
					sinceTime ? '(' + sinceTime : '-',
					'COUNT', limit);
			}

			if (notificationsRes.length === 0) {
				return [];
			}

			notifications = notificationsRes.map(x => JSON.parse(x[1][1])) as MiNotification[];

			if (includeTypes && includeTypes.length > 0) {
				notifications = notifications.filter(notification => includeTypes.includes(notification.type));
			} else if (excludeTypes && excludeTypes.length > 0) {
				notifications = notifications.filter(notification => !excludeTypes.includes(notification.type));
			}

			if (notifications.length !== 0) {
				// 通知が１件以上ある場合は返す
				break;
			}

			// フィルタしたことで通知が0件になった場合、次のページを取得する
			if (sinceId && !untilId) {
				sinceTime = notificationsRes[notificationsRes.length - 1][0];
			} else {
				untilTime = notificationsRes[notificationsRes.length - 1][0];
			}
		}

		return notifications;
	}

	/** 按可见行分页，分组的显示 ID 与原始通知游标分别维护。 */
	@bindThis
	public async getNotificationsPage(
		userId: MiUser['id'],
		{
			limit = 20,
			sort,
			cursor,
			sinceId,
			untilId,
			grouped = true,
			includeTypes,
			excludeTypes,
		}: {
			limit?: number;
			sort: 'newest' | 'oldest';
			cursor?: string;
			sinceId?: string;
			untilId?: string;
			grouped?: boolean;
			includeTypes?: (MiNotification['type'] | string)[];
			excludeTypes?: (MiNotification['type'] | string)[];
		},
	): Promise<{
		items: Packed<'Notification'>[];
		firstCursor: string | null;
		nextCursor: string | null;
		hasMore: boolean;
	}> {
		const items: Packed<'Notification'>[] = [];
		const emptyPage = { items, firstCursor: null, nextCursor: null, hasMore: false };
		const timeline = `notificationTimeline:${userId}`;
		let sinceTime = sinceId ? this.toXListId(sinceId) : null;
		let untilTime = untilId ? this.toXListId(untilId) : null;
		if (cursor) {
			const cursorTime = this.toXListId(cursor);
			if (sort === 'oldest') {
				if (sinceTime == null || compareNotificationStreamIds(cursorTime, sinceTime) > 0) sinceTime = cursorTime;
			} else {
				if (untilTime == null || compareNotificationStreamIds(cursorTime, untilTime) < 0) untilTime = cursorTime;
			}
		}
		if (sinceTime != null && untilTime != null && compareNotificationStreamIds(sinceTime, untilTime) >= 0) return emptyPage;

		const lowerBound = sinceTime ? '(' + sinceTime : '-';
		const latest = await this.redisClient.xrevrange(timeline, untilTime ? '(' + untilTime : '+', lowerBound, 'COUNT', 1);
		if (latest.length === 0) return emptyPage;
		// 固定本次范围的最高水位，升序读取时不追赶新到达的通知。
		const upperBound = latest[0][0];
		const readRaw = (count: number, after?: string) => sort === 'oldest'
			? this.redisClient.xrange(timeline, after ? '(' + after : lowerBound, upperBound, 'COUNT', count)
			: this.redisClient.xrevrange(timeline, after ? '(' + after : upperBound, lowerBound, 'COUNT', count);
		const included = includeTypes == null ? null : new Set(includeTypes);
		const excluded = new Set(excludeTypes);
		let firstCursor: string | null = null;
		let lastRead: NotificationPageCursor | null = null;
		let pending: NotificationPageGroup | null = null;
		let scanned = 0;

		const finish = async (end: NotificationPageCursor) => ({
			items,
			firstCursor,
			nextCursor: end.id,
			// 预读到但尚未返回的行仍属于下一页，不能推进游标跳过它们。
			hasMore: lastRead?.streamId !== end.streamId || (await readRaw(1, end.streamId)).length > 0,
		});
		const publishGroups = async (groups: NotificationPageGroup[]): Promise<NotificationPageCursor | null> => {
			if (groups.length === 0) return null;
			// 旧打包方法声明为原始类型，实际返回的是打包后的通知。
			const packed = (grouped
				? await this.notificationEntityService.packGroupedMany(groups.map(group => group.value), userId)
				: await this.notificationEntityService.packMany(groups.map(group => group.last), userId)) as unknown as Packed<'Notification'>[];
			const byId = new Map(packed.map(notification => [notification.id, notification]));
			for (const group of groups) {
				const notification = byId.get(group.value.id);
				if (notification == null) continue;
				items.push(notification);
				if (items.length === limit) return group.cursor;
			}
			return null;
		};

		while (scanned < NOTIFICATION_PAGE_SCAN_LIMIT) {
			const count = Math.min(NOTIFICATION_PAGE_CHUNK_SIZE, NOTIFICATION_PAGE_SCAN_LIMIT - scanned);
			const rows = await readRaw(count, lastRead?.streamId);
			scanned += rows.length;
			const closed: NotificationPageGroup[] = [];
			for (const [streamId, fields] of rows) {
				const notification = JSON.parse(fields[1]) as MiNotification;
				const rawCursor = { id: notification.id, streamId };
				firstCursor ??= notification.id;
				lastRead = rawCursor;
				if (included ? !included.has(notification.type) : excluded.has(notification.type)) continue;

				const previous = pending?.last;
				if (pending && previous?.type === 'reaction' && notification.type === 'reaction' && previous.noteId === notification.noteId) {
					if (pending.value.type !== 'reaction:grouped') {
						pending.value = {
							type: 'reaction:grouped', id: previous.id, createdAt: previous.createdAt, noteId: previous.noteId,
							reactions: [{ userId: previous.notifierId, reaction: previous.reaction }],
						};
					}
					pending.value.reactions.push({ userId: notification.notifierId, reaction: notification.reaction });
				} else if (pending && previous?.type === 'renote' && notification.type === 'renote' && previous.targetNoteId === notification.targetNoteId) {
					if (pending.value.type !== 'renote:grouped') {
						pending.value = {
							type: 'renote:grouped', id: previous.id, createdAt: previous.createdAt, noteId: previous.noteId,
							userIds: [previous.notifierId],
						};
					}
					pending.value.userIds.push(notification.notifierId);
				} else {
					if (pending) closed.push(pending);
					const group = { value: notification, last: notification, cursor: rawCursor };
					pending = null;
					if (grouped && (notification.type === 'reaction' || notification.type === 'renote')) {
						pending = group;
					} else {
						closed.push(group);
					}
					continue;
				}
				// 升序读取需更新最新成员锚点，降序读取的首个成员已是最新。
				if (sort === 'oldest') {
					pending.value.id = notification.id;
					pending.value.createdAt = notification.createdAt;
					if (notification.type === 'renote' && pending.value.type === 'renote:grouped') pending.value.noteId = notification.noteId;
				}
				pending.last = notification;
				pending.cursor = rawCursor;
			}

			const exhausted = rows.length < count || scanned === NOTIFICATION_PAGE_SCAN_LIMIT;
			if (exhausted && pending) {
				closed.push(pending);
				pending = null;
			}
			const fullPageCursor = await publishGroups(closed);
			if (fullPageCursor) return finish(fullPageCursor);
			if (exhausted) return lastRead ? finish(lastRead) : emptyPage;
		}

		return lastRead ? finish(lastRead) : emptyPage;
	}

	@bindThis
	public onApplicationShutdown(signal?: string | undefined): void {
		this.dispose();
	}
}

/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { ref } from 'vue';
import type { ComputedRef } from 'vue';
import type { Endpoints } from 'misskey-js';
import { Paginator } from '@/utility/paginator.js';
import type { PaginatorPage } from '@/utility/paginator.js';
import { misskeyApi } from '@/utility/misskey-api.js';

type NotificationEndpoint = 'i/notifications' | 'i/notifications-grouped';
type NotificationParams = Endpoints[NotificationEndpoint]['req'];
type NotificationPage = Endpoints['v2/i/notifications']['res'];

function isAfterNotificationCursor(id: string, cursor: string): boolean {
	if (id.length !== 26 || cursor.length !== 26 || id.slice(0, 10) !== cursor.slice(0, 10)) return id > cursor;

	// ULID 同毫秒的通知按 Redis 使用的低 64 位序列比较。
	const alphabet = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
	const sequence = (value: string): bigint => {
		let result = 0n;
		for (const char of value.slice(-13)) result = result * 32n + BigInt(alphabet.indexOf(char));
		return BigInt.asUintN(64, result);
	};
	return sequence(id) > sequence(cursor);
}

export class NotificationPaginator extends Paginator<NotificationEndpoint> {
	public manualContinuation = ref(false);
	private grouped: boolean;
	private cursors: Record<'older' | 'newer', string | null> = { older: null, newer: null };
	private scope: string | null = null;
	private range: Pick<NotificationParams, 'sinceId' | 'untilId' | 'sinceDate' | 'untilDate'> = {};

	constructor(endpoint: NotificationEndpoint, props: {
		limit?: number;
		params?: NotificationParams | (() => NotificationParams);
		computedParams?: ComputedRef<NotificationParams | null | undefined>;
	} = {}) {
		super(endpoint, props);
		this.grouped = endpoint === 'i/notifications-grouped';
	}

	public override async init(): Promise<void> {
		this.initialDirection = this.order.value === 'oldest' ? 'newer' : 'older';
		this.range = this.initialDirection === 'older'
			? { untilId: this.initialId ?? undefined, untilDate: this.initialDate ?? undefined }
			: { sinceId: this.initialId ?? undefined, sinceDate: this.initialDate ?? undefined };
		const scope = JSON.stringify({ params: this.computedParams?.value, range: this.range, order: this.order.value });
		if (scope !== this.scope) this.cursors = { older: null, newer: null };
		this.scope = scope;
		await super.init();
	}

	protected override getRequestCursor(direction: 'older' | 'newer'): string | null {
		return this.cursors[direction];
	}

	protected override getInitialScope(data: NotificationParams): string {
		return super.getInitialScope({ ...data, markAsRead: undefined });
	}

	protected override async fetchPage(data: NotificationParams, direction: 'older' | 'newer', limit: number): Promise<NotificationPage> {
		const cursor = direction === 'older' ? data.untilId : data.sinceId;
		const range = { ...data, ...this.range };
		return await misskeyApi<NotificationPage, 'v2/i/notifications'>('v2/i/notifications', {
			...range,
			limit,
			sort: direction === 'older' ? 'newest' : 'oldest',
			sinceId: range.sinceId == null || range.sinceId === '0' ? undefined : range.sinceId,
			untilId: range.untilId ?? undefined,
			cursor: cursor == null || cursor === '0' ? undefined : cursor,
			grouped: this.grouped,
		});
	}

	protected override commitPage(page: PaginatorPage<NotificationPage['items'][number]>, direction: 'older' | 'newer', initial: boolean): void {
		if (direction === this.initialDirection) this.manualContinuation.value = page.hasMore === true && page.items.length === 0;
		if (initial) {
			this.cursors[direction] = page.nextCursor ?? null;
			this.cursors[direction === 'older' ? 'newer' : 'older'] = page.firstCursor ?? null;
		} else if (page.nextCursor != null) {
			this.cursors[direction] = page.nextCursor;
		}
	}

	protected override replaceItems(items: NotificationPage['items'], fetchedItems: NotificationPage['items']): void {
		const newestCursor = this.cursors.newer;
		if (newestCursor != null) {
			// 快照范围已覆盖这些通知，只保留请求期间新到的实时通知。
			this.aheadQueue.value = this.queuedAheadItems.filter(item => isAfterNotificationCursor(item.id, newestCursor));
		}
		super.replaceItems(items, fetchedItems);
	}

	public override trim(_trigger = true): void {
		// 游标已越过加载过的内容，裁掉尾部会让这些通知无法再次翻到。
	}

	protected override trimQueue(items: NotificationPage['items']): NotificationPage['items'] {
		// 已推进的实时游标无法补回被裁掉的队列，保留到返回列表时合入。
		return items;
	}
}

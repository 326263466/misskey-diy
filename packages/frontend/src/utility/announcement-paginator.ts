/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import type { entities } from 'misskey-js';
import { misskeyApi } from '@/utility/misskey-api.js';
import { PagedPaginator } from '@/utility/paged-paginator.js';

type Source = {
	items: entities.Announcement[];
	total: number;
	page: number;
};

async function loadPrefix(isActive: boolean, source: Source | undefined, count: number, pageSize: number, signal: AbortSignal): Promise<Source> {
	if (source && (source.items.length >= count || source.page * pageSize >= source.total)) return source;
	const items = new Map(source?.items.map(item => [item.id, item]));
	let page = source?.page ?? 0;
	let total: number;
	do {
		const result = await misskeyApi('announcements', { isActive, page: page + 1, pageSize }, undefined, signal);
		signal.throwIfAborted();
		total = result.total;
		for (const item of result.items) items.set(item.id, item);
		page = result.page;
	} while (items.size < count && page * pageSize < total);
	return { items: [...items.values()], page, total };
}

export class AnnouncementPaginator extends PagedPaginator<'announcements'> {
	private active?: Source;
	private archived?: Source;

	constructor(options: { pageSize?: number } = {}) {
		super('announcements', options);
	}

	public override reload() {
		this.active = undefined;
		this.archived = undefined;
		return super.reload();
	}

	protected override async fetchPage(params: { page: number; pageSize: number }, signal: AbortSignal) {
		const { pageSize } = params;
		const count = params.page * pageSize;
		const sourcePageSize = Math.min(pageSize, 100);
		const reusePrefix = pageSize === this.pageSize.value;
		// 任一来源都可能独占前几页，因此每侧都要覆盖合并列表的目标位置。
		const [active, archived] = await Promise.all([
			loadPrefix(true, reusePrefix ? this.active : undefined, count, sourcePageSize, signal),
			loadPrefix(false, reusePrefix ? this.archived : undefined, count, sourcePageSize, signal),
		]);
		signal.throwIfAborted();
		this.active = active;
		this.archived = archived;

		const unique = new Map([...active.items, ...archived.items].map(item => [item.id, item]));
		const overlap = active.items.length + archived.items.length - unique.size;
		const total = active.total + archived.total - overlap;
		const page = Math.min(params.page, Math.max(1, Math.ceil(total / pageSize)));
		const sorted = [...unique.values()].sort((a, b) => b.createdAt.localeCompare(a.createdAt)
			|| (a.id < b.id ? 1 : a.id > b.id ? -1 : 0));
		return { items: sorted.slice((page - 1) * pageSize, page * pageSize), total, page, pageSize };
	}
}

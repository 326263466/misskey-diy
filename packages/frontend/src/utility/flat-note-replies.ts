/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { ref, shallowRef } from 'vue';
import type { Ref } from 'vue';
import type { IPagedPaginator } from '@/utility/paged-paginator.js';

export type FlatNoteRepliesRequest = {
	noteId: string;
	page: number;
	pageSize: number;
	recursive: boolean;
	sort: 'newest' | 'oldest';
	anchorId?: string;
};

export type FlatNoteRepliesPage<T> = {
	items: T[];
	total: number;
	page: number;
	pageSize: number;
};

export function createFlatNoteRepliesLoader<T>(
	rootNote: { id: string },
	fetchPage: (request: FlatNoteRepliesRequest, signal: AbortSignal) => Promise<FlatNoteRepliesPage<T>>,
	options: { recursive?: boolean; ascending?: boolean } = {},
) {
	let controller: AbortController | null = null;
	let pending: { key: string; promise: Promise<FlatNoteRepliesPage<T>> } | null = null;

	return {
		loadPage(page = 1, pageSize = 5, anchorId?: string): Promise<FlatNoteRepliesPage<T>> {
			const key = `${page}:${pageSize}:${anchorId ?? ''}`;
			if (pending?.key === key) return pending.promise;
			controller?.abort();
			const requestController = new AbortController();
			controller = requestController;
			const promise = fetchPage({
				noteId: rootNote.id,
				page,
				pageSize,
				recursive: options.recursive !== false,
				sort: options.ascending ? 'oldest' : 'newest',
				...(anchorId ? { anchorId } : {}),
			}, requestController.signal).then(result => {
				if (requestController.signal.aborted) throw new DOMException('Aborted', 'AbortError');
				return result;
			}).finally(() => {
				if (controller === requestController) pending = null;
			});
			pending = { key, promise };
			return promise;
		},
		invalidate() {
			controller?.abort();
			controller = null;
			pending = null;
		},
	};
}

export interface CommentPaginator<T> extends Omit<IPagedPaginator<T>, 'loadMoreError'> {
	hasMore: Ref<boolean>;
	hasPrevious: Ref<boolean>;
	remainingCount: Ref<number | null>;
	loadMore(): Promise<void>;
	loadPrevious(): Promise<void>;
	collapse(): Promise<void>;
	retry(): Promise<void>;
	filterItems(predicate: (item: T) => boolean): void;
	locate(anchorId: string, signal?: AbortSignal): Promise<void>;
}

export function createCommentPaginator<T extends { id: string }>(
	rootNote: { id: string },
	fetchPage: (request: FlatNoteRepliesRequest, signal: AbortSignal) => Promise<FlatNoteRepliesPage<T>>,
	options: { pageSize: number; recursive?: boolean; ascending?: boolean; append?: boolean; active?: () => boolean },
): CommentPaginator<T> {
	const loader = createFlatNoteRepliesLoader(rootNote, fetchPage, options);
	const pageMode = options.append === false ? 'replace' : 'merge';
	let revision = 0;
	const pages = new Map<number, T[]>();
	const visiblePages = new Set<number>();
	let nextPage = 1;
	let previousPage = 0;
	let pending: Promise<void> | null = null;
	type LoadMode = 'replace' | 'merge' | 'collapse';
	let lastRequest: { page: number; mode: LoadMode; anchorId?: string } = { page: 1, mode: 'replace' };
	const paginator: CommentPaginator<T> = {
		kind: 'page',
		controls: null,
		computedParams: null,
		items: shallowRef<T[]>([]),
		total: ref<number | null>(null),
		page: ref(1),
		pageSize: ref(options.pageSize),
		fetching: ref(false),
		error: ref(false),
		hasMore: ref(true),
		hasPrevious: ref(false),
		remainingCount: ref<number | null>(null),
		reload: () => load(options.append === false ? paginator.page.value : 1, 'replace'),
		reset() {
			paginator.invalidate();
			paginator.items.value = [];
			paginator.total.value = null;
			paginator.hasMore.value = true;
			paginator.hasPrevious.value = false;
			paginator.remainingCount.value = null;
			pages.clear();
			visiblePages.clear();
			nextPage = 1;
			previousPage = 0;
			return load(1, 'replace');
		},
		setPage(page) { return load(page, 'replace'); },
		setPageSize(pageSize) {
			paginator.pageSize.value = pageSize;
			return paginator.reset();
		},
		loadMore() {
			if (!paginator.hasMore.value) return Promise.resolve();
			if (pending) return pending;
			return load(nextPage, pageMode);
		},
		loadPrevious() {
			if (!paginator.hasPrevious.value) return Promise.resolve();
			if (pending) return pending;
			return load(previousPage, pageMode);
		},
		collapse() { return load(1, 'collapse'); },
		locate(anchorId, signal) { return load(1, pageMode, anchorId, signal); },
		retry() { return load(lastRequest.page, lastRequest.mode, lastRequest.anchorId); },
		filterItems(predicate) {
			for (const [number, items] of pages) pages.set(number, items.filter(predicate));
			paginator.items.value = paginator.items.value.filter(predicate);
		},
		invalidate() {
			revision++;
			loader.invalidate();
			paginator.fetching.value = false;
			pending = null;
		},
	};

	function publish(page: number, mode: LoadMode): void {
		const pageCount = Math.max(1, Math.ceil((paginator.total.value ?? 0) / paginator.pageSize.value));
		for (const number of pages.keys()) {
			if (number > pageCount) {
				pages.delete(number);
				visiblePages.delete(number);
			}
		}
		if (mode !== 'merge') visiblePages.clear();
		if (pages.has(page)) visiblePages.add(page);
		const numbers = [...visiblePages].sort((a, b) => a - b);
		const items: T[] = [];
		const indexes = new Map<string, number>();
		for (const number of numbers) {
			for (const item of pages.get(number) ?? []) {
				const index = indexes.get(item.id);
				if (index == null) {
					indexes.set(item.id, items.length);
					items.push(item);
				} else items[index] = item;
			}
		}
		paginator.items.value = items;
		paginator.page.value = page;
		const first = numbers[0] ?? 1;
		previousPage = first - 1;
		nextPage = first;
		while (visiblePages.has(nextPage)) nextPage++;
		paginator.hasPrevious.value = first > 1;
		paginator.hasMore.value = nextPage <= pageCount;
		// 按服务器页范围统计尚未展开的回复，不把前方旧页、过滤或去重的条目算作剩余。
		const total = paginator.total.value ?? 0;
		const pageSize = paginator.pageSize.value;
		const visibleCount = numbers.reduce((count, number) => count + Math.min(pageSize, Math.max(0, total - (number - 1) * pageSize)), 0);
		paginator.remainingCount.value = Math.max(0, total - (first - 1) * pageSize - visibleCount);
	}

	function load(page: number, mode: LoadMode, anchorId?: string, signal?: AbortSignal): Promise<void> {
		if (signal?.aborted || (options.active && !options.active())) return Promise.resolve();
		const request = ++revision;
		lastRequest = { page, mode, anchorId };
		paginator.error.value = false;
		// 收起只改变显示范围，再展开优先恢复原数据，不重建首批评论。
		if (mode !== 'replace' && anchorId == null && pages.has(page)) {
			loader.invalidate();
			pending = null;
			paginator.fetching.value = false;
			publish(page, mode);
			return Promise.resolve();
		}
		const abort = () => {
			// 定位取消只作废自己的请求，不中断后来发起的翻页或刷新。
			if (request === revision) paginator.invalidate();
		};
		signal?.addEventListener('abort', abort, { once: true });
		paginator.fetching.value = true;
		const work = loader.loadPage(page, paginator.pageSize.value, anchorId).then(result => {
			if (request !== revision) return;
			if (mode === 'replace') pages.clear();
			pages.set(result.page, result.items);
			paginator.total.value = result.total;
			paginator.pageSize.value = result.pageSize;
			publish(result.page, mode);
		}).catch(() => {
			if (request === revision) paginator.error.value = true;
		}).finally(() => {
			signal?.removeEventListener('abort', abort);
			if (request === revision) {
				paginator.fetching.value = false;
				pending = null;
			}
		});
		if (request === revision) pending = work;
		return work;
	}

	return paginator;
}

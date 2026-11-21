/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { describe, expect, test, vi } from 'vitest';
import type { FlatNoteRepliesPage, FlatNoteRepliesRequest } from '@/utility/flat-note-replies.js';
import { createCommentPaginator, createFlatNoteRepliesLoader } from '@/utility/flat-note-replies.js';

type Reply = { id: string; repliesCount: number; isDeleted?: boolean };
function reply(id: string, repliesCount = 0): Reply { return { id, repliesCount }; }
function page(items: Reply[], total = items.length, current = 1, pageSize = 5): FlatNoteRepliesPage<Reply> { return { items, total, page: current, pageSize }; }

describe('createFlatNoteRepliesLoader', () => {
	test('requests the selected server page once and preserves backend order and total', async () => {
		const result = page([reply('6'), reply('7')], 12, 2);
		const fetchPage = vi.fn().mockResolvedValue(result);
		const loader = createFlatNoteRepliesLoader({ id: 'root' }, fetchPage, { ascending: true });
		expect(await loader.loadPage(2)).toBe(result);
		expect(fetchPage).toHaveBeenCalledExactlyOnceWith({ noteId: 'root', page: 2, pageSize: 5, recursive: true, sort: 'oldest' }, expect.any(AbortSignal));
	});

	test('receives already flattened descendants and deleted placeholders without fetching child nodes', async () => {
		const result = page([{ ...reply('parent', 1), isDeleted: true }, reply('child'), reply('sibling')]);
		const fetchPage = vi.fn().mockResolvedValue(result);
		const loader = createFlatNoteRepliesLoader({ id: 'root' }, fetchPage);
		expect(await loader.loadPage()).toBe(result);
		expect(fetchPage).toHaveBeenCalledTimes(1);
	});

	test('fetches exact visible totals even if a stale root claims no replies', async () => {
		const fetchPage = vi.fn().mockResolvedValue(page([reply('new')], 1));
		const loader = createFlatNoteRepliesLoader({ id: 'root' }, fetchPage);
		expect((await loader.loadPage()).total).toBe(1);
		expect(fetchPage).toHaveBeenCalledTimes(1);
	});

	test('uses explicit direct mode, preview size and anchor without cursor compatibility', async () => {
		const fetchPage = vi.fn().mockResolvedValue(page([reply('target')], 20, 4, 3));
		const loader = createFlatNoteRepliesLoader({ id: 'root' }, fetchPage, { recursive: false, ascending: true });
		expect((await loader.loadPage(1, 3, 'target')).page).toBe(4);
		expect(fetchPage.mock.calls[0][0]).toEqual({ noteId: 'root', page: 1, pageSize: 3, recursive: false, sort: 'oldest', anchorId: 'target' });
	});

	test('retries the same failed page without advancing its position', async () => {
		const failure = new Error('Offline');
		const fetchPage = vi.fn().mockRejectedValueOnce(failure).mockResolvedValueOnce(page([reply('6')], 6, 2));
		const loader = createFlatNoteRepliesLoader({ id: 'root' }, fetchPage);
		await expect(loader.loadPage(2)).rejects.toBe(failure);
		expect((await loader.loadPage(2)).items).toEqual([reply('6')]);
		expect(fetchPage.mock.calls.map(([request]) => request.page)).toEqual([2, 2]);
	});

	test('shares overlapping requests only for the same page', async () => {
		let resolve: (value: FlatNoteRepliesPage<Reply>) => void;
		const fetchPage = vi.fn(() => new Promise<FlatNoteRepliesPage<Reply>>(done => { resolve = done; }));
		const loader = createFlatNoteRepliesLoader({ id: 'root' }, fetchPage);
		const first = loader.loadPage();
		expect(loader.loadPage()).toBe(first);
		resolve!(page([reply('1')]));
		expect((await first).items).toEqual([reply('1')]);
		expect(fetchPage).toHaveBeenCalledTimes(1);
	});

	test('cancels a previous page and rejects late replies after replacement', async () => {
		const calls: { request: FlatNoteRepliesRequest; signal: AbortSignal; resolve: (value: FlatNoteRepliesPage<Reply>) => void }[] = [];
		const loader = createFlatNoteRepliesLoader<Reply>({ id: 'root' }, (request, signal) => new Promise(resolve => { calls.push({ request, signal, resolve }); }));
		const first = loader.loadPage(1);
		const rejected = expect(first).rejects.toMatchObject({ name: 'AbortError' });
		const second = loader.loadPage(2);
		expect(calls[0].signal.aborted).toBe(true);
		calls[0].resolve(page([reply('late')], 10));
		calls[1].resolve(page([reply('current')], 10, 2));
		await rejected;
		expect((await second).items).toEqual([reply('current')]);
	});

	test('invalidates an in-flight page without accepting late results', async () => {
		let resolve: (value: FlatNoteRepliesPage<Reply>) => void;
		const loader = createFlatNoteRepliesLoader({ id: 'root' }, () => new Promise<FlatNoteRepliesPage<Reply>>(done => { resolve = done; }));
		const pending = loader.loadPage();
		const rejected = expect(pending).rejects.toMatchObject({ name: 'AbortError' });
		loader.invalidate();
		resolve!(page([reply('late')]));
		await rejected;
	});
});

describe('createCommentPaginator', () => {
	test('appends server pages in order and stops at the exact total', async () => {
		const fetchPage = vi.fn().mockResolvedValueOnce(page([reply('1'), reply('2')], 3, 1, 2)).mockResolvedValueOnce(page([reply('3')], 3, 2, 2));
		const paginator = createCommentPaginator<Reply>({ id: 'root' }, fetchPage, { pageSize: 2, ascending: true });
		await paginator.loadMore();
		expect(paginator.hasMore.value).toBe(true);
		await paginator.loadMore();
		expect(paginator.items.value).toEqual([reply('1'), reply('2'), reply('3')]);
		expect(paginator.total.value).toBe(3);
		expect(paginator.hasMore.value).toBe(false);
		await paginator.loadMore();
		expect(fetchPage).toHaveBeenCalledTimes(2);
	});

	test('keeps comments after a later failure and retries the same next page', async () => {
		const fetchPage = vi.fn().mockResolvedValueOnce(page([reply('1')], 2, 1, 1)).mockRejectedValueOnce(new Error('Offline')).mockResolvedValueOnce(page([reply('2')], 2, 2, 1));
		const paginator = createCommentPaginator<Reply>({ id: 'root' }, fetchPage, { pageSize: 1 });
		await paginator.loadMore();
		await paginator.loadMore();
		expect(paginator.error.value).toBe(true);
		expect(paginator.items.value).toEqual([reply('1')]);
		await paginator.loadMore();
		expect(paginator.error.value).toBe(false);
		expect(paginator.items.value).toEqual([reply('1'), reply('2')]);
		expect(fetchPage.mock.calls.map(([request]) => request.page)).toEqual([1, 2, 2]);
	});

	test('deduplicates shifted page boundaries after a new comment arrives', async () => {
		const fetchPage = vi.fn().mockResolvedValueOnce(page([reply('3'), reply('2')], 4, 1, 2)).mockResolvedValueOnce(page([reply('2'), reply('1')], 4, 2, 2));
		const paginator = createCommentPaginator<Reply>({ id: 'root' }, fetchPage, { pageSize: 2 });
		await paginator.loadMore();
		await paginator.loadMore();
		expect(paginator.items.value.map(item => item.id)).toEqual(['3', '2', '1']);
	});

	test('locates a linked comment directly and continues loading after its server page', async () => {
		const fetchPage = vi.fn().mockResolvedValueOnce(page([reply('target')], 21, 4)).mockResolvedValueOnce(page([reply('last')], 21, 5));
		const paginator = createCommentPaginator<Reply>({ id: 'root' }, fetchPage, { pageSize: 5 });
		await paginator.locate('target');
		expect(paginator.page.value).toBe(4);
		await paginator.loadMore();
		expect(paginator.items.value.map(item => item.id)).toEqual(['target', 'last']);
		expect(fetchPage.mock.calls[0][0]).toMatchObject({ anchorId: 'target' });
		expect(fetchPage.mock.calls[1][0]).toMatchObject({ page: 5 });
	});

	test('keeps existing comments when locating an older one and fills missing page ranges', async () => {
		const fetchPage = vi.fn().mockResolvedValueOnce(page([reply('first')], 20, 1)).mockResolvedValueOnce(page([reply('target')], 20, 3)).mockResolvedValueOnce(page([reply('middle')], 20, 2));
		const paginator = createCommentPaginator<Reply>({ id: 'root' }, fetchPage, { pageSize: 5 });
		await paginator.loadMore();
		await paginator.locate('target');
		expect(paginator.items.value.map(item => item.id)).toEqual(['first', 'target']);
		await paginator.loadMore();
		expect(paginator.items.value.map(item => item.id)).toEqual(['first', 'middle', 'target']);
		expect(fetchPage.mock.calls[2][0]).toMatchObject({ page: 2 });
	});

	test('loads preceding comments around a deep link and does not restore filtered deleted items', async () => {
		const fetchPage = vi.fn().mockResolvedValueOnce(page([reply('target')], 20, 3)).mockResolvedValueOnce(page([reply('preceding')], 20, 2)).mockResolvedValueOnce(page([reply('older')], 20, 4));
		const paginator = createCommentPaginator<Reply>({ id: 'root' }, fetchPage, { pageSize: 5 });
		await paginator.locate('target');
		expect(paginator.hasPrevious.value).toBe(true);
		await paginator.loadPrevious();
		expect(paginator.items.value.map(item => item.id)).toEqual(['preceding', 'target']);
		paginator.filterItems(item => item.id !== 'target');
		await paginator.loadMore();
		expect(paginator.items.value.map(item => item.id)).toEqual(['preceding', 'older']);
	});

	test('shares automatic loading and refreshes the first batch after deletion', async () => {
		let resolve: (value: FlatNoteRepliesPage<Reply>) => void;
		const fetchPage = vi.fn().mockImplementationOnce(() => new Promise<FlatNoteRepliesPage<Reply>>(done => { resolve = done; })).mockResolvedValueOnce(page([reply('remaining')], 1));
		const paginator = createCommentPaginator<Reply>({ id: 'root' }, fetchPage, { pageSize: 5 });
		const first = paginator.loadMore();
		expect(paginator.loadMore()).toBe(first);
		resolve!(page([reply('deleted')], 1));
		await first;
		await paginator.reload();
		expect(paginator.items.value).toEqual([reply('remaining')]);
		expect(paginator.total.value).toBe(1);
	});

	test('does not load or publish while inactive or after invalidation', async () => {
		let active = false;
		let resolve: (value: FlatNoteRepliesPage<Reply>) => void;
		const fetchPage = vi.fn(() => new Promise<FlatNoteRepliesPage<Reply>>(done => { resolve = done; }));
		const paginator = createCommentPaginator<Reply>({ id: 'root' }, fetchPage, { pageSize: 5, active: () => active });
		await paginator.loadMore();
		expect(fetchPage).not.toHaveBeenCalled();
		active = true;
		const pending = paginator.loadMore();
		paginator.invalidate();
		resolve!(page([reply('late')]));
		await pending;
		expect(paginator.items.value).toEqual([]);
		expect(paginator.total.value).toBeNull();
		expect(paginator.error.value).toBe(false);
		expect(paginator.fetching.value).toBe(false);
	});
});

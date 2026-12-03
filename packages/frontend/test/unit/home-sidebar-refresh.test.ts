/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { afterEach, beforeEach, expect, test, vi } from 'vitest';

const api = vi.hoisted(() => vi.fn());
vi.mock('@/i.js', () => ({ $i: null }));
vi.mock('@/utility/misskey-api.js', () => ({ misskeyApi: api }));

beforeEach(() => {
	vi.resetModules();
	api.mockReset();
	vi.useFakeTimers();
});
afterEach(() => { vi.useRealTimers(); });

test('two cards share a pending read and a fresh snapshot without refetching on focus', async () => {
	const { refreshHomeSidebar } = await import('@/utility/home-sidebar.js');
	const request = Promise.withResolvers<{ items: never[] }>();
	api.mockReturnValue(request.promise);
	const first = refreshHomeSidebar();
	expect(refreshHomeSidebar()).toBe(first);
	request.resolve({ items: [] });
	await first;
	await refreshHomeSidebar();
	expect(api).toHaveBeenCalledTimes(5);
	vi.advanceTimersByTime(5 * 60 * 1000);
	await refreshHomeSidebar();
	expect(api).toHaveBeenCalledTimes(10);
});

test('a failed first read can recover and a later failure keeps the last known data', async () => {
	const { refreshHomeSidebar } = await import('@/utility/home-sidebar.js');
	api.mockRejectedValue(new Error('offline'));
	expect((await refreshHomeSidebar()).announcements).toBeNull();
	const announcement = { id: 'a', createdAt: '2026-12-01T00:00:00Z' };
	api.mockImplementation(async (endpoint: string) => ({ items: endpoint === 'announcements' ? [announcement] : [] }));
	expect((await refreshHomeSidebar()).announcements).toEqual([announcement]);
	api.mockRejectedValue(new Error('offline'));
	expect((await refreshHomeSidebar(true)).announcements).toEqual([announcement]);
	expect(api).toHaveBeenCalledTimes(15);
});

/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { beforeEach, expect, test, vi } from 'vitest';
import { PagedPaginator } from '@/utility/paged-paginator.js';

const mocks = vi.hoisted(() => ({ api: vi.fn() }));
vi.mock('@/utility/misskey-api.js', () => ({ misskeyApi: mocks.api }));

beforeEach(() => vi.clearAllMocks());

test('aborts a closing list request without changing its visible state or accepting a late response', async () => {
	let resolveRequest!: (value: unknown) => void;
	mocks.api.mockImplementation(() => new Promise(resolve => { resolveRequest = resolve; }));
	const paginator = new PagedPaginator('notes/likes', { params: { noteId: 'note' } });
	const request = paginator.reload();
	const signal = mocks.api.mock.calls[0][3] as AbortSignal;

	paginator.invalidate({ preserveState: true });
	expect(signal.aborted).toBe(true);
	expect(paginator.pendingAction.value).toBe('reload');
	expect(paginator.fetching.value).toBe(true);

	resolveRequest({ items: [], total: 10, page: 1, pageSize: 20 });
	await request;
	expect(paginator.response.value).toBeNull();
	expect(paginator.total.value).toBeNull();
	expect(paginator.error.value).toBe(false);
	expect(paginator.pendingAction.value).toBe('reload');

	paginator.invalidate();
	expect(paginator.fetching.value).toBe(false);
});

test('ordinary invalidation clears the request state and allows a fresh request', async () => {
	mocks.api.mockImplementationOnce(() => new Promise(() => {}));
	const paginator = new PagedPaginator('notes/likes', { params: { noteId: 'note' } });
	void paginator.reload();
	const signal = mocks.api.mock.calls[0][3] as AbortSignal;
	paginator.invalidate();
	expect(signal.aborted).toBe(true);
	expect(paginator.fetching.value).toBe(false);

	mocks.api.mockResolvedValueOnce({ items: [], total: 0, page: 1, pageSize: 20 });
	await paginator.reload();
	expect(paginator.total.value).toBe(0);
	expect(paginator.error.value).toBe(false);
	expect(paginator.fetching.value).toBe(false);
});

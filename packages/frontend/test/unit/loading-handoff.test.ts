/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { afterEach, expect, test, vi } from 'vitest';
import { cleanup, render } from '@testing-library/vue';
import { defineComponent, h, nextTick } from 'vue';
import MkPagination from '@/components/MkPagination.vue';
import MkSuspense from '@/components/global/MkSuspense.vue';
import { Paginator } from '@/utility/paginator.js';
import type { MisskeyEntity } from '@/utility/paginator.js';
import { misskeyApi } from '@/utility/misskey-api.js';

vi.mock('@/utility/misskey-api.js', () => ({ misskeyApi: vi.fn() }));
vi.mock('@/preferences.js', () => ({ prefer: { s: {}, r: { enableInfiniteScroll: { value: false } } } }));
vi.mock('@/os.js', () => ({}));
vi.mock('@/components/MkPaginationControl.vue', () => ({ default: {} }));
vi.mock('@/components/MkPullToRefresh.vue', () => ({ default: {} }));
vi.mock('@/components/MkButton.vue', async () => {
	const { defineComponent, h } = await import('vue');
	return { default: defineComponent((_, { slots }) => () => h('button', slots.default?.())) };
});

const api = vi.mocked(misskeyApi);
const loadingSelector = '[data-test-loading]';
const Loading = defineComponent(() => () => h('span', { 'data-test-loading': '' }));
const stubs = { MkLoading: Loading, MkError: true, MkResult: true };

afterEach(() => {
	cleanup();
	api.mockReset();
});

// Mounting a large result can take a whole frame. Its setup must not start
// after the previous loader was already detached and its animation cancelled.
function resultProbe(samples: boolean[]) {
	return defineComponent(() => {
		samples.push(document.querySelector(loadingSelector)?.isConnected ?? false);
		return () => h('p', { 'data-result': '' }, 'Ready');
	});
}

test.each(['content', 'empty', 'error'] as const)('pagination keeps its loader attached while mounting %s, then removes it without a timer', async outcome => {
	const request = Promise.withResolvers<MisskeyEntity[]>();
	api.mockReturnValueOnce(request.promise);
	const paginator = new Paginator('notes/search-by-tag', { limit: 1, params: { tag: 'test' } });
	const loading = paginator.init();
	const samples: boolean[] = [];
	const Result = resultProbe(samples);
	const view = render(MkPagination, {
		props: { paginator, autoLoad: false, showPagination: false },
		slots: { default: () => h(Result), empty: () => h(Result), error: () => h(Result) },
		global: { stubs },
	});
	const indicator = view.container.querySelector(loadingSelector);
	expect(indicator).not.toBeNull();
	// An unrelated parent update must not recreate the loading node.
	await view.rerender({ pageEmpty: true });
	expect(view.container.querySelector(loadingSelector)).toBe(indicator);
	if (outcome === 'error') request.reject(new Error('Failed'));
	else request.resolve(outcome === 'empty' ? [] : [{ id: 'one' }]);
	await loading;
	await nextTick();
	expect(samples).toEqual([true]);
	expect(view.container.querySelector(loadingSelector)).toBeNull();
	expect(view.container.querySelector('[data-result]')).not.toBeNull();
	expect(paginator.fetching.value).toBe(false);
});

test.each(['content', 'error'] as const)('async content keeps its loader attached while mounting %s, then removes it in the same update', async outcome => {
	const request = Promise.withResolvers<string>();
	const samples: boolean[] = [];
	const Result = resultProbe(samples);
	const view = render(MkSuspense, {
		props: { p: () => request.promise },
		slots: { default: () => h(Result), error: () => h(Result) },
		global: { stubs },
	});
	expect(view.container.querySelector(loadingSelector)).not.toBeNull();
	if (outcome === 'error') request.reject(new Error('Failed'));
	else request.resolve('Ready');
	await request.promise.catch(() => {});
	await nextTick();
	expect(samples).toEqual([true]);
	expect(view.container.querySelector(loadingSelector)).toBeNull();
	expect(view.container.querySelector('[data-result]')).not.toBeNull();
});

test('refreshing a populated list preserves its content until the next response', async () => {
	api.mockResolvedValueOnce([{ id: 'one' }]);
	const paginator = new Paginator('notes/search-by-tag', { limit: 1, params: { tag: 'test' } });
	await paginator.init();
	const view = render(MkPagination, {
		props: { paginator, autoLoad: false, showPagination: false },
		slots: { default: ({ items }: { items: MisskeyEntity[] }) => items.map(item => h('p', { key: item.id }, item.id)) },
		global: { stubs },
	});
	const previous = view.getByText('one');
	const request = Promise.withResolvers<MisskeyEntity[]>();
	api.mockReturnValueOnce(request.promise);
	const refresh = paginator.reload();
	await nextTick();
	expect(view.getByText('one')).toBe(previous);
	expect(view.container.querySelector(loadingSelector)).toBeNull();
	request.resolve([{ id: 'two' }]);
	await refresh;
	await nextTick();
	expect(view.queryByText('one')).toBeNull();
	expect(view.getByText('two')).toBeTruthy();
});

test('an older async response cannot hide the current loader', async () => {
	const oldRequest = Promise.withResolvers<string>();
	const currentRequest = Promise.withResolvers<string>();
	const view = render(MkSuspense, {
		props: { p: () => oldRequest.promise },
		slots: { default: ({ result }: { result: string }) => h('p', result) },
		global: { stubs },
	});
	const indicator = view.container.querySelector(loadingSelector);
	await view.rerender({ p: () => currentRequest.promise });
	oldRequest.resolve('Old');
	await oldRequest.promise;
	await nextTick();
	expect(view.container.querySelector(loadingSelector)).toBe(indicator);
	expect(view.queryByText('Old')).toBeNull();
	currentRequest.resolve('Current');
	await currentRequest.promise;
	await nextTick();
	expect(view.container.querySelector(loadingSelector)).toBeNull();
	expect(view.getByText('Current')).toBeTruthy();
});

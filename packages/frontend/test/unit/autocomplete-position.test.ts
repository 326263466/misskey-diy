/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { cleanup, fireEvent, render } from '@testing-library/vue';
import { nextTick, ref } from 'vue';
import MkAutocomplete, { hashtagSearchCache } from '@/components/MkAutocomplete.vue';
import { userSuggestionCache, userSuggestionKey } from '@/utility/user-suggestions.js';
import { Autocomplete } from '@/utility/autocomplete.js';
import { misskeyApi } from '@/utility/misskey-api.js';
import { i18n } from '@/i18n.js';

const mocks = vi.hoisted(() => ({
	popup: vi.fn(),
	caret: vi.fn(() => ({ left: 40, top: 60, height: 24 })),
}));

vi.mock('@/os.js', () => ({ popup: mocks.popup, claimZIndex: () => 100 }));
vi.mock('@/i.js', () => ({ $i: { id: 'viewer' } }));
vi.mock('textarea-caret', () => ({ default: mocks.caret }));
vi.mock('@/store.js', () => ({ store: { s: { additionalUnicodeEmojiIndexes: {}, recentlyUsedEmojis: [] } } }));
vi.mock('@/custom-emojis.js', async () => ({ customEmojis: (await import('vue')).ref([]) }));
vi.mock('@/utility/misskey-api.js', () => ({ misskeyApi: vi.fn() }));
vi.mock('@/utility/get-user-avatar.js', () => ({ getUserAvatar: (user: unknown) => user }));

let scroller: HTMLDivElement;
let textarea: HTMLTextAreaElement;
let autocomplete: Autocomplete | undefined;

beforeEach(() => {
	vi.clearAllMocks();
	userSuggestionCache.clear();
	hashtagSearchCache.clear();
	vi.mocked(misskeyApi).mockReset();
	mocks.popup.mockReturnValue({ dispose: vi.fn() });
	mocks.caret.mockReturnValue({ left: 40, top: 60, height: 24 });
	vi.stubGlobal('innerWidth', 1000);
	vi.stubGlobal('innerHeight', 800);
	scroller = document.createElement('div');
	textarea = document.createElement('textarea');
	scroller.append(textarea);
	document.body.append(scroller);
});

afterEach(() => {
	autocomplete?.detach();
	autocomplete = undefined;
	cleanup();
	scroller.remove();
	vi.useRealTimers();
	for (const query of ['old', 'new', 'cached', 'pending']) sessionStorage.removeItem(`autocomplete:hashtag:${query}`);
	vi.restoreAllMocks();
	vi.unstubAllGlobals();
});

test('连续输入合并搜索，新查询取消旧请求且不接受迟到的结果', async () => {
	vi.useFakeTimers();
	let resolveOld!: (items: string[]) => void;
	const oldResponse = new Promise<string[]>(resolve => { resolveOld = resolve; });
	vi.mocked(misskeyApi).mockReturnValueOnce(oldResponse as never).mockResolvedValueOnce(['new-topic'] as never);
	const view = render(MkAutocomplete, {
		props: { type: 'hashtag', q: 'o', textarea, close: vi.fn(), x: 40, y: 60 },
	});
	await view.rerender({ q: 'ol' });
	await vi.advanceTimersByTimeAsync(100);
	await view.rerender({ q: 'old' });
	await vi.advanceTimersByTimeAsync(249);
	expect(misskeyApi).not.toHaveBeenCalled();
	await vi.advanceTimersByTimeAsync(1);
	expect(misskeyApi).toHaveBeenCalledExactlyOnceWith('hashtags/search', { query: 'old', limit: 30 }, undefined, expect.any(AbortSignal));
	const oldSignal = vi.mocked(misskeyApi).mock.calls[0][3]!;

	await view.rerender({ q: 'new' });
	expect(oldSignal.aborted).toBe(true);
	await vi.advanceTimersByTimeAsync(250);
	await nextTick();
	expect(view.getByText('new-topic')).toBeTruthy();
	resolveOld(['outdated-topic']);
	await oldResponse;
	await nextTick();
	expect(view.queryByText('outdated-topic')).toBeNull();
	expect(view.getByText('new-topic')).toBeTruthy();
	expect(hashtagSearchCache.get(JSON.stringify(['viewer', 'old']))).toBeUndefined();
	expect(misskeyApi).toHaveBeenCalledTimes(2);
});

test('缓存标签直接恢复，清空或卸载取消尚未执行的搜索', async () => {
	vi.useFakeTimers();
	hashtagSearchCache.set(JSON.stringify(['viewer', 'cached']), ['cached-topic']);
	const view = render(MkAutocomplete, {
		props: { type: 'hashtag', q: 'cached', textarea, close: vi.fn(), x: 40, y: 60 },
	});
	await nextTick();
	expect(view.getByText('cached-topic')).toBeTruthy();
	expect(view.container.querySelector('[data-selected="true"]')).toBeNull();
	expect(misskeyApi).not.toHaveBeenCalled();
	await view.rerender({ q: 'pending' });
	await view.rerender({ q: '' });
	await vi.advanceTimersByTimeAsync(500);
	expect(misskeyApi).not.toHaveBeenCalled();
	await view.rerender({ q: 'pending' });
	view.unmount();
	await vi.advanceTimersByTimeAsync(500);
	expect(misskeyApi).not.toHaveBeenCalled();
});

test('keeps an open suggestion at the caret through ancestor scrolling, textarea scrolling and resize', async () => {
	let rect = new DOMRect(300, 200, 400, 120);
	textarea.getBoundingClientRect = () => rect;
	textarea.scrollLeft = 10;
	textarea.scrollTop = 20;
	textarea.value = ':sm';
	textarea.setSelectionRange(3, 3);
	autocomplete = new Autocomplete(textarea, ref(':sm'));
	await fireEvent.input(textarea);
	const props = vi.mocked(mocks.popup).mock.calls[0][1];
	expect([props.x.value, props.y.value]).toEqual([330, 240]);

	rect = new DOMRect(200, 100, 400, 120);
	await fireEvent.scroll(scroller);
	expect([props.x.value, props.y.value]).toEqual([230, 140]);

	textarea.scrollLeft = 25;
	textarea.scrollTop = 50;
	await fireEvent.scroll(textarea);
	expect([props.x.value, props.y.value]).toEqual([215, 110]);

	rect = new DOMRect(100, 80, 300, 120);
	mocks.caret.mockReturnValue({ left: 60, top: 80, height: 24 });
	await fireEvent.resize(window);
	expect([props.x.value, props.y.value]).toEqual([135, 110]);
	expect(mocks.popup).toHaveBeenCalledTimes(1);

	autocomplete.detach();
	autocomplete = undefined;
	mocks.caret.mockClear();
	await fireEvent.scroll(scroller);
	await fireEvent.resize(window);
	expect(mocks.caret).not.toHaveBeenCalled();
});

test.each([
	['@writing', 'writing'],
	['请问@老沈', '老沈'],
	['Hello @alice@remote.example', 'alice@remote.example'],
	['@@alice', 'alice'],
] as const)('opens mention suggestions for %s', async (source, query) => {
	textarea.value = source;
	textarea.setSelectionRange(source.length, source.length);
	autocomplete = new Autocomplete(textarea, ref(source));
	await fireEvent.input(textarea);
	const props = mocks.popup.mock.calls[0][1];
	expect(props.type).toBe('user');
	expect(props.q.value).toBe(query);
});

test('does not treat an email address as a mention', async () => {
	textarea.value = 'mail@example.com';
	textarea.setSelectionRange(textarea.value.length, textarea.value.length);
	autocomplete = new Autocomplete(textarea, ref(textarea.value));
	await fireEvent.input(textarea);
	expect(mocks.popup).not.toHaveBeenCalled();
});

test('replaces the entire remote mention and preserves surrounding text', async () => {
	const text = ref('Hello @ali@remote.ex afterwards');
	textarea.value = text.value;
	const caret = 'Hello @ali@remote.ex'.length;
	textarea.setSelectionRange(caret, caret);
	autocomplete = new Autocomplete(textarea, text);
	await fireEvent.input(textarea);
	mocks.popup.mock.calls[0][2].done({ type: 'user', value: { username: 'alice', host: 'remote.example' } });
	await nextTick();
	expect(text.value).toBe('Hello @alice@remote.example  afterwards');
});

test.each(['remote', 'cache'])('selects the first mention from %s without moving input focus, and Enter accepts it', async (source) => {
	vi.useFakeTimers();
	const users = [
		{ id: 'first', username: 'first_user', host: null, avatarUrl: null },
		{ id: 'second', username: 'second_user', host: null, avatarUrl: null },
	];
	const query = `first-mention-${source}`;
	const cacheKey = userSuggestionKey(query, undefined, 0);
	if (source === 'cache') userSuggestionCache.set(cacheKey, { items: users as never, hasMore: false, nextOffset: null });
	vi.mocked(misskeyApi).mockResolvedValue({ items: users, hasMore: false, nextOffset: null } as never);
	textarea.focus();
	const view = render(MkAutocomplete, {
		props: { type: 'user', q: query, textarea, close: vi.fn(), x: 40, y: 60 },
		global: { stubs: { MkUserName: true } },
	});
	await vi.advanceTimersByTimeAsync(250);
	const rows = view.getAllByRole('option');
	expect(rows).toHaveLength(users.length);
	expect(rows[0].getAttribute('data-selected')).toBe('true');
	expect(rows[1].hasAttribute('data-selected')).toBe(false);
	expect(document.activeElement).toBe(textarea);
	expect(view.emitted().done).toBeUndefined();
	if (source === 'cache') expect(misskeyApi).not.toHaveBeenCalled();
	else expect(misskeyApi).toHaveBeenCalledExactlyOnceWith('users/search-suggestions', { query, host: undefined, offset: 0, limit: 10 }, undefined, expect.any(AbortSignal));
	await fireEvent.keyDown(textarea, { key: 'Enter', isComposing: true });
	expect(view.emitted().done).toBeUndefined();
	await fireEvent.keyDown(textarea, { key: 'Enter' });
	expect(view.emitted().done).toEqual([[{ type: 'user', value: users[0] }]]);
});

test('mention arrows still change selection, new results reset to first, and an empty query has no extra picker entry', async () => {
	vi.useFakeTimers();
	const users = [
		{ id: 'first', username: 'first_user', host: null, avatarUrl: null },
		{ id: 'second', username: 'second_user', host: null, avatarUrl: null },
	];
	vi.mocked(misskeyApi).mockResolvedValue({ items: users, hasMore: false, nextOffset: null } as never);
	const close = vi.fn();
	const view = render(MkAutocomplete, {
		props: { type: 'user', q: 'mention-navigation', textarea, close, x: 40, y: 60 },
		global: { stubs: { MkUserName: true } },
	});
	await vi.advanceTimersByTimeAsync(250);
	const rows = view.getAllByRole('option');
	await fireEvent.keyDown(textarea, { key: 'ArrowDown' });
	expect(rows[1].getAttribute('data-selected')).toBe('true');
	expect(document.activeElement).toBe(rows[1]);
	await fireEvent.keyDown(rows[1], { key: 'ArrowUp' });
	expect(rows[0].getAttribute('data-selected')).toBe('true');
	await fireEvent.keyDown(rows[0], { key: 'Tab' });
	expect(rows[1].getAttribute('data-selected')).toBe('true');
	await fireEvent.keyDown(rows[1], { key: 'Enter' });
	expect(view.emitted().done).toEqual([[{ type: 'user', value: users[1] }]]);
	await view.rerender({ q: 'mention-new-results' });
	await vi.advanceTimersByTimeAsync(250);
	expect(view.getAllByRole('option')[0].getAttribute('data-selected')).toBe('true');
	await view.rerender({ q: '' });
	expect(view.queryAllByRole('option')).toHaveLength(0);
	const enter = new KeyboardEvent('keydown', { key: 'Enter', cancelable: true });
	textarea.dispatchEvent(enter);
	expect(enter.defaultPrevented).toBe(false);
	expect(close).toHaveBeenCalledOnce();
	await vi.advanceTimersByTimeAsync(250);
	expect(misskeyApi).toHaveBeenCalledTimes(2);
	for (const query of ['mention-navigation', 'mention-new-results']) sessionStorage.removeItem(`autocomplete:user-search:${query}`);
});

test('mention lookup uses substring and display-name search instead of username-prefix lookup', async () => {
	vi.useFakeTimers();
	const user = { id: 'substring-user', username: 'shenyan_writes', name: '老沈', host: null, avatarUrl: null };
	vi.mocked(misskeyApi).mockResolvedValue({ items: [user], hasMore: false, nextOffset: null } as never);
	const view = render(MkAutocomplete, {
		props: { type: 'user', q: 'writes', textarea, close: vi.fn(), x: 40, y: 60 },
		global: { stubs: { MkUserName: true } },
	});
	await vi.advanceTimersByTimeAsync(250);
	await nextTick();
	expect(misskeyApi).toHaveBeenCalledWith('users/search-suggestions', { query: 'writes', host: undefined, offset: 0, limit: 10 }, undefined, expect.any(AbortSignal));
	expect(view.getByText('@shenyan_writes')).toBeTruthy();
	await view.rerender({ q: '老沈' });
	await vi.advanceTimersByTimeAsync(250);
	expect(misskeyApi).toHaveBeenLastCalledWith('users/search-suggestions', { query: '老沈', host: undefined, offset: 0, limit: 10 }, undefined, expect.any(AbortSignal));
	sessionStorage.removeItem('autocomplete:user-search:writes');
	sessionStorage.removeItem('autocomplete:user-search:老沈');
});

test('restricted directory search retains the existing mention lookup', async () => {
	vi.useFakeTimers();
	vi.mocked(misskeyApi).mockRejectedValueOnce({ code: 'ROLE_PERMISSION_DENIED' }).mockResolvedValueOnce([] as never);
	render(MkAutocomplete, { props: { type: 'user', q: 'restricted-user', textarea, close: vi.fn(), x: 40, y: 60 } });
	await vi.advanceTimersByTimeAsync(250);
	expect(misskeyApi).toHaveBeenLastCalledWith('users/search-by-username-and-host', { username: 'restricted-user', host: undefined, offset: 0, limit: 11, detail: false }, undefined, expect.any(AbortSignal));
	sessionStorage.removeItem('autocomplete:user-search:restricted-user');
});

describe('autocomplete viewport placement', () => {
	beforeEach(() => {
		vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockReturnValue(300);
		vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(190);
		vi.spyOn(window, 'getComputedStyle').mockReturnValue({ fontSize: '16px' } as CSSStyleDeclaration);
	});

	async function renderSuggestions(x: number, y: number) {
		const view = render(MkAutocomplete, {
			props: { type: 'mfmParam', q: { tag: 'x', params: [''] }, textarea, close: vi.fn(), x, y },
			global: { stubs: { MkUserName: true, MkCustomEmoji: true, MkEmoji: true } },
		});
		await nextTick();
		return view.container.firstElementChild as HTMLElement;
	}

	test('includes the gap below the caret when choosing which side fits', async () => {
		const panel = await renderSuggestions(400, 600);
		expect(panel.style.top).toBe('410px');
		expect(panel.style.marginTop).toBe('0px');
	});

	test.each([
		{ y: 180, top: '0px', margin: '0px', maxHeight: '180px' },
		{ y: 100, top: '100px', margin: 'calc(1em + 8px)', maxHeight: '176px' },
	])('uses the larger side and limits scrolling height when neither side fits at y=$y', async ({ y, top, margin, maxHeight }) => {
		vi.stubGlobal('innerHeight', 300);
		const panel = await renderSuggestions(400, y);
		expect(panel.style.top).toBe(top);
		expect(panel.style.marginTop).toBe(margin);
		expect(panel.style.getPropertyValue('--MI-autocomplete-max-height')).toBe(maxHeight);
	});

	test('restores the normal list height when the viewport grows', async () => {
		vi.stubGlobal('innerHeight', 300);
		const panel = await renderSuggestions(400, 180);
		vi.stubGlobal('innerHeight', 800);
		await fireEvent.resize(window);
		expect(panel.style.top).toBe('180px');
		expect(panel.style.marginTop).toBe('calc(1em + 8px)');
		expect(panel.style.getPropertyValue('--MI-autocomplete-max-height')).toBe('198px');
	});

	test('rechecks the viewport on resize even when the caret coordinates do not change', async () => {
		const panel = await renderSuggestions(900, 300);
		expect([panel.style.left, panel.style.top]).toEqual(['700px', '300px']);
		vi.stubGlobal('innerWidth', 600);
		vi.stubGlobal('innerHeight', 400);
		await fireEvent.resize(window);
		expect([panel.style.left, panel.style.top]).toEqual(['300px', '110px']);
	});
});

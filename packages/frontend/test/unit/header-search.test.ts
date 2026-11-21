/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { cleanup, fireEvent, render } from '@testing-library/vue';
import { nextTick } from 'vue';
import Header from '@/ui/_common_/header.vue';
import { i18n } from '@/i18n.js';

const mocks = vi.hoisted(() => ({
	pushByPath: vi.fn(),
	input: vi.fn(),
	select: vi.fn(),
	confirm: vi.fn(),
	popupAsyncWithDialog: vi.fn(),
	popupMenu: vi.fn(),
	routeRef: { value: { route: { path: '/' }, props: new Map(), _parsedRoute: { queryString: '' } } },
	currentRoute: { value: { path: '/' } },
}));

vi.mock('@/router.js', async () => {
	const { shallowRef } = await import('vue');
	mocks.routeRef = shallowRef(mocks.routeRef.value);
	mocks.currentRoute = shallowRef(mocks.currentRoute.value);

	return {
		useRouter: () => ({
			pushByPath: mocks.pushByPath,
			currentRef: mocks.routeRef,
			currentRoute: mocks.currentRoute,
		}),
	};
});
vi.mock('@/os.js', () => ({
	input: mocks.input,
	select: mocks.select,
	confirm: mocks.confirm,
	popupAsyncWithDialog: mocks.popupAsyncWithDialog,
	popupMenu: mocks.popupMenu,
	post: vi.fn(),
}));
vi.mock('@/ui/_common_/common.js', () => ({ openInstanceMenu: vi.fn(), toggleRealtimeMode: vi.fn() }));
vi.mock('@/accounts.js', () => ({ getAccountMenu: vi.fn() }));
vi.mock('@/navbar.js', () => ({ navbarItemDef: {}, primaryNavItems: ['channels', 'play', 'shop'], launchPadExcludedItems: [] }));
vi.mock('@/instance.js', () => ({ instance: { name: 'Test instance', iconUrl: null } }));
vi.mock('@/i.js', () => ({ $i: null }));
vi.mock('@/store.js', () => ({ store: { r: { realtimeMode: { value: false } } } }));

function renderHeader() {
	return render(Header, {
		global: {
			components: { MkA: { props: ['to'], template: '<a :href="to"><slot/></a>' } },
			stubs: { MkAvatar: true },
			directives: { tooltip: {} },
		},
	});
}

function expectNoDialog() {
	expect(mocks.input).not.toHaveBeenCalled();
	expect(mocks.select).not.toHaveBeenCalled();
	expect(mocks.confirm).not.toHaveBeenCalled();
	expect(mocks.popupAsyncWithDialog).not.toHaveBeenCalled();
}

beforeEach(() => {
	vi.clearAllMocks();
	mocks.routeRef.value = { route: { path: '/' }, props: new Map(), _parsedRoute: { queryString: '' } };
	mocks.currentRoute.value = { path: '/' };
});
afterEach(cleanup);

describe('header search submission', () => {
	test.each(['', '   ', '\t\n  '])('does not navigate when submitting an empty query: %j', async query => {
		const view = renderHeader();
		await fireEvent.update(view.getByRole('searchbox'), query);
		expect(view.getByRole('search').querySelector('button[type="submit"]')).toHaveProperty('disabled', true);
		await fireEvent.submit(view.getByRole('search'));
		expect(mocks.pushByPath).not.toHaveBeenCalled();
		expectNoDialog();
	});

	test.each(['搜索 & more', '@alice', '#topic', 'https://example.com/notes/1?q=hello'])('opens the result page directly with the trimmed query: %s', async query => {
		const view = renderHeader();
		const input = view.getByRole('searchbox');
		input.focus();
		await fireEvent.update(input, `  ${query}  `);
		expect(view.getByRole('search').querySelector('button[type="submit"]')).toHaveProperty('disabled', false);
		await fireEvent.submit(view.getByRole('search'));
		expect(mocks.pushByPath).toHaveBeenCalledExactlyOnceWith(`/search?${new URLSearchParams({ q: query, type: 'article' })}`);
		expect(input).toHaveProperty('value', '');
		expect(document.activeElement).not.toBe(input);
		expectNoDialog();
	});

	test('releases submit button focus after keyboard submission', async () => {
		const view = renderHeader();
		await fireEvent.update(view.getByRole('searchbox'), 'query');
		const submit = view.getByRole('search').querySelector<HTMLButtonElement>('button[type="submit"]')!;
		submit.focus();
		await fireEvent.submit(view.getByRole('search'));
		expect(document.activeElement).not.toBe(submit);
		expect(mocks.pushByPath).toHaveBeenCalledExactlyOnceWith('/search?q=query&type=article');
	});

	test.each([{ isComposing: true }, { keyCode: 229 }])('cancels the native Enter submission while confirming IME text: %j', async options => {
		const view = renderHeader();
		const input = view.getByRole('searchbox');
		await fireEvent.update(input, '入力中');
		const event = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true, ...options });
		input.dispatchEvent(event);
		await nextTick();
		expect(event.defaultPrevented).toBe(true);
		expect(mocks.pushByPath).not.toHaveBeenCalled();
		expect(input).toHaveProperty('value', '入力中');
	});

	test('allows the native Enter submission after composition has finished', async () => {
		const view = renderHeader();
		const input = view.getByRole('searchbox');
		await fireEvent.update(input, '確定した検索語');
		const event = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true });
		input.dispatchEvent(event);
		expect(event.defaultPrevented).toBe(false);
		await fireEvent.submit(view.getByRole('search'));
		expect(mocks.pushByPath).toHaveBeenCalledExactlyOnceWith(`/search?q=${encodeURIComponent('確定した検索語')}&type=article`);
		expect(input).toHaveProperty('value', '');
	});
});

describe('header search keyboard and compact entry', () => {
	test('exposes the search field and supported shortcuts to assistive technology', () => {
		const view = renderHeader();
		const input = view.getByRole('searchbox', { name: i18n.ts.search });
		expect(input.getAttribute('aria-keyshortcuts')).toBe('Control+k Meta+k');
		expect(input.getAttribute('placeholder')).toBe(i18n.ts.search);
		expect(view.container.querySelector('kbd')).toBeNull();
	});

	test('defaults the fixed search selector to articles', () => {
		const view = renderHeader();
		const selector = view.container.querySelector<HTMLButtonElement>('button[aria-haspopup="menu"]')!;
		expect(selector.textContent).toContain(i18n.ts._article.article);
	});

	test('changes the local search type without navigating', async () => {
		const view = renderHeader();
		const selector = view.container.querySelector<HTMLButtonElement>('button[aria-haspopup="menu"]')!;
		await fireEvent.click(selector);
		const items = mocks.popupMenu.mock.calls.at(-1)?.[0] as Array<{ text: string; action: () => unknown }>;
		await items.find(item => item.text === i18n.ts.users)?.action();
		expect(selector.textContent).toContain(i18n.ts.users);
		expect(mocks.pushByPath).not.toHaveBeenCalled();
	});

	test('keeps header state independent from search route changes', async () => {
		const view = renderHeader();
		const input = view.getByRole('searchbox');
		const selector = view.container.querySelector<HTMLButtonElement>('button[aria-haspopup="menu"]')!;
		await fireEvent.update(input, 'keep this header query');
		await fireEvent.click(selector);
		const items = mocks.popupMenu.mock.calls.at(-1)?.[0] as Array<{ text: string; action: () => unknown }>;
		await items.find(item => item.text === i18n.ts.notes)?.action();
		mocks.routeRef.value = {
			route: { path: '/search' },
			props: new Map([['query', 'page query'], ['type', 'user']]),
			_parsedRoute: { queryString: 'q=page+query&type=user' },
		};
		mocks.currentRoute.value = { path: '/search' };
		await nextTick();
		expect(input).toHaveProperty('value', 'keep this header query');
		expect(selector.textContent).toContain(i18n.ts.notes);
	});

	test('does not inherit search page filters and resets to articles after submitting', async () => {
		mocks.routeRef.value = {
			route: { path: '/search' },
			props: new Map([['query', 'hello'], ['type', 'all']]),
			_parsedRoute: { queryString: 'q=hello&type=all&userId=user&host=example.com' },
		};
		mocks.currentRoute.value = { path: '/search' };
		const view = renderHeader();
		const input = view.getByRole('searchbox');
		const selector = view.container.querySelector<HTMLButtonElement>('button[aria-haspopup="menu"]')!;
		await fireEvent.update(input, 'new query');
		await fireEvent.click(selector);
		const items = mocks.popupMenu.mock.calls.at(-1)?.[0] as Array<{ text: string; action: () => unknown }>;
		await items.find(item => item.text === i18n.ts.users)?.action();
		await fireEvent.submit(view.getByRole('search'));
		expect(mocks.pushByPath).toHaveBeenCalledExactlyOnceWith('/search?q=new+query&type=user');
		expect(input).toHaveProperty('value', '');
		expect(selector.textContent).toContain(i18n.ts._article.article);
	});

	test.each([{ ctrlKey: true }, { metaKey: true }])('focuses and selects the query from another input with %j + K without navigating', async modifier => {
		const view = renderHeader();
		const input = view.getByRole('searchbox') as HTMLInputElement;
		await fireEvent.update(input, 'existing query');
		const otherInput = document.createElement('textarea');
		view.container.append(otherInput);
		otherInput.focus();
		expect(document.activeElement).toBe(otherInput);
		const event = new KeyboardEvent('keydown', { key: 'k', bubbles: true, cancelable: true, ...modifier });
		otherInput.dispatchEvent(event);
		await nextTick();
		expect(event.defaultPrevented).toBe(true);
		expect(document.activeElement).toBe(input);
		expect(input.selectionStart).toBe(0);
		expect(input.selectionEnd).toBe(input.value.length);
		expect(view.container.querySelector('button[aria-controls]')?.getAttribute('aria-expanded')).toBe('true');
		expect(mocks.pushByPath).not.toHaveBeenCalled();
		expectNoDialog();
	});

	test.each([
		{ key: 'k' },
		{ key: 'f', ctrlKey: true },
		{ key: 'k', ctrlKey: true, shiftKey: true },
		{ key: 'k', ctrlKey: true, altKey: true },
		{ key: 'k', metaKey: true, shiftKey: true },
		{ key: 'k', metaKey: true, altKey: true },
		{ key: 'k', ctrlKey: true, isComposing: true },
	])('leaves unrelated or modified keyboard events alone: %j', async options => {
		const view = renderHeader();
		const event = new KeyboardEvent('keydown', { bubbles: true, cancelable: true, ...options });
		document.dispatchEvent(event);
		await nextTick();
		expect(event.defaultPrevented).toBe(false);
		expect(document.activeElement).not.toBe(view.getByRole('searchbox'));
		expect(mocks.pushByPath).not.toHaveBeenCalled();
	});

	test('prevents the browser shortcut on key repeat without moving focus again', async () => {
		const view = renderHeader();
		const event = new KeyboardEvent('keydown', { key: 'k', ctrlKey: true, repeat: true, bubbles: true, cancelable: true });
		document.dispatchEvent(event);
		await nextTick();
		expect(event.defaultPrevented).toBe(true);
		expect(document.activeElement).not.toBe(view.getByRole('searchbox'));
		expect(mocks.pushByPath).not.toHaveBeenCalled();
	});

	test('respects a shortcut already handled by another control', async () => {
		const view = renderHeader();
		const event = new KeyboardEvent('keydown', { key: 'k', ctrlKey: true, bubbles: true, cancelable: true });
		event.preventDefault();
		document.dispatchEvent(event);
		await nextTick();
		expect(document.activeElement).not.toBe(view.getByRole('searchbox'));
		expect(mocks.pushByPath).not.toHaveBeenCalled();
	});

	test('removes the global shortcut when the header is unmounted', async () => {
		const view = renderHeader();
		view.unmount();
		const event = new KeyboardEvent('keydown', { key: 'k', ctrlKey: true, bubbles: true, cancelable: true });
		document.dispatchEvent(event);
		await nextTick();
		expect(event.defaultPrevented).toBe(false);
		expect(mocks.pushByPath).not.toHaveBeenCalled();
	});

	test('the compact search button expands and focuses its field without navigating', async () => {
		const view = renderHeader();
		const toggle = view.container.querySelector<HTMLButtonElement>('button[aria-controls]')!;
		expect(toggle.getAttribute('aria-expanded')).toBe('false');
		expect(toggle.getAttribute('aria-controls')).toBe(view.getByRole('search').id);
		await fireEvent.click(toggle);
		expect(toggle.getAttribute('aria-expanded')).toBe('true');
		expect(document.activeElement).toBe(view.getByRole('searchbox'));
		expect(mocks.pushByPath).not.toHaveBeenCalled();
		expectNoDialog();
	});

	test('keeps compact search open while its type menu has focus and restores the selector when it closes', async () => {
		const view = renderHeader();
		const toggle = view.container.querySelector<HTMLButtonElement>('button[aria-controls]')!;
		const selector = view.container.querySelector<HTMLButtonElement>('button[aria-haspopup="menu"]')!;
		const menuItem = document.createElement('button');
		view.container.append(menuItem);
		await fireEvent.click(toggle);
		await fireEvent.click(selector);
		expect(selector.getAttribute('aria-expanded')).toBe('true');
		menuItem.focus();
		await fireEvent.pointerDown(menuItem);
		expect(toggle.getAttribute('aria-expanded')).toBe('true');

		const options = mocks.popupMenu.mock.calls.at(-1)?.[2] as { onClosed: () => void };
		options.onClosed();
		await nextTick();
		expect(document.activeElement).toBe(selector);
		expect(selector.getAttribute('aria-expanded')).toBe('false');
		expect(toggle.getAttribute('aria-expanded')).toBe('true');

		menuItem.focus();
		await nextTick();
		expect(toggle.getAttribute('aria-expanded')).toBe('false');
	});

	test('does not reopen an active type menu and closes it when the header is unmounted', async () => {
		const view = renderHeader();
		const selector = view.container.querySelector<HTMLButtonElement>('button[aria-haspopup="menu"]')!;
		await fireEvent.click(selector);
		await fireEvent.click(selector);
		expect(mocks.popupMenu).toHaveBeenCalledTimes(1);
		const options = mocks.popupMenu.mock.calls[0][2] as { closeRequested: { value: boolean } };
		expect(options.closeRequested.value).toBe(false);
		view.unmount();
		expect(options.closeRequested.value).toBe(true);
	});

	test('pressing the submit icon preserves input focus until the compact form is submitted', async () => {
		const view = renderHeader();
		const toggle = view.container.querySelector<HTMLButtonElement>('button[aria-controls]')!;
		const input = view.getByRole('searchbox');
		const submit = view.getByRole('search').querySelector<HTMLButtonElement>('button[type="submit"]')!;
		await fireEvent.click(toggle);
		await fireEvent.update(input, 'compact search');
		const event = new MouseEvent('mousedown', { bubbles: true, cancelable: true });
		submit.dispatchEvent(event);
		await nextTick();
		expect(event.defaultPrevented).toBe(true);
		expect(document.activeElement).toBe(input);
		expect(toggle.getAttribute('aria-expanded')).toBe('true');
		expect(mocks.pushByPath).not.toHaveBeenCalled();
		await fireEvent.click(submit);
		expect(mocks.pushByPath).toHaveBeenCalledExactlyOnceWith('/search?q=compact+search&type=article');
		expect(toggle.getAttribute('aria-expanded')).toBe('false');
		expect(input).toHaveProperty('value', '');
	});

	test('Escape closes the compact field and restores its trigger without discarding the query', async () => {
		const view = renderHeader();
		const toggle = view.container.querySelector<HTMLButtonElement>('button[aria-controls]')!;
		Object.defineProperty(toggle, 'offsetParent', { value: document.body });
		const input = view.getByRole('searchbox');
		await fireEvent.click(toggle);
		await fireEvent.update(input, 'keep this query');
		await fireEvent.keyDown(input, { key: 'Escape', isComposing: true });
		expect(toggle.getAttribute('aria-expanded')).toBe('true');
		await fireEvent.keyDown(input, { key: 'Escape' });
		expect(toggle.getAttribute('aria-expanded')).toBe('false');
		expect(document.activeElement).toBe(toggle);
		expect(input).toHaveProperty('value', 'keep this query');
		expect(mocks.pushByPath).not.toHaveBeenCalled();
	});

	test('stays open for internal focus changes and closes when focus or a pointer moves outside', async () => {
		const view = renderHeader();
		const toggle = view.container.querySelector<HTMLButtonElement>('button[aria-controls]')!;
		const input = view.getByRole('searchbox');
		const submit = view.getByRole('search').querySelector<HTMLButtonElement>('button[type="submit"]')!;
		await fireEvent.click(toggle);
		await fireEvent.focusOut(input, { relatedTarget: submit });
		expect(toggle.getAttribute('aria-expanded')).toBe('true');
		await fireEvent.pointerDown(submit);
		expect(toggle.getAttribute('aria-expanded')).toBe('true');
		await fireEvent.pointerDown(document.body);
		expect(toggle.getAttribute('aria-expanded')).toBe('false');
		await fireEvent.click(toggle);
		await fireEvent.focusOut(input, { relatedTarget: document.body });
		expect(toggle.getAttribute('aria-expanded')).toBe('false');
		expect(mocks.pushByPath).not.toHaveBeenCalled();
	});
});

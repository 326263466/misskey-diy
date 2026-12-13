/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { cleanup, fireEvent, render, waitFor } from '@testing-library/vue';
import { defineComponent, h, nextTick, toHandlers } from 'vue';
import { preferState } from '../setup.unit.js';
import MkA from '@/components/global/MkA.vue';
import { hotkeyDirective } from '@/directives/hotkey.js';
import * as os from '@/os.js';
import { i18n } from '@/i18n.js';
import { copyToClipboard } from '@/utility/copy-to-clipboard.js';
import type { MenuItem } from '@/types/menu.js';

const router = vi.hoisted(() => ({
	pushByPath: vi.fn(),
	withEntryPermission: (_path: string, navigate: () => void) => navigate(),
}));
vi.mock('@/router.js', () => ({ mainRouter: router, useRouter: () => router }));
vi.mock('@/components/MkWaitingDialog.vue', () => ({ default: {} }));
vi.mock('@/components/MkPageWindow.vue', () => ({ default: {} }));
vi.mock('@/components/MkToast.vue', () => ({ default: {} }));
vi.mock('@/components/MkDialog.vue', () => ({ default: {} }));
vi.mock('@/utility/please-login.js', () => ({ pleaseLogin: vi.fn() }));
vi.mock('@/utility/show-moved-dialog.js', () => ({ showMovedDialog: vi.fn() }));
vi.mock('@/utility/device-kind.js', () => ({ deviceKind: 'desktop' }));
vi.mock('@/utility/touch.js', () => ({ isTouchUsing: false, lastPointerType: 'mouse' }));
vi.mock('@/utility/popup-history.js', () => ({ setPopupHistoryDismissal: vi.fn(), syncPopupHistory: vi.fn() }));
vi.mock('@/utility/copy-to-clipboard.js', () => ({ copyToClipboard: vi.fn() }));

const originalPreferences = { animation: preferState.animation, menuStyle: preferState.menuStyle, contextMenu: preferState.contextMenu };

beforeEach(() => {
	preferState.animation = false;
	preferState.menuStyle = 'popup';
	preferState.contextMenu = 'app';
	vi.stubGlobal('ResizeObserver', class {
		observe() {}
		unobserve() {}
		disconnect() {}
	});
});

afterEach(async () => {
	for (const popup of [...os.popups.value]) popup.events.closed?.(false);
	await nextTick();
	cleanup();
	Object.assign(preferState, originalPreferences);
	vi.unstubAllGlobals();
	vi.restoreAllMocks();
	router.pushByPath.mockReset();
	vi.mocked(copyToClipboard).mockReset();
});

function renderMenuHost() {
	return render(defineComponent({
		setup: () => () => [
			h('button', { type: 'button' }, 'Account'),
			...os.popups.value.map(popup => h(popup.component, {
				key: popup.id,
				...popup.props,
				...toHandlers(popup.events),
			})),
		],
	}), { global: {
		components: { MkA },
		directives: { hotkey: hotkeyDirective },
		stubs: { MkEllipsis: true, MkAvatar: true, MkUserName: true },
	} });
}

async function openMenu(items: MenuItem[], drawer = false) {
	preferState.menuStyle = drawer ? 'drawer' : 'popup';
	const closing = vi.fn();
	const actioned = vi.fn();
	const view = renderMenuHost();
	const anchor = view.getByRole('button', { name: 'Account' });
	const rect = new DOMRect(240, 24, 40, 40);
	vi.spyOn(anchor, 'getBoundingClientRect').mockReturnValue(rect);
	vi.spyOn(anchor, 'getClientRects').mockReturnValue(Object.assign([rect], { item: (index: number) => index === 0 ? rect : null }));
	void os.popupMenu(items, anchor, { onClosing: closing, onAction: actioned });
	await view.findByRole('menu');
	await nextTick();
	return { ...view, closing, actioned, popup: os.popups.value[0] };
}

async function rightClick(target: Element, shiftKey = false) {
	await fireEvent.pointerDown(target, { button: 2, pointerType: 'mouse' });
	await fireEvent.mouseDown(target, { button: 2 });
	const event = new MouseEvent('contextmenu', { bubbles: true, cancelable: true, button: 2, shiftKey });
	await fireEvent(target, event);
	await fireEvent.mouseUp(target, { button: 2 });
	return event;
}

describe('right-click inside menus', () => {
	test.each([false, true])('opens a link context menu above its source menu (drawer: %s)', async drawer => {
		const view = await openMenu([{ type: 'link', text: 'Profile', to: '/@me', icon: 'ti ti-user' }], drawer);
		const link = view.getByRole('menuitem', { name: 'Profile' });
		link.focus();
		for (const target of [view.getByText('Profile'), link.querySelector('i')!]) {
			const event = await rightClick(target);
			const copy = await view.findByRole('menuitem', { name: i18n.ts.copyLink });
			expect(event.defaultPrevented).toBe(true);
			expect(view.popup.props.closeRequested).toBe(false);
			expect(os.popups.value).toHaveLength(2);
			expect(view.getByRole('menuitem', { name: 'Profile' })).toBe(link);
			expect(view.closing).not.toHaveBeenCalled();
			expect(view.actioned).not.toHaveBeenCalled();
			expect(copy.closest('[inert]')).toBeNull();
			const context = copy.closest('[role="menu"]')!;
			await waitFor(() => expect(context.contains(document.activeElement)).toBe(true));
			await fireEvent.keyDown(document.activeElement!, { key: 'ArrowDown' });
			expect(context.contains(document.activeElement)).toBe(true);
			expect(document.activeElement?.getAttribute('role')).toBe('menuitem');
			await fireEvent.keyDown(document.activeElement!, { key: 'Escape' });
			await waitFor(() => expect(os.popups.value).toEqual([view.popup]));
			expect(view.queryByRole('menuitem', { name: i18n.ts.copyLink })).toBeNull();
			expect(document.activeElement).toBe(link);
		}
		expect(view.closing).not.toHaveBeenCalled();
		expect(view.actioned).not.toHaveBeenCalled();
		expect(router.pushByPath).not.toHaveBeenCalled();
		await fireEvent.click(link);
		expect(router.pushByPath).toHaveBeenCalledWith('/@me');
		expect(view.closing).toHaveBeenCalledOnce();
		expect(view.actioned).toHaveBeenCalledOnce();
	});

	test('replaces the context layer when another original menu item is right-clicked', async () => {
		const view = await openMenu([
			{ type: 'link', text: 'Profile', to: '/@me' },
			{ type: 'link', text: 'Settings', to: '/settings' },
		]);
		await rightClick(view.getByText('Profile'));
		await view.findByRole('menuitem', { name: i18n.ts.copyLink });
		const previousContext = os.popups.value[1];
		await rightClick(view.getByText('Settings'));
		await view.findByRole('menuitem', { name: '/settings' });
		expect(view.queryByRole('menuitem', { name: '/@me' })).toBeNull();
		expect(os.popups.value).toHaveLength(2);
		expect(os.popups.value).not.toContain(previousContext);
		expect(os.popups.value[0]).toBe(view.popup);
		expect(view.getByRole('menuitem', { name: 'Profile' })).toBeTruthy();
		expect(view.getByRole('menuitem', { name: 'Settings' })).toBeTruthy();
		expect(view.closing).not.toHaveBeenCalled();
		expect(view.actioned).not.toHaveBeenCalled();
	});

	test('copies the link from its context menu without activating or dismissing the source item', async () => {
		const view = await openMenu([{ type: 'link', text: 'Profile', to: '/@me' }]);
		await rightClick(view.getByText('Profile'));
		const copy = await view.findByRole('menuitem', { name: i18n.ts.copyLink });
		await fireEvent.pointerDown(copy, { button: 0, pointerType: 'mouse' });
		await fireEvent.mouseDown(copy, { button: 0 });
		copy.focus();
		await fireEvent.mouseUp(copy, { button: 0 });
		await fireEvent.click(copy);
		expect(copyToClipboard).toHaveBeenCalledWith(expect.stringMatching(/\/@me$/));
		await waitFor(() => expect(os.popups.value).toEqual([view.popup]));
		expect(view.getByRole('menuitem', { name: 'Profile' })).toBeTruthy();
		expect(view.closing).not.toHaveBeenCalled();
		expect(view.actioned).not.toHaveBeenCalled();
		expect(router.pushByPath).not.toHaveBeenCalled();
	});

	test.each(['openInCurrentPage', 'openInWindow', 'openInNewTab'] as const)('keeps the source dropdown only for navigation in a separate tab: %s', async command => {
		const view = await openMenu([{ type: 'link', text: 'Profile', to: '/@me' }]);
		const pageWindow = vi.spyOn(os, 'pageWindow').mockImplementation(() => {});
		const browserWindow = vi.spyOn(os, 'openBrowserWindow').mockResolvedValue(true);
		await rightClick(view.getByText('Profile'));
		const action = await view.findByRole('menuitem', { name: i18n.ts[command] });
		expect(view.closing).not.toHaveBeenCalled();
		await fireEvent.click(action);
		if (command === 'openInNewTab') {
			expect(browserWindow).toHaveBeenCalledWith('/@me');
			await waitFor(() => expect(os.popups.value).toEqual([view.popup]));
			expect(view.closing).not.toHaveBeenCalled();
		} else {
			if (command === 'openInWindow') expect(pageWindow).toHaveBeenCalledOnce();
			else expect(router.pushByPath).toHaveBeenCalledWith('/@me', 'forcePage');
			await waitFor(() => expect(view.closing).toHaveBeenCalledOnce());
		}
		expect(view.actioned).not.toHaveBeenCalled();
	});

	test('keeps the originating context menu when a link inside it opens another one', async () => {
		const view = renderMenuHost();
		const anchor = view.getByRole('button', { name: 'Account' });
		anchor.addEventListener('contextmenu', event => {
			void os.contextMenu([{ type: 'link', text: 'Profile', to: '/@me' }], event);
		}, { once: true });
		await rightClick(anchor);
		const link = await view.findByRole('menuitem', { name: 'Profile' });
		const source = os.popups.value[0];
		await rightClick(link);
		const copy = await view.findByRole('menuitem', { name: i18n.ts.copyLink });
		expect(os.popups.value).toHaveLength(2);
		expect(view.getByRole('menuitem', { name: 'Profile' })).toBe(link);
		await fireEvent.keyDown(copy, { key: 'Escape' });
		await waitFor(() => expect(os.popups.value).toEqual([source]));
		expect(document.activeElement).toBe(link);
	});

	test('allows the browser context menu for ordinary actions and external links without activating them', async () => {
		const action = vi.fn();
		const view = await openMenu([{ text: 'Action', action }, { type: 'a', text: 'Website', href: 'https://example.test' }]);
		for (const label of ['Action', 'Website']) {
			expect((await rightClick(view.getByText(label))).defaultPrevented).toBe(false);
		}
		expect(action).not.toHaveBeenCalled();
		expect(os.popups.value).toEqual([view.popup]);
		expect(view.closing).not.toHaveBeenCalled();
	});

	test.each(['native', 'appWithShift'])('preserves the native context menu and source dropdown when preference is %s', async preference => {
		const view = await openMenu([{ type: 'link', text: 'Profile', to: '/@me' }]);
		preferState.contextMenu = preference;
		const event = await rightClick(view.getByText('Profile'));
		expect(event.defaultPrevented).toBe(false);
		expect(os.popups.value).toEqual([view.popup]);
		expect(view.popup.props.closeRequested).toBe(false);
		expect(view.getByRole('menuitem', { name: 'Profile' })).toBeTruthy();
		expect(view.closing).not.toHaveBeenCalled();
		expect(view.actioned).not.toHaveBeenCalled();
	});

	test('supports Shift right-click while keeping the original dropdown', async () => {
		const view = await openMenu([{ type: 'link', text: 'Profile', to: '/@me' }]);
		preferState.contextMenu = 'appWithShift';
		await rightClick(view.getByText('Profile'), true);
		await view.findByRole('menuitem', { name: i18n.ts.copyLink });
		expect(os.popups.value).toHaveLength(2);
		expect(view.popup.props.closeRequested).toBe(false);
		expect(view.closing).not.toHaveBeenCalled();
	});

	test('keeps an expanded submenu while moving into and using its link context menu', async () => {
		const view = await openMenu([{ type: 'parent', text: 'Children', children: [{ type: 'link', text: 'Child profile', to: '/@child' }] }]);
		const parent = view.getByRole('menuitem', { name: 'Children' });
		parent.focus();
		await fireEvent.keyDown(parent, { key: 'ArrowRight' });
		const child = await view.findByRole('menuitem', { name: 'Child profile' });
		await waitFor(() => expect(document.activeElement).toBe(child));
		const childRoot = child.closest('[role="menu"]')!.parentElement!;
		await rightClick(view.getByText('Child profile'));
		const copy = await view.findByRole('menuitem', { name: i18n.ts.copyLink });
		await fireEvent.mouseLeave(childRoot, { relatedTarget: copy });
		await fireEvent.mouseEnter(copy);
		copy.focus();
		await nextTick();
		await nextTick();
		expect(document.activeElement).toBe(copy);
		expect(view.getByRole('menuitem', { name: 'Child profile' })).toBe(child);
		await fireEvent.pointerDown(copy, { button: 0, pointerType: 'mouse' });
		await fireEvent.mouseDown(copy, { button: 0 });
		await fireEvent.mouseUp(copy, { button: 0 });
		await fireEvent.click(copy);
		expect(copyToClipboard).toHaveBeenCalledWith(expect.stringMatching(/\/@child$/));
		await waitFor(() => expect(os.popups.value).toEqual([view.popup]));
		expect(view.getByRole('menuitem', { name: 'Child profile' })).toBe(child);
		expect(document.activeElement).toBe(child);
		expect(view.closing).not.toHaveBeenCalled();
		expect(view.actioned).not.toHaveBeenCalled();
		await fireEvent.keyDown(child, { key: 'Escape' });
		await waitFor(() => expect(view.queryByRole('menuitem', { name: 'Child profile' })).toBeNull());
		expect(document.activeElement).toBe(parent);
		await fireEvent.keyDown(parent, { key: 'Escape' });
		expect(view.closing).toHaveBeenCalledOnce();
		expect(view.actioned).not.toHaveBeenCalled();
	});

	test('keeps a submenu when its hover bridge is crossed beneath a context menu', async () => {
		const view = await openMenu([
			{ type: 'parent', text: 'Children', children: [{ type: 'link', text: 'Child profile', to: '/@child' }] },
			{ text: 'Other action', action: vi.fn() },
		]);
		const parent = view.getByRole('menuitem', { name: 'Children' });
		parent.focus();
		await fireEvent.keyDown(parent, { key: 'ArrowRight' });
		const child = await view.findByRole('menuitem', { name: 'Child profile' });
		const bridge = child.closest('[role="menu"]')!.parentElement!.querySelector(':scope > [aria-hidden="true"]')!;
		const original = Object.getOwnPropertyDescriptor(document, 'elementsFromPoint');
		Object.defineProperty(document, 'elementsFromPoint', { configurable: true, value: () => [view.getByRole('menuitem', { name: 'Other action' })] });
		try {
			await rightClick(child);
			const copy = await view.findByRole('menuitem', { name: i18n.ts.copyLink });
			await fireEvent.mouseMove(bridge, { clientX: 100, clientY: 100 });
			expect(view.getByRole('menuitem', { name: 'Child profile' })).toBe(child);
			copy.focus();
			await fireEvent.keyDown(copy, { key: 'Escape' });
			await waitFor(() => expect(os.popups.value).toEqual([view.popup]));
			await fireEvent.mouseMove(bridge, { clientX: 100, clientY: 100 });
			expect(view.queryByRole('menuitem', { name: 'Child profile' })).toBeNull();
			expect(view.closing).not.toHaveBeenCalled();
		} finally {
			if (original) Object.defineProperty(document, 'elementsFromPoint', original);
			else Reflect.deleteProperty(document, 'elementsFromPoint');
		}
	});

	test('does not show delayed submenu results while the context menu is active', async () => {
		const pending = Promise.withResolvers<MenuItem[]>();
		const loadChildren = vi.fn(() => pending.promise);
		const view = await openMenu([
			{ type: 'parent', text: 'Loading children', children: loadChildren },
			{ type: 'link', text: 'Profile', to: '/@me' },
		]);
		const parent = view.getByRole('menuitem', { name: 'Loading children' });
		await fireEvent.mouseEnter(parent);
		await waitFor(() => expect(loadChildren).toHaveBeenCalledOnce());
		await rightClick(view.getByRole('menuitem', { name: 'Profile' }));
		const copy = await view.findByRole('menuitem', { name: i18n.ts.copyLink });
		pending.resolve([{ text: 'Delayed action', action: vi.fn() }]);
		await pending.promise;
		await nextTick();
		await nextTick();
		expect(view.queryByRole('menuitem', { name: 'Delayed action' })).toBeNull();
		expect(parent.getAttribute('aria-expanded')).toBe('false');
		expect(view.getByRole('menuitem', { name: i18n.ts.copyLink })).toBe(copy);
		expect(os.popups.value).toHaveLength(2);
		expect(view.closing).not.toHaveBeenCalled();
		expect(view.actioned).not.toHaveBeenCalled();
	});

	test('only a primary mouse press outside the child dismisses its submenu', async () => {
		const view = await openMenu([{ type: 'parent', text: 'Children', children: [{ text: 'Child action', action: vi.fn() }] }]);
		const parent = view.getByRole('menuitem', { name: 'Children' });
		parent.focus();
		await fireEvent.keyDown(parent, { key: 'ArrowRight' });
		const child = await view.findByRole('menuitem', { name: 'Child action' });
		const blank = view.getAllByRole('menu')[0].firstElementChild!;
		await rightClick(blank);
		expect(view.getByRole('menuitem', { name: 'Child action' })).toBe(child);
		await fireEvent.mouseDown(blank, { button: 0 });
		await nextTick();
		expect(view.queryByRole('menuitem', { name: 'Child action' })).toBeNull();
		expect(view.closing).not.toHaveBeenCalled();
		expect(view.actioned).not.toHaveBeenCalled();
	});
});

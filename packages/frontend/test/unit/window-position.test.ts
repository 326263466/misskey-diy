/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { cleanup, fireEvent, render, waitFor } from '@testing-library/vue';
import type { SummalyResult } from '@misskey-dev/summaly';
import MkWindow from '@/components/MkWindow.vue';
import MkYouTubePlayer from '@/components/MkYouTubePlayer.vue';
import { i18n } from '@/i18n.js';

const mocks = vi.hoisted(() => ({ deviceKind: 'desktop' as 'desktop' | 'smartphone' }));

vi.mock('@/os.js', () => ({ claimZIndex: () => 100 }));
vi.mock('@/preferences.js', () => ({ prefer: { s: { animation: false, autoplayEmbededPlayerOfUrlPreview: true } } }));
vi.mock('@/instance.js', () => ({ instance: { enableUrlPreview: true } }));
vi.mock('@/utility/device-kind.js', () => ({ get deviceKind() { return mocks.deviceKind; } }));

beforeEach(() => {
	mocks.deviceKind = 'desktop';
	vi.stubGlobal('innerWidth', 1200);
	vi.stubGlobal('innerHeight', 900);
	vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockImplementation(function (this: HTMLElement) {
		return this.style.width === '100%' ? window.innerWidth : Number.parseFloat(this.style.width) || 0;
	});
	vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockImplementation(function (this: HTMLElement) {
		return this.style.height === '100%' ? window.innerHeight : Number.parseFloat(this.style.height) || 0;
	});
	vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
		return new DOMRect(Number.parseFloat(this.style.left) || 0, Number.parseFloat(this.style.top) || 0, this.offsetWidth, this.offsetHeight);
	});
});

afterEach(() => {
	cleanup();
	vi.restoreAllMocks();
	vi.unstubAllGlobals();
});

function renderWindow(contentAspectRatio?: number) {
	const view = render(MkWindow, {
		props: { initialWidth: 800, initialHeight: 600, contentAspectRatio, canResize: true },
		slots: { header: 'Window', default: 'Content' },
		global: { directives: { tooltip: {} } },
	});
	return { ...view, panel: view.container.querySelector('._shadow')!.parentElement! };
}

async function shrinkViewport() {
	vi.stubGlobal('innerWidth', 500);
	vi.stubGlobal('innerHeight', 400);
	await fireEvent.resize(window);
}

function expectInsideViewport(panel: HTMLElement) {
	const rect = panel.getBoundingClientRect();
	expect(rect.left).toBeGreaterThanOrEqual(0);
	expect(rect.top).toBeGreaterThanOrEqual(0);
	expect(rect.right).toBeLessThanOrEqual(window.innerWidth);
	expect(rect.bottom).toBeLessThanOrEqual(window.innerHeight);
}

test('keeps the whole window and its title bar inside a smaller viewport', async () => {
	const { panel } = renderWindow();
	await shrinkViewport();
	expectInsideViewport(panel);
});

test.each(['minimized', 'maximized'])('restores a %s window within the current viewport', async state => {
	const view = renderWindow();
	await fireEvent.click(view.getByRole('button', { name: state === 'minimized' ? i18n.ts.windowMinimize : i18n.ts.windowMaximize }));
	await shrinkViewport();
	if (state === 'maximized') {
		expect([view.panel.style.width, view.panel.style.height]).toEqual(['100%', '100%']);
	}
	await fireEvent.click(view.getByRole('button', { name: i18n.ts.windowRestore }));
	expectInsideViewport(view.panel);
});

test.each([
	[360, 640, 16 / 9],
	[640, 240, 16 / 9],
	[360, 640, 4 / 3],
])('keeps the content ratio and title bar within a %i × %i viewport', async (width, height, ratio) => {
	const { panel } = renderWindow(ratio);
	vi.stubGlobal('innerWidth', width);
	vi.stubGlobal('innerHeight', height);
	await fireEvent.resize(window);
	expectInsideViewport(panel);
	expect(panel.offsetWidth / (panel.offsetHeight - 39)).toBeCloseTo(ratio);
});

test('restores a minimized player with its content ratio after the viewport shrinks', async () => {
	const view = renderWindow(16 / 9);
	await fireEvent.click(view.getByRole('button', { name: i18n.ts.windowMinimize }));
	await shrinkViewport();
	expect(view.panel.offsetHeight).toBe(39);
	await fireEvent.click(view.getByRole('button', { name: i18n.ts.windowRestore }));
	expectInsideViewport(view.panel);
	expect(view.panel.offsetWidth / (view.panel.offsetHeight - 39)).toBeCloseTo(16 / 9);
});

test('keeps maximize full screen and restores the player ratio within the smaller viewport', async () => {
	const view = renderWindow(16 / 9);
	await fireEvent.click(view.getByRole('button', { name: i18n.ts.windowMaximize }));
	await shrinkViewport();
	expect([view.panel.style.width, view.panel.style.height]).toEqual(['100%', '100%']);
	await fireEvent.click(view.getByRole('button', { name: i18n.ts.windowRestore }));
	expectInsideViewport(view.panel);
	expect(view.panel.offsetWidth / (view.panel.offsetHeight - 39)).toBeCloseTo(16 / 9);
});

const playerInfo: SummalyResult = {
	url: 'https://www.youtube.com/watch?v=example',
	title: 'Responsive video',
	icon: null,
	description: null,
	thumbnail: null,
	thumbnailStyle: null,
	sitename: 'YouTube',
	activityPub: null,
	fediverseCreator: null,
	player: {
		url: 'https://www.youtube.com/embed/example?start=30',
		width: 640,
		height: 360,
		allow: ['autoplay', 'encrypted-media', 'fullscreen', 'picture-in-picture'],
	},
};

function renderPlayer() {
	const createElement = document.createElement.bind(document);
	vi.spyOn(document, 'createElement').mockImplementation((tagName, options) => {
		const element = createElement(tagName, options);
		// Keep the actual iframe and its attributes without loading remote media.
		if (tagName === 'iframe') element.setAttribute('srcdoc', '');
		return element;
	});
	const view = render(MkYouTubePlayer, {
		props: { urlOrSummalyResult: playerInfo },
		global: { directives: { tooltip: {} }, stubs: { transition: false, MkLoading: true, MkError: true } },
	});
	return {
		...view,
		panel: view.container.querySelector('._shadow')!.parentElement!,
		iframe: view.container.querySelector('iframe')!,
	};
}

async function resizeViewport(width: number, height: number) {
	vi.stubGlobal('innerWidth', width);
	vi.stubGlobal('innerHeight', height);
	await fireEvent.resize(window);
}

test('keeps the same player iframe and playback permissions when entering and leaving the mobile dialog', async () => {
	const view = renderPlayer();
	const originalSrc = view.iframe.getAttribute('src');
	expect(new URL(originalSrc!).searchParams.get('start')).toBe('30');
	expect(new URL(originalSrc!).searchParams.get('autoplay')).toBe('1');
	await fireEvent.load(view.iframe);
	// Reinserting an iframe ancestor reloads its browsing context even when the node and src stay unchanged.
	const insertBefore = vi.spyOn(Node.prototype, 'insertBefore');
	const originalDocument = view.iframe.contentDocument;
	const setSrc = vi.spyOn(view.iframe, 'src', 'set');
	expect(originalDocument).not.toBeNull();

	for (const [width, height] of [[550, 640], [501, 640], [500, 640], [499, 640], [360, 640], [640, 360], [1200, 900], [360, 640], [1200, 900]]) {
		insertBefore.mockClear();
		await resizeViewport(width, height);
		expect(insertBefore.mock.calls.some(([node]) => node.contains(view.iframe))).toBe(false);
		expect(view.container.querySelector('iframe')).toBe(view.iframe);
		expect(view.iframe.contentDocument).toBe(originalDocument);
		expect(setSrc).not.toHaveBeenCalled();
		expect(view.iframe.getAttribute('src')).toBe(originalSrc);
		expect(view.iframe.getAttribute('allow')).toBe(playerInfo.player.allow.join('; '));
		expect(view.iframe.hasAttribute('allowfullscreen')).toBe(true);
		expect(view.iframe.style.opacity).toBe('1');
		expect(view.panel.getAttribute('aria-modal')).toBe(width <= 500 ? 'true' : null);
		expectInsideViewport(view.panel);
		expect(view.panel.offsetWidth / (view.panel.offsetHeight - 39)).toBeCloseTo(16 / 9);
		expect(view.emitted().closed).toBeUndefined();
	}
});

test('drags the mobile player by touch without reloading it and keeps its position within the viewport', async () => {
	await resizeViewport(360, 640);
	const view = renderPlayer();
	const originalDocument = view.iframe.contentDocument;
	const title = view.getByTestId('window-title');
	const start = view.panel.getBoundingClientRect();
	await fireEvent.pointerDown(title, { clientX: 80, clientY: start.top + 20, pointerId: 1, pointerType: 'touch', button: 0 });
	await fireEvent.pointerMove(window, { clientX: 92, clientY: start.top + 100, pointerId: 1, pointerType: 'touch' });
	await fireEvent.pointerUp(window, { pointerId: 1, pointerType: 'touch' });
	expect(view.panel.getBoundingClientRect().left).toBe(start.left + 12);
	expect(view.panel.getBoundingClientRect().top).toBe(start.top + 80);
	await resizeViewport(360, 600);
	expect(view.panel.getBoundingClientRect().top).toBe(start.top + 80);
	await fireEvent.pointerDown(title, { clientX: 92, clientY: start.top + 100, pointerId: 2, pointerType: 'touch', button: 0 });
	await fireEvent.pointerMove(window, { clientX: -1000, clientY: -1000, pointerId: 2, pointerType: 'touch' });
	await fireEvent.pointerUp(window, { pointerId: 2, pointerType: 'touch' });
	expect(view.panel.style.left).toBe('0px');
	expect(view.panel.style.top).toBe('0px');
	expect(view.panel.getAttribute('aria-modal')).toBe('true');
	expect(view.iframe.contentDocument).toBe(originalDocument);
	expectInsideViewport(view.panel);
	expect(view.emitted().closed).toBeUndefined();
});

test('keeps a smartphone player in the dialog while rotating to a wide landscape viewport', async () => {
	mocks.deviceKind = 'smartphone';
	await resizeViewport(360, 640);
	const view = renderPlayer();
	await resizeViewport(800, 360);
	expect(view.getByRole('dialog', { name: playerInfo.title! })).toBe(view.panel);
	expect(view.getByTestId('window-backdrop')).toBeTruthy();
	expect(view.queryByRole('button', { name: i18n.ts.windowMinimize })).toBeNull();
	expect(view.queryByRole('button', { name: i18n.ts.windowMaximize })).toBeNull();
	expect(view.container.querySelector('iframe')).toBe(view.iframe);
	expectInsideViewport(view.panel);
	expect(view.emitted().closed).toBeUndefined();
});

test.each(['minimized', 'maximized'])('restores a %s player when entering the mobile dialog without replacing its iframe', async state => {
	const view = renderPlayer();
	await fireEvent.click(view.getByRole('button', { name: state === 'minimized' ? i18n.ts.windowMinimize : i18n.ts.windowMaximize }));
	await resizeViewport(360, 640);
	expect(view.getByRole('dialog', { name: playerInfo.title! })).toBe(view.panel);
	expect(view.container.querySelector('iframe')).toBe(view.iframe);
	expect(view.panel.offsetHeight).toBeGreaterThan(39);
	expectInsideViewport(view.panel);
	expect(view.emitted().closed).toBeUndefined();
});

test.each(['button', 'Escape', 'backdrop'])('closes the mobile player once via %s and releases the background focus trap', async method => {
	await resizeViewport(360, 640);
	const pageButton = document.createElement('button');
	document.body.append(pageButton);
	pageButton.focus();
	try {
		const view = renderPlayer();
		expect(pageButton.inert).toBe(true);
		if (method === 'button') await fireEvent.click(view.getByRole('button', { name: i18n.ts.close }));
		else if (method === 'Escape') await fireEvent.keyDown(view.panel, { key: 'Escape' });
		else await fireEvent.click(view.getByTestId('window-backdrop'));
		await waitFor(() => expect(view.emitted().closed).toHaveLength(1));
		expect(view.container.querySelector('iframe')).toBeNull();
		expect(pageButton.inert).toBe(false);
		expect(document.activeElement).toBe(pageButton);
	} finally {
		pageButton.remove();
	}
});

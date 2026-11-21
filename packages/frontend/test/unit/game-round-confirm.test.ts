/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { cleanup, fireEvent, render, waitFor } from '@testing-library/vue';
import type { Component } from 'vue';
import { confirmRound } from '@/pages/games/confirm-round.js';

const mocks = vi.hoisted(() => ({ popup: vi.fn() }));
vi.mock('@/os.js', () => ({ popupAsyncWithDialog: mocks.popup }));
vi.mock('@/components/MkModal.vue', async () => {
	const { defineComponent, h, nextTick, onMounted } = await import('vue');
	return { default: defineComponent({
		emits: ['click', 'esc', 'opened', 'closed'],
		setup(_props, { slots, emit, expose }) {
			expose({ close: () => emit('closed') });
			onMounted(() => { void nextTick(() => emit('opened')); });
			return () => h('section', [
				slots.default?.(),
				h('button', { onClick: () => emit('click') }, 'Backdrop'),
				h('button', { onClick: () => emit('esc') }, 'Escape'),
			]);
		},
	}) };
});

const options = {
	title: 'Finish this round?',
	description: 'Your current score will be recorded.',
	confirmText: 'End round',
	cancelText: 'Keep playing',
	accent: 'bubble' as const,
};

type DialogEvents = { done: (confirmed: boolean) => void; closed: () => void };
let view: ReturnType<typeof render> | undefined;
let events: DialogEvents;
let dispose = vi.fn<() => void>();

beforeEach(() => {
	vi.clearAllMocks();
	view = undefined;
	dispose = vi.fn(() => view?.unmount());
	mocks.popup.mockImplementation(async (component: Promise<Component>, props: typeof options, handlers: DialogEvents) => {
		events = handlers;
		view = render(await component, { props: { ...props, onDone: handlers.done, onClosed: handlers.closed } });
		return { dispose };
	});
});
afterEach(cleanup);

describe('game round confirmation', () => {
	test.each(['Keep playing', 'Backdrop', 'Escape'])('%s never ends a round, including late confirmation events', async action => {
		const endRound = vi.fn();
		const confirmation = confirmRound(options).then(confirmed => { if (confirmed) endRound(); return confirmed; });
		await waitFor(() => expect(view).toBeDefined());
		expect(view!.getByRole('alertdialog').getAttribute('aria-describedby')).toBeTruthy();
		await waitFor(() => expect(document.activeElement).toBe(view!.getByRole('button', { name: 'Keep playing' })));
		await fireEvent.click(view!.getByRole('button', { name: action }));
		events.done(true);
		await expect(confirmation).resolves.toBe(false);
		expect(endRound).not.toHaveBeenCalled();
		expect(dispose).toHaveBeenCalledOnce();
	});

	test('only the explicit end button confirms, and the result is emitted once', async () => {
		const endRound = vi.fn();
		const confirmation = confirmRound(options).then(confirmed => { if (confirmed) endRound(); return confirmed; });
		await waitFor(() => expect(view).toBeDefined());
		await fireEvent.click(view!.getByRole('button', { name: 'End round' }));
		events.done(true);
		events.closed();
		await expect(confirmation).resolves.toBe(true);
		expect(endRound).toHaveBeenCalledOnce();
	});

	test('unmounting an unanswered dialog cancels instead of leaving a pending confirmation', async () => {
		const confirmation = confirmRound(options);
		await waitFor(() => expect(view).toBeDefined());
		view!.unmount();
		await expect(confirmation).resolves.toBe(false);
	});

	test('aborting an open dialog cancels and ignores stale confirmation events', async () => {
		const controller = new AbortController();
		const confirmation = confirmRound({ ...options, accent: 'reversi', signal: controller.signal });
		await waitFor(() => expect(view).toBeDefined());
		controller.abort();
		events.done(true);
		await expect(confirmation).resolves.toBe(false);
		expect(dispose).toHaveBeenCalledOnce();
	});

	test('aborting during lazy loading disposes a late popup and never confirms', async () => {
		const loading = Promise.withResolvers<{ dispose: () => void }>();
		mocks.popup.mockImplementationOnce((_component: Promise<Component>, _props: typeof options, handlers: DialogEvents) => {
			events = handlers;
			return loading.promise;
		});
		const controller = new AbortController();
		const confirmation = confirmRound({ ...options, signal: controller.signal });
		controller.abort();
		await expect(confirmation).resolves.toBe(false);
		loading.resolve({ dispose });
		await waitFor(() => expect(dispose).toHaveBeenCalledOnce());
		events.done(true);
		await expect(confirmation).resolves.toBe(false);
	});

	test('a previously aborted request never opens a popup', async () => {
		const controller = new AbortController();
		controller.abort();
		await expect(confirmRound({ ...options, signal: controller.signal })).resolves.toBe(false);
		expect(mocks.popup).not.toHaveBeenCalled();
	});

	test('a component loading failure cancels the request safely', async () => {
		mocks.popup.mockRejectedValueOnce(new Error('Could not load the dialog'));
		await expect(confirmRound(options)).resolves.toBe(false);
	});
});

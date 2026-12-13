/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { afterEach, describe, expect, test, vi } from 'vitest';
import { cleanup, fireEvent, render, waitFor } from '@testing-library/vue';
import { defineComponent, h, nextTick, onUnmounted, ref } from 'vue';
import { preferState } from '../setup.unit.js';
import MkModal from '@/components/MkModal.vue';
import MkModalWindow from '@/components/MkModalWindow.vue';
import MkLoading from '@/components/global/MkLoading.vue';

vi.mock('@/os.js', () => ({ claimZIndex: () => 3000000 }));
vi.mock('@/utility/device-kind.js', () => ({ deviceKind: 'desktop', DEFAULT_DEVICE_KIND: 'desktop' }));
vi.mock('@/components/MkButton.vue', () => ({ default: {} }));
vi.mock('@/utility/touch.js', () => ({ isTouchUsing: false }));
vi.mock('@/utility/popup-history.js', () => ({ setPopupHistoryDismissal: vi.fn(), syncPopupHistory: vi.fn() }));

const originalAnimation = preferState.animation;
afterEach(() => {
	cleanup();
	preferState.animation = originalAnimation;
});

function renderDialog({ loading = false, locked = false } = {}) {
	preferState.animation = true;
	const pending = ref(loading);
	const open = ref(true);
	const dialog = ref<InstanceType<typeof MkModalWindow> | null>(null);
	const events: string[] = [];
	const row = defineComponent({
		setup() {
			onUnmounted(() => events.push('unmounted'));
			return () => h('p', 'List row');
		},
	});
	const view = render(defineComponent({
		setup: () => () => open.value ? h(MkModalWindow, {
			ref: dialog,
			loading: pending.value,
			closeButtonDisabled: locked,
			closeOnBackdrop: !locked,
			onOpening: () => events.push('opening'),
			onOpened: () => events.push('opened'),
			onClosed: () => {
				events.push('closed');
				open.value = false;
			},
		}, { header: () => 'People', default: () => h(row) }) : null,
	}), { global: { components: { MkLoading }, stubs: { transition: false } } });
	return { view, pending, events, close: () => dialog.value?.close() };
}

describe('modal window lifecycle', () => {
	test('a reused modal restores its anchor and releases background focus between openings', async () => {
		const first = document.createElement('button');
		const second = document.createElement('button');
		first.style.pointerEvents = 'auto';
		document.body.append(first, second);
		try {
			const view = render(MkModal, {
				props: { manualShowing: false, anchorElement: first, instant: true },
				slots: { default: () => h('span', 'Picker') },
			});
			const panel = view.getByText('Picker');
			expect(first.style.pointerEvents).toBe('auto');

			await view.rerender({ manualShowing: true, anchorElement: first });
			expect(first.style.pointerEvents).toBe('none');
			expect(second.inert).toBe(true);

			await view.rerender({ manualShowing: false, anchorElement: first });
			expect(first.style.pointerEvents).toBe('auto');
			expect(second.inert).toBe(false);

			await view.rerender({ manualShowing: true, anchorElement: second });
			expect(second.style.pointerEvents).toBe('none');
			expect(view.getByText('Picker')).toBe(panel);
			view.unmount();
			expect(second.style.pointerEvents).toBe('');
			expect(first.inert).toBe(false);
		} finally {
			first.remove();
			second.remove();
		}
	});

	test('places the title before the close button in the shared header', () => {
		const { view } = renderDialog();
		const title = view.getByTestId('modal-window-title');
		const close = view.getByTestId('modal-window-close');
		expect(title.parentElement?.firstElementChild).toBe(title);
		expect(title.parentElement?.lastElementChild).toBe(close);
	});

	test('leaves height to its content', async () => {
		const { view } = renderDialog();
		await nextTick();
		const surface = view.getByRole('dialog', { name: 'People' });
		expect(surface.style.height).toBe('');
		expect(surface.style.minHeight).toBe('');
		expect(surface.style.maxHeight).toBe('');
	});

	test('opens while loading, keeps the same content, and leaves before the host unmounts it', async () => {
		const { view, pending, events, close } = renderDialog({ loading: true });
		await nextTick();
		const surface = view.getByRole('dialog', { name: 'People' });
		const row = view.getByText('List row');
		expect(surface.getAttribute('aria-busy')).toBe('true');
		expect(row.closest('[inert], [aria-hidden="true"]')).toBeNull();
		expect(surface.querySelector('[data-loading-visible]')).toBeNull();
		await waitFor(() => expect(events).toEqual(['opening', 'opened']));
		pending.value = false;
		await nextTick();
		expect(surface.hasAttribute('aria-busy')).toBe(false);
		expect(view.getByRole('dialog', { name: 'People' })).toBe(surface);
		expect(view.getByText('List row')).toBe(row);
		await fireEvent.click(view.getByTestId('modal-window-close'));
		close();
		expect(view.getByRole('dialog', { name: 'People' })).toBe(surface);
		expect(view.getByText('List row')).toBe(row);
		expect(events).toEqual(['opening', 'opened']);
		await waitFor(() => expect(events).toEqual(['opening', 'opened', 'closed', 'unmounted']));
		expect(view.queryByText('List row')).toBeNull();
	});

	test('a locked window ignores its close button, backdrop and Escape', async () => {
		const { view, events } = renderDialog({ locked: true });
		await waitFor(() => expect(events).toContain('opened'));
		const button = view.getByTestId('modal-window-close') as HTMLButtonElement;
		expect(button.disabled).toBe(true);
		await fireEvent.click(button);
		await fireEvent.click(view.getByTestId('bg'));
		await fireEvent.keyDown(document, { key: 'Escape' });
		expect(view.getByRole('dialog', { name: 'People' })).toBeTruthy();
		expect(events).toEqual(['opening', 'opened']);
	});
});

/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { cleanup, fireEvent, render, waitFor } from '@testing-library/vue';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { ref } from 'vue';
import { MFM_TAGS } from '@@/js/const.js';
import MkMfmFunctionPicker from '@/components/MkMfmFunctionPicker.vue';
import { i18n } from '@/i18n.js';
import { mfmFunctionPicker } from '@/utility/mfm-function-picker.js';

const mocks = vi.hoisted(() => ({ popup: vi.fn(), dispose: vi.fn(), close: vi.fn(), finishClose: () => {} }));
vi.mock('@/os.js', () => ({ popup: mocks.popup }));
vi.mock('@/components/MkModal.vue', async () => {
	const { defineComponent, h, nextTick, onMounted } = await import('vue');
	return { default: defineComponent({
		emits: ['closed', 'opened', 'click', 'esc'],
		setup(_props, { slots, expose, emit }) {
			expose({ close: () => {
				mocks.close();
				mocks.finishClose = () => emit('closed');
			} });
			onMounted(() => nextTick(() => emit('opened')));
			return () => h('div', slots.default?.({ maxHeight: 400 }));
		},
	}) };
});

beforeEach(() => {
	vi.clearAllMocks();
	mocks.popup.mockReturnValue({ dispose: mocks.dispose });
	mocks.finishClose = () => {};
	vi.spyOn(HTMLElement.prototype, 'scrollIntoView').mockImplementation(() => {});
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

test('the picker preserves insertion callbacks and disposes the popup', async () => {
	const chosen = vi.fn();
	const closed = vi.fn();
	const closeRequested = ref(false);
	mfmFunctionPicker(null, chosen, closed, closeRequested);
	const [component, props, events] = mocks.popup.mock.lastCall!;
	expect(await component.__asyncLoader()).toBe(MkMfmFunctionPicker);
	expect(props.closeRequested).toBe(closeRequested);
	events.choose('rainbow');
	events.closed();
	expect(chosen).toHaveBeenCalledExactlyOnceWith('rainbow');
	expect(mocks.dispose).toHaveBeenCalledOnce();
	expect(closed).toHaveBeenCalledOnce();
});

test('an inactive owner does not open a picker', () => {
	const closed = vi.fn();
	mfmFunctionPicker(null, vi.fn(), closed, ref(true));
	expect(mocks.popup).not.toHaveBeenCalled();
	expect(closed).toHaveBeenCalledOnce();
});

test('opens directly on the list and lets the keyboard reach either end', async () => {
	const view = render(MkMfmFunctionPicker);
	const list = view.getByRole('listbox', { name: i18n.ts.addMfmFunction });
	expect(view.getByRole('dialog', { name: i18n.ts.addMfmFunction })).toBeTruthy();
	expect(view.queryByText(i18n.ts.addMfmFunction)).toBeNull();
	expect(view.getAllByRole('button')).toEqual([view.getByRole('button', { name: i18n.ts.close })]);
	expect(view.container.querySelector('input')).toBeNull();
	expect(view.getAllByRole('option').map(option => option.textContent)).toEqual(MFM_TAGS.map(tag => i18n.ts._mfm._functions[tag as keyof typeof i18n.ts._mfm._functions]));
	await waitFor(() => expect(document.activeElement).toBe(list));
	expect(list.getAttribute('aria-activedescendant')).toBe(view.getByRole('option', { selected: true }).id);
	await fireEvent.keyDown(list, { key: 'ArrowUp' });
	expect(view.getByRole('option', { selected: true }).textContent).toBe(i18n.ts._mfm._functions.unixtime);
	await fireEvent.keyDown(list, { key: 'Home' });
	expect(view.getByRole('option', { selected: true }).textContent).toBe(i18n.ts._mfm._functions.tada);
	await fireEvent.keyDown(list, { key: 'End' });
	await fireEvent.keyDown(list, { key: ' ' });
	expect(view.emitted().choose).toBeUndefined();
	mocks.finishClose();
	expect(view.emitted().choose).toEqual([['unixtime']]);
});

test('clicking the font option inserts a supported font parameter', async () => {
	const view = render(MkMfmFunctionPicker);
	await fireEvent.click(view.getByRole('option', { name: i18n.ts._mfm._functions.font }));
	mocks.finishClose();
	expect(view.emitted().choose).toEqual([['font.serif']]);
});

test('the screen reader close action dismisses without inserting a function', async () => {
	const view = render(MkMfmFunctionPicker);
	await fireEvent.click(view.getByRole('button', { name: i18n.ts.close }));
	mocks.finishClose();
	expect(view.emitted().choose).toBeUndefined();
	expect(view.emitted().closed).toHaveLength(1);
});

test('keyboard selection preserves function names and IME confirmation does not insert', async () => {
	const view = render(MkMfmFunctionPicker);
	const list = view.getByRole('listbox');
	await fireEvent.keyDown(list, { key: 'Enter', isComposing: true });
	expect(mocks.close).not.toHaveBeenCalled();
	await fireEvent.keyDown(list, { key: 'ArrowDown' });
	expect(view.getAllByRole('option')[1].getAttribute('aria-selected')).toBe('true');
	await fireEvent.keyDown(list, { key: 'Enter' });
	mocks.finishClose();
	expect(view.emitted().choose).toEqual([['jelly']]);
});

test('owner closure cancels a pending choice and Escape dismisses without inserting', async () => {
	const view = render(MkMfmFunctionPicker);
	await fireEvent.click(view.getAllByRole('option')[0]);
	await view.rerender({ closeRequested: true });
	mocks.finishClose();
	expect(view.emitted().choose).toBeUndefined();
	view.unmount();
	const next = render(MkMfmFunctionPicker);
	await fireEvent.keyDown(next.getByRole('listbox'), { key: 'Escape' });
	mocks.finishClose();
	expect(next.emitted().choose).toBeUndefined();
	expect(next.emitted().closed).toHaveLength(1);
});

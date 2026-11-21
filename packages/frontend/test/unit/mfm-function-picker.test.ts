/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { cleanup, fireEvent, render, waitFor } from '@testing-library/vue';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { nextTick, ref } from 'vue';
import MkMfmFunctionPicker from '@/components/MkMfmFunctionPicker.vue';
import { i18n } from '@/i18n.js';
import { mfmFunctionPicker } from '@/utility/mfm-function-picker.js';

const mocks = vi.hoisted(() => ({ popup: vi.fn(), dispose: vi.fn(), close: vi.fn(), finishClose: () => {} }));
vi.mock('@/os.js', () => ({ popup: mocks.popup }));
vi.mock('@/store.js', async () => {
	const { ref } = await import('vue');
	return { store: { r: { darkMode: ref(false) } } };
});
vi.mock('@/utility/external-link.js', () => ({ confirmExternalLink: vi.fn() }));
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

test('all functions are available and text search selects the first localized match', async () => {
	const view = render(MkMfmFunctionPicker);
	const input = view.getByRole('combobox');
	await nextTick();
	expect(view.getAllByRole('option')).toHaveLength(23);
	expect(view.getAllByRole('option')[0].getAttribute('aria-selected')).toBe('true');
	await waitFor(() => expect(document.activeElement).toBe(view.getByRole('dialog')));
	await fireEvent.update(input, i18n.ts._mfm._functions.rainbow);
	expect(view.getAllByRole('option')).toHaveLength(1);
	await fireEvent.keyDown(input, { key: 'Enter' });
	expect(view.emitted().choose).toBeUndefined();
	mocks.finishClose();
	expect(view.emitted().choose).toEqual([['rainbow']]);
});

test('the font option inserts a supported font parameter and blur stays in the menu', async () => {
	const view = render(MkMfmFunctionPicker);
	const input = view.getByRole('combobox');
	await fireEvent.update(input, 'blur');
	expect(view.getAllByRole('option')).toHaveLength(1);
	expect(view.getByRole('option', { name: i18n.ts._mfm._functions.blur })).toBeTruthy();
	await fireEvent.update(input, i18n.ts._mfm._functions.font);
	expect(view.getAllByRole('option')).toHaveLength(1);
	expect(view.getByRole('option', { name: i18n.ts._mfm._functions.font })).toBeTruthy();
	await fireEvent.keyDown(input, { key: 'Enter' });
	mocks.finishClose();
	expect(view.emitted().choose).toEqual([['font.serif']]);
});

test('help explains ruby syntax and returns to the preserved search without inserting', async () => {
	const view = render(MkMfmFunctionPicker);
	const input = view.getByRole('combobox');
	await fireEvent.update(input, 'ruby');
	await fireEvent.compositionStart(input);
	await fireEvent.click(view.getByRole('button', { name: i18n.ts.help }));
	await waitFor(() => expect(view.getByRole('heading', { name: '文字效果使用说明' })).toBeTruthy());
	expect(view.queryByRole('combobox')).toBeNull();
	expect(view.container.querySelector('pre code')?.textContent).toContain('$[ruby 汉字 hànzì]');
	const back = view.getByRole('button', { name: i18n.ts.goBack });
	expect(document.activeElement).toBe(back);
	expect(mocks.close).not.toHaveBeenCalled();
	expect(view.emitted().choose).toBeUndefined();
	await fireEvent.click(back);
	const restoredInput = view.getByRole('combobox');
	expect((restoredInput as HTMLInputElement).value).toBe('ruby');
	expect(document.activeElement).toBe(restoredInput);
	expect(view.getAllByRole('option')).toHaveLength(1);
	await fireEvent.keyDown(restoredInput, { key: 'Enter' });
	mocks.finishClose();
	expect(view.emitted().choose).toEqual([['ruby']]);
});

test('closing help dismisses the picker without inserting a function', async () => {
	const view = render(MkMfmFunctionPicker);
	await fireEvent.click(view.getByRole('button', { name: i18n.ts.help }));
	await fireEvent.click(view.getByRole('button', { name: i18n.ts.close }));
	expect(mocks.close).toHaveBeenCalledOnce();
	mocks.finishClose();
	expect(view.emitted().choose).toBeUndefined();
	expect(view.emitted().closed).toHaveLength(1);
});

test('keyboard selection preserves function names and IME confirmation does not insert', async () => {
	const view = render(MkMfmFunctionPicker);
	const input = view.getByRole('combobox');
	await fireEvent.compositionStart(input);
	await fireEvent.update(input, 'blur');
	await fireEvent.keyDown(input, { key: 'Enter', isComposing: true });
	expect(mocks.close).not.toHaveBeenCalled();
	await fireEvent.compositionEnd(input);
	await fireEvent.update(input, '');
	await fireEvent.keyDown(input, { key: 'ArrowDown' });
	expect(view.getAllByRole('option')[1].getAttribute('aria-selected')).toBe('true');
	await fireEvent.keyDown(input, { key: 'Enter' });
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
	await fireEvent.keyDown(next.getByRole('combobox'), { key: 'Escape' });
	mocks.finishClose();
	expect(next.emitted().choose).toBeUndefined();
	expect(next.emitted().closed).toHaveLength(1);
});

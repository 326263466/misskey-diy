/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { cleanup, fireEvent, render } from '@testing-library/vue';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { defineComponent, h, nextTick, ref } from 'vue';
import MkTopicPicker from '@/components/MkTopicPicker.vue';
import MkPostFormTopics from '@/components/MkPostFormTopics.vue';
import { i18n } from '@/i18n.js';

const mocks = vi.hoisted(() => ({ search: vi.fn(), trends: vi.fn(), popup: vi.fn(), dispose: vi.fn(), close: vi.fn(), deferClose: false, finishClose: () => {} }));
vi.mock('@/utility/topic-picker.js', async importOriginal => ({ ...await importOriginal<typeof import('@/utility/topic-picker.js')>(), searchTopics: mocks.search, readTopicTrends: mocks.trends }));
vi.mock('@/utility/misskey-api.js', () => ({ misskeyApi: vi.fn() }));
vi.mock('@/os.js', () => ({ popup: mocks.popup }));
vi.mock('@/components/MkModal.vue', async () => {
	const { defineComponent, h } = await import('vue');
	return { default: defineComponent({
		emits: ['closed', 'opened', 'click', 'esc'],
		setup(_props, { slots, expose, emit }) {
			expose({ close: () => {
				mocks.close();
				if (mocks.deferClose) mocks.finishClose = () => emit('closed');
				else emit('closed');
			} });
			return () => h('div', slots.default?.({ type: 'popup', maxHeight: 400 }));
		},
	}) };
});

function deferred<T>(): { promise: Promise<T>; resolve: (value: T) => void } {
	let resolve!: (value: T) => void;
	const promise = new Promise<T>(done => { resolve = done; });
	return { promise, resolve };
}

async function settle(): Promise<void> { await Promise.resolve(); await nextTick(); }

describe('topic picker interactions', () => {
	beforeEach(() => {
		vi.useFakeTimers();
		vi.resetAllMocks();
		mocks.deferClose = false;
		mocks.finishClose = () => {};
		mocks.search.mockResolvedValue([]);
		mocks.trends.mockResolvedValue([]);
		mocks.popup.mockReturnValue({ dispose: mocks.dispose });
		vi.spyOn(HTMLElement.prototype, 'scrollIntoView').mockImplementation(() => {});
	});
	afterEach(() => { cleanup(); vi.useRealTimers(); vi.restoreAllMocks(); });

	test('debounces valid input, suppresses IME queries and rejects invalid topic syntax', async () => {
		const view = render(MkTopicPicker);
		const input = view.getByRole('combobox');
		await settle();
		expect(mocks.search).toHaveBeenCalledWith('');
		await fireEvent.update(input, 'v');
		await vi.advanceTimersByTimeAsync(150);
		await fireEvent.update(input, 'vue');
		await vi.advanceTimersByTimeAsync(249);
		expect(mocks.search).toHaveBeenCalledTimes(1);
		await vi.advanceTimersByTimeAsync(1);
		expect(mocks.search).toHaveBeenLastCalledWith('vue');
		await fireEvent.compositionStart(input);
		await fireEvent.update(input, 'に');
		await vi.advanceTimersByTimeAsync(500);
		expect(mocks.search).toHaveBeenCalledTimes(2);
		await fireEvent.update(input, '日本');
		await fireEvent.compositionEnd(input);
		await vi.advanceTimersByTimeAsync(250);
		expect(mocks.search).toHaveBeenLastCalledWith('日本');
		await fireEvent.update(input, 'two words');
		await vi.advanceTimersByTimeAsync(500);
		expect(mocks.search).toHaveBeenCalledTimes(3);
		expect(view.getByText(i18n.ts._topics.invalid)).toBeTruthy();
	});

	test('ignores stale search responses and old completions after unmount', async () => {
		const old = deferred<string[]>();
		mocks.search.mockImplementation(query => query === 'a' ? old.promise : Promise.resolve(query === 'ab' ? ['about'] : []));
		const view = render(MkTopicPicker);
		const input = view.getByRole('combobox');
		await fireEvent.update(input, 'a');
		await vi.advanceTimersByTimeAsync(250);
		await fireEvent.update(input, 'ab');
		await vi.advanceTimersByTimeAsync(250);
		old.resolve(['ancient']);
		await settle();
		expect(view.queryByRole('option', { name: 'ancient' })).toBeNull();
		expect(view.getByRole('option', { name: 'about' })).toBeTruthy();
		const pending = deferred<string[]>();
		mocks.search.mockReturnValue(pending.promise);
		await fireEvent.update(input, 'unmount');
		await vi.advanceTimersByTimeAsync(250);
		view.unmount();
		pending.resolve(['unmounted']);
		await settle();
		expect(view.emitted().choose).toBeUndefined();
	});

	test('replaces the current topic by keyboard and closes before a second selection', async () => {
		mocks.search.mockResolvedValue(['Vue', 'Vue3']);
		const view = render(MkTopicPicker, { props: { selected: ['Vue'] } });
		const input = view.getByRole('combobox');
		await fireEvent.update(input, 'vue');
		await vi.advanceTimersByTimeAsync(250);
		await fireEvent.keyDown(input, { key: 'ArrowDown' });
		await fireEvent.keyDown(input, { key: 'ArrowDown' });
		await fireEvent.keyDown(input, { key: 'Enter' });
		expect(view.emitted().choose).toEqual([['Vue3']]);
		expect(view.emitted().remove).toBeUndefined();
		expect(mocks.close).toHaveBeenCalledOnce();
		await fireEvent.update(input, '自定义话题');
		await fireEvent.keyDown(input, { key: 'Enter' });
		expect(view.emitted().choose).toEqual([['Vue3']]);
	});

	test('supports a custom topic without waiting for a server', async () => {
		mocks.search.mockReturnValue(new Promise(() => {}));
		const view = render(MkTopicPicker);
		const input = view.getByRole('combobox');
		await fireEvent.update(input, '自定义话题');
		await fireEvent.keyDown(input, { key: 'Enter' });
		expect(view.emitted().choose).toEqual([['自定义话题']]);
		expect(mocks.close).toHaveBeenCalledOnce();
	});

	test('keeps results and selection stable until the closing animation finishes', async () => {
		mocks.deferClose = true;
		mocks.search.mockResolvedValue(['Vue', 'Rust']);
		const view = render(MkTopicPicker, { props: { selected: ['Vue'] } });
		await settle();
		await fireEvent.click(view.getByRole('option', { name: 'Rust' }));
		expect(view.emitted().choose).toBeUndefined();
		expect(view.emitted().closed).toBeUndefined();
		expect(view.getAllByRole('option')).toHaveLength(2);
		expect(view.getByRole('option', { name: 'Vue' }).getAttribute('aria-selected')).toBe('true');
		await fireEvent.click(view.getByRole('option', { name: 'Vue' }));
		expect(mocks.close).toHaveBeenCalledOnce();
		mocks.finishClose();
		expect(view.emitted().choose).toEqual([['Rust']]);
		expect(view.emitted().closed).toHaveLength(1);
	});

	test('shows the first ten unique trending topics in recommendation order', async () => {
		mocks.search.mockResolvedValue(['Vue', 'ＶＵＥ', 'Hot2', 'Hot3', 'Hot4', 'Hot5', 'Hot6', 'Hot7', 'Hot8', 'Hot9', 'Hot10', 'Hot11']);
		mocks.trends.mockResolvedValue([{ tag: 'Vue', chart: [3, 1, 0], usersCount: 3, totalUsersCount: 25 }]);
		const view = render(MkTopicPicker, { props: { selected: ['Outside'] } });
		await settle();
		expect(view.getAllByRole('option').map(option => option.getAttribute('aria-label'))).toEqual(['Vue', 'Hot2', 'Hot3', 'Hot4', 'Hot5', 'Hot6', 'Hot7', 'Hot8', 'Hot9', 'Hot10']);
		expect(view.getByRole('option', { name: 'Vue' }).textContent).toContain(i18n.tsx._topics.participants({ n: 25 }));
		expect(view.getByRole('option', { name: 'Vue' }).textContent).toContain(i18n.tsx._topics.recentPeak({ n: 3 }));
		expect(view.getByRole('option', { name: 'Hot2' }).textContent).not.toContain(i18n.tsx._topics.participants({ n: 0 }));
		expect(view.queryByRole('option', { name: 'Outside' })).toBeNull();
	});

	test('allows custom addition and retry after network errors', async () => {
		mocks.search.mockRejectedValue(new Error('offline'));
		const view = render(MkTopicPicker);
		const input = view.getByRole('combobox');
		await fireEvent.update(input, 'custom');
		await vi.advanceTimersByTimeAsync(250);
		expect(view.getByText(i18n.ts._topics.searchFailed, { exact: false })).toBeTruthy();
		mocks.search.mockResolvedValue(['customTopic']);
		await fireEvent.click(view.getByRole('button', { name: i18n.ts._topics.retry }));
		await vi.advanceTimersByTimeAsync(0);
		await settle();
		expect(view.getByRole('option', { name: 'customTopic' })).toBeTruthy();
		await fireEvent.keyDown(input, { key: 'Enter' });
		expect(view.emitted().choose).toEqual([['custom']]);
	});

	test('keeps a clicked current topic, uses an explicit cancel button, and guards disabled selection', async () => {
		mocks.search.mockResolvedValue(['Vue']);
		const view = render(MkTopicPicker, { props: { selected: ['Vue'] } });
		await settle();
		const current = view.getByRole('option', { name: 'Vue' });
		expect(current.getAttribute('aria-selected')).toBe('true');
		await fireEvent.click(current);
		expect(view.emitted().remove).toBeUndefined();
		expect(view.emitted().choose).toBeUndefined();
		expect(mocks.close).toHaveBeenCalledOnce();
		view.unmount();
		mocks.close.mockClear();
		mocks.search.mockResolvedValue([]);
		const cancelView = render(MkTopicPicker, { props: { selected: ['自定义话题', '旧话题'] } });
		const cancelInput = cancelView.getByRole('combobox');
		await fireEvent.update(cancelInput, 'other');
		await vi.advanceTimersByTimeAsync(250);
		expect(cancelView.queryByRole('option', { name: '自定义话题' })).toBeNull();
		const cancel = cancelView.getByRole('button', { name: i18n.tsx._topics.remove({ tag: '自定义话题' }) });
		cancel.focus();
		expect(document.activeElement).toBe(cancel);
		await fireEvent.keyDown(cancel, { key: 'Enter' });
		expect(cancelView.emitted().choose).toBeUndefined();
		await fireEvent.compositionStart(cancelInput);
		await fireEvent.click(cancel);
		expect(cancelView.emitted().remove).toBeUndefined();
		await fireEvent.compositionEnd(cancelInput);
		await fireEvent.click(cancel);
		expect(cancelView.emitted().remove).toEqual([['自定义话题']]);
		expect(cancelView.emitted().choose).toBeUndefined();
		expect(mocks.close).toHaveBeenCalledOnce();
		cancelView.unmount();
		mocks.close.mockClear();
		const disabledView = render(MkTopicPicker, { props: { selected: ['Vue'] } });
		const disabledInput = disabledView.getByRole('combobox');
		await fireEvent.update(disabledInput, 'custom');
		await disabledView.rerender({ disabled: true });
		await fireEvent.keyDown(disabledInput, { key: 'Enter' });
		await fireEvent.click(disabledView.getByRole('button', { name: i18n.tsx._topics.remove({ tag: 'Vue' }) }));
		expect(disabledView.emitted().choose).toBeUndefined();
		expect(disabledView.emitted().remove).toBeUndefined();
		expect(mocks.close).toHaveBeenCalledOnce();
	});

	test('wrapper replaces valid legacy topics, preserves invalid tokens, and allows explicit removal', async () => {
		const model = ref('  #Vue   plain  foo,bar  ');
		const enabled = ref(true);
		const component = ref<InstanceType<typeof MkPostFormTopics>>();
		const view = render(defineComponent({ setup: () => () => h(MkPostFormTopics, {
			ref: component, modelValue: model.value, enabled: enabled.value,
			'onUpdate:modelValue': value => { model.value = value; },
			'onUpdate:enabled': value => { enabled.value = value; },
		}) }));
		expect(model.value).toBe('  #Vue   plain  foo,bar  ');
		component.value!.open(document.createElement('button'));
		const events = mocks.popup.mock.calls[0][2];
		expect(model.value).toBe('  #Vue   plain  foo,bar  ');
		events.remove('ＶＵＥ');
		await settle();
		expect(model.value).toBe('plain foo,bar');
		events.closed();
		events.choose('late');
		events.remove('plain');
		expect(model.value).toBe('plain foo,bar');
		model.value = '#plain #old foo,bar';
		await settle();
		component.value!.open(document.createElement('button'));
		const replacement = mocks.popup.mock.calls[1][2];
		replacement.choose('second');
		await settle();
		expect(model.value).toBe('foo,bar #second');
		expect(enabled.value).toBe(true);
		expect(view.queryByRole('button', { name: i18n.tsx._topics.remove({ tag: 'old' }) })).toBeNull();
		replacement.remove('ＳＥＣＯＮＤ');
		await settle();
		expect(model.value).toBe('foo,bar');
		expect(enabled.value).toBe(true);
		replacement.closed();
		await fireEvent.click(view.getByRole('button', { name: i18n.tsx._topics.remove({ tag: 'foo,bar' }) }));
		expect(model.value).toBe('');
		expect(enabled.value).toBe(false);
	});

	test('keeps invalid legacy draft tokens visible and removable, and preserves keyboard focus', async () => {
		const model = ref('#Vue foo,bar');
		const enabled = ref(true);
		const empty = vi.fn();
		const view = render(defineComponent({ setup: () => () => h(MkPostFormTopics, {
			modelValue: model.value, enabled: enabled.value, onEmpty: empty,
			'onUpdate:modelValue': value => { model.value = value; },
			'onUpdate:enabled': value => { enabled.value = value; },
		}) }));
		expect(view.getByText('foo,bar')).toBeTruthy();
		const first = view.getByRole('button', { name: i18n.tsx._topics.remove({ tag: 'Vue' }) });
		first.focus();
		await fireEvent.click(first);
		expect(model.value).toBe('foo,bar');
		expect(enabled.value).toBe(true);
		const last = view.getByRole('button', { name: i18n.tsx._topics.remove({ tag: 'foo,bar' }) });
		expect(document.activeElement).toBe(last);
		await fireEvent.click(last);
		expect(model.value).toBe('');
		expect(enabled.value).toBe(false);
		expect(empty).toHaveBeenCalledOnce();
	});

	test('wrapper starts fresh for disabled saved tags and ignores late callbacks or disabled opening', async () => {
		const model = ref('#old');
		const enabled = ref(false);
		const disabled = ref(false);
		const component = ref<InstanceType<typeof MkPostFormTopics>>();
		const view = render(defineComponent({ setup: () => () => h(MkPostFormTopics, {
			ref: component, modelValue: model.value, enabled: enabled.value, disabled: disabled.value,
			'onUpdate:modelValue': value => { model.value = value; },
			'onUpdate:enabled': value => { enabled.value = value; },
		}) }));
		const target = document.createElement('button');
		component.value!.open(target);
		const props = mocks.popup.mock.calls[0][1];
		const events = mocks.popup.mock.calls[0][2];
		expect(props.selected.value).toEqual([]);
		events.choose('new');
		await settle();
		expect(model.value).toBe('#new');
		expect(enabled.value).toBe(true);
		events.closed();
		events.choose('late');
		events.remove('new');
		expect(model.value).toBe('#new');
		disabled.value = true;
		await settle();
		component.value!.open(target);
		expect(mocks.popup).toHaveBeenCalledOnce();
		view.unmount();
	});
});

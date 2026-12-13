/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { afterEach, expect, test, vi } from 'vitest';
import { cleanup, fireEvent, render } from '@testing-library/vue';
import type { SetupContext } from 'vue';
import MkPollEditorDialog from '@/components/MkPollEditorDialog.vue';
import type { PollEditorModelValue } from '@/components/MkPollEditor.vue';
import { i18n } from '@/i18n.js';

vi.mock('@/components/MkModalWindow.vue', () => ({
	default: {
		emits: ['close', 'closed'],
		setup(_props: unknown, { emit, expose }: SetupContext) {
			expose({ close: () => emit('closed') });
		},
		template: '<section><header><slot name="header"/><button type="button" @click="$emit(\'close\')">Close</button></header><slot/><footer><slot name="footer"/></footer></section>',
	},
}));
vi.mock('@/components/MkButton.vue', () => ({ default: { template: '<button type="button"><slot/></button>' } }));
vi.mock('@/components/MkSelect.vue', () => ({
	default: {
		props: ['modelValue', 'items'], emits: ['update:modelValue'],
		template: '<label><slot name="label"/><select :value="modelValue" @change="$emit(\'update:modelValue\', $event.target.value)"><option v-for="item in items" :value="item.value">{{ item.label }}</option></select></label>',
	},
}));
vi.mock('@/components/MkSwitch.vue', () => ({ default: { template: '<span><slot/></span>' } }));
vi.mock('@/components/MkDatePicker.vue', () => ({ default: { template: '<div/>' } }));
vi.mock('@/components/MkEmojiInputOverlay.vue', () => ({ default: { template: '<div/>' } }));
vi.mock('@/utility/autocomplete.js', () => ({ Autocomplete: vi.fn() }));

afterEach(() => {
	cleanup();
	vi.restoreAllMocks();
});

const poll = (overrides: Partial<PollEditorModelValue> = {}): PollEditorModelValue => ({ choices: ['A', 'B'], multiple: false, expiresAt: null, expiredAfter: null, ...overrides });
const choiceName = (n: number) => i18n.tsx._poll.choiceN({ n });

test('form submissions use the same validation before applying a poll', async () => {
	const view = render(MkPollEditorDialog, { props: { poll: null } });
	const form = view.container.querySelector('form')!;
	const apply = view.getByRole<HTMLButtonElement>('button', { name: i18n.ts.apply });
	expect(apply.form).toBe(form);
	await fireEvent.submit(form);
	expect(view.emitted('done')).toBeUndefined();
	expect(document.activeElement).toBe(view.getByRole('textbox', { name: choiceName(1) }));
	await fireEvent.update(view.getByRole('textbox', { name: choiceName(1) }), 'A');
	await fireEvent.update(view.getByRole('textbox', { name: choiceName(2) }), 'B');
	await fireEvent.submit(form);
	expect(view.emitted('done')).toEqual([[poll()]]);
});

test('blank poll stays actionable and validates fields only after apply; fixing inputs enables a normalized result', async () => {
	const view = render(MkPollEditorDialog, { props: { poll: null } });
	const apply = view.getByRole('button', { name: i18n.ts.apply }) as HTMLButtonElement;
	const first = view.getByRole('textbox', { name: choiceName(1) });
	const second = view.getByRole('textbox', { name: choiceName(2) });
	expect(apply.disabled).toBe(false);
	expect(view.queryByRole('alert')).toBeNull();
	expect(view.queryByRole('button', { name: i18n.ts.cancel })).toBeNull();
	await fireEvent.click(apply);
	expect(view.emitted('done')).toBeUndefined();
	expect(view.getAllByRole('alert')).toHaveLength(2);
	expect(first.getAttribute('aria-invalid')).toBe('true');
	const errorId = first.getAttribute('aria-describedby')?.split(' ').find(id => id.endsWith('-error'));
	expect(document.getElementById(errorId!)?.textContent).toBe(i18n.ts._poll.noOnlyOneChoice);
	expect(document.activeElement).toBe(first);
	await fireEvent.update(first, '  Tea ');
	expect(first.hasAttribute('aria-invalid')).toBe(false);
	expect(second.getAttribute('aria-invalid')).toBe('true');
	await fireEvent.update(second, ' Coffee  ');
	expect(view.queryByRole('alert')).toBeNull();
	await fireEvent.click(view.getByRole('button', { name: i18n.ts.add }));
	await fireEvent.click(apply);
	expect(view.emitted('done')).toEqual([[poll({ choices: ['Tea', 'Coffee'] })]]);
	expect(view.emitted('closed')).toHaveLength(1);
});

test('duplicate trimmed choices remain editable and cannot be applied until corrected', async () => {
	const view = render(MkPollEditorDialog, { props: { poll: poll({ choices: [' Tea', 'Tea '] }) } });
	await fireEvent.click(view.getByRole('button', { name: i18n.ts.apply }));
	expect(view.getAllByText(i18n.ts._poll.duplicateChoices)).toHaveLength(2);
	expect(view.emitted('done')).toBeUndefined();
	await fireEvent.update(view.getByRole('textbox', { name: choiceName(2) }), 'Coffee');
	expect(view.queryByRole('alert')).toBeNull();
	await fireEvent.click(view.getByRole('button', { name: i18n.ts.apply }));
	expect(view.emitted('done')).toEqual([[poll({ choices: ['Tea', 'Coffee'] })]]);
});

test('a choice exceeding 50 Unicode code points is identified at its own field', async () => {
	const view = render(MkPollEditorDialog, { props: { poll: poll({ choices: ['A', '😀'.repeat(51)] }) } });
	await fireEvent.click(view.getByRole('button', { name: i18n.ts.apply }));
	expect(view.getByRole('alert').textContent).toBe(i18n.ts._poll.choiceTooLong);
	expect(document.activeElement).toBe(view.getByRole('textbox', { name: choiceName(2) }));
	await fireEvent.update(view.getByRole('textbox', { name: choiceName(2) }), '😀'.repeat(50));
	await fireEvent.click(view.getByRole('button', { name: i18n.ts.apply }));
	expect(view.emitted('done')).toHaveLength(1);
});

test('removing all choices keeps the add action reachable after validation', async () => {
	const view = render(MkPollEditorDialog, { props: { poll: null } });
	await fireEvent.click(view.getByRole('button', { name: `${i18n.ts.remove} ${choiceName(1)}` }));
	await fireEvent.click(view.getByRole('button', { name: `${i18n.ts.remove} ${choiceName(1)}` }));
	await fireEvent.click(view.getByRole('button', { name: i18n.ts.apply }));
	expect(view.getByRole('alert').textContent).toBe(i18n.ts._poll.noOnlyOneChoice);
	expect(document.activeElement).toBe(view.getByRole('button', { name: i18n.ts.add }));
	expect(view.emitted('done')).toBeUndefined();
});

test('expired absolute deadlines are rechecked at each click and focus the deadline field', async () => {
	const now = Date.now();
	const clock = vi.spyOn(Date, 'now').mockReturnValue(now);
	const view = render(MkPollEditorDialog, { props: { poll: poll({ expiresAt: now + 120000 }) } });
	clock.mockReturnValue(now + 120001);
	await fireEvent.click(view.getByRole('button', { name: i18n.ts.apply }));
	expect(view.emitted('done')).toBeUndefined();
	expect(view.getAllByText(i18n.ts._poll.invalidExpiration)).toHaveLength(2);
	expect(document.activeElement).toBe(view.getByRole('textbox', { name: i18n.ts._poll.deadlineDate }));
	await fireEvent.update(view.getByRole('combobox', { name: i18n.ts._poll.expiration }), 'infinite');
	expect(view.queryByRole('alert')).toBeNull();
	await fireEvent.click(view.getByRole('button', { name: i18n.ts.apply }));
	expect(view.emitted('done')).toEqual([[poll()]]);
});

test('nonpositive duration is rejected and corrected duration is applied', async () => {
	const view = render(MkPollEditorDialog, { props: { poll: poll({ expiredAfter: 0 }) } });
	await fireEvent.click(view.getByRole('button', { name: i18n.ts.apply }));
	const duration = view.getByRole('spinbutton', { name: i18n.ts._poll.duration });
	expect(view.emitted('done')).toBeUndefined();
	expect(duration.getAttribute('aria-invalid')).toBe('true');
	expect(document.activeElement).toBe(duration);
	await fireEvent.update(duration, '60');
	expect(view.queryByRole('alert')).toBeNull();
	await fireEvent.click(view.getByRole('button', { name: i18n.ts.apply }));
	expect(view.emitted('done')).toEqual([[poll({ expiredAfter: 60000 })]]);
});

test('closing after a failed apply discards changes without emitting a poll', async () => {
	const view = render(MkPollEditorDialog, { props: { poll: null } });
	await fireEvent.click(view.getByRole('button', { name: i18n.ts.apply }));
	await fireEvent.click(view.getByRole('button', { name: 'Close' }));
	expect(view.emitted('done')).toBeUndefined();
	expect(view.emitted('closed')).toHaveLength(1);
});

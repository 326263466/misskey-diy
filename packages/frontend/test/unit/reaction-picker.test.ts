/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { expect, test, vi } from 'vitest';
import { reactionPicker } from '@/utility/reaction-picker.js';

const { popup } = vi.hoisted(() => ({ popup: vi.fn() }));
vi.mock('@/os.js', () => ({ popup }));
vi.mock('@/components/MkEmojiPickerDialog.vue', () => ({ default: {} }));

test('reuses the reaction panel, switches its target and only completes the active opening once', () => {
	const first = document.createElement('button');
	const second = document.createElement('button');
	const firstChosen = vi.fn();
	const firstClosed = vi.fn();
	const secondChosen = vi.fn();
	const secondClosed = vi.fn();

	reactionPicker.show(first, null, firstChosen, firstClosed);
	const [, props, events] = popup.mock.calls[0];
	expect(props.manualShowing.value).toBe(true);
	expect(props.anchorElement.value).toBe(first);

	reactionPicker.show(first, null);
	expect(props.manualShowing.value).toBe(false);
	events.done('ignored');
	expect(firstChosen).not.toHaveBeenCalled();

	reactionPicker.show(second, null, secondChosen, secondClosed);
	expect(firstClosed).toHaveBeenCalledTimes(1);
	expect(props.anchorElement.value).toBe(second);
	expect(props.manualShowing.value).toBe(true);
	events.closed();
	expect(secondClosed).not.toHaveBeenCalled();

	events.done('chosen');
	expect(secondChosen).toHaveBeenCalledWith('chosen');
	events.close();
	events.closed();
	events.closed();
	expect(secondClosed).toHaveBeenCalledTimes(1);
	expect(props.anchorElement.value).toBeNull();
	expect(popup).toHaveBeenCalledTimes(1);
});

/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { expect, test, vi } from 'vitest';
import { ref } from 'vue';
import { reactionPicker } from '@/utility/reaction-picker.js';
import { emojiPicker } from '@/utility/emoji-picker.js';
import { preferReactive } from '../setup.unit.js';

const { popup } = vi.hoisted(() => ({ popup: vi.fn() }));
vi.mock('@/os.js', () => ({ popup }));
vi.mock('@/components/MkEmojiPickerDialog.vue', () => ({ default: {} }));

test('reuses the reaction panel, switches its target and only completes the active opening once', () => {
	preferReactive.emojiPaletteForReaction = ref(null);
	preferReactive.emojiPalettes = ref([{ id: 'default', emojis: ['first'] }, { id: 'second', emojis: ['second'] }]);
	const first = document.createElement('button');
	const second = document.createElement('button');
	const firstChosen = vi.fn();
	const firstClosed = vi.fn();
	const secondChosen = vi.fn();
	const secondClosed = vi.fn();

	reactionPicker.show(first, null, firstChosen, firstClosed);
	const [, props, events] = popup.mock.calls[0];
	expect(props.pinnedEmojis.value).toEqual(['first']);
	preferReactive.emojiPaletteForReaction.value = 'second';
	expect(props.pinnedEmojis.value).toEqual(['second']);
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

test('reads emoji palettes on first use without startup initialization and reacts to edits', () => {
	popup.mockClear();
	popup.mockReturnValue({ dispose: vi.fn() });
	preferReactive.emojiPaletteForMain = ref(null);
	preferReactive.emojiPalettes = ref([{ id: 'default', emojis: ['first'] }]);
	emojiPicker.show(document.createElement('button'));
	const [, props] = popup.mock.calls[0];
	expect(props.pinnedEmojis.value).toEqual(['first']);
	preferReactive.emojiPalettes.value = [{ id: 'default', emojis: ['updated'] }];
	expect(props.pinnedEmojis.value).toEqual(['updated']);
	preferReactive.emojiPaletteForMain.value = 'removed';
	expect(props.pinnedEmojis.value).toEqual([]);
});

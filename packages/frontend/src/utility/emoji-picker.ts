/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { shallowRef, ref, watch } from 'vue';
import MkEmojiPickerDialog from '@/components/MkEmojiPickerDialog.vue';
import { popup } from '@/os.js';
import { prefer } from '@/preferences.js';

/** 打开表情选择器，点击模式选中后关闭，悬停模式允许连续选择。 */
class EmojiPicker {
	private emojisRef = ref<string[]>([]);
	private activePicker: { close: () => void } | null = null;

	constructor() {
		// nop
	}

	public init() {
		watch([prefer.r.emojiPaletteForMain, prefer.r.emojiPalettes], ([newId, newPalettes]) => {
			this.emojisRef.value = newId == null ? newPalettes[0].emojis : newPalettes.find(palette => palette.id === newId)?.emojis ?? [];
		}, {
			immediate: true,
		});
	}

	public show(
		anchorElement: HTMLElement,
		onChosen?: (emoji: string) => void,
		onClosed?: () => void,
		options: { hover?: boolean; compact?: boolean } = {},
	) {
		this.activePicker?.close();
		const anchorRef = shallowRef(anchorElement);
		const hover = ref(options.hover ?? false);
		const choseAndClose = ref(!hover.value);
		let dialog: InstanceType<typeof MkEmojiPickerDialog> | null = null;
		let closing = false;
		let disposed = false;
		let shouldFocus = false;
		const picker = {
			close: () => {
				closing = true;
				dialog?.close();
			},
			dispose: () => {
				if (disposed) return;
				disposed = true;
				if (this.activePicker === picker) this.activePicker = null;
				removePopup();
			},
			focus: () => {
				if (disposed || closing) return;
				shouldFocus = true;
				hover.value = false;
				choseAndClose.value = true;
				dialog?.focus();
			},
		};
		this.activePicker = picker;

		// defineAsyncComponentはiOS等でユーザーアクティベーションが失われてfocusが効かなくなるため使用不可
		const { dispose: removePopup } = popup(MkEmojiPickerDialog, {
			ref: instance => {
				dialog = instance as InstanceType<typeof MkEmojiPickerDialog> | null;
				if (closing) dialog?.close();
				else if (shouldFocus) dialog?.focus();
			},
			anchorElement: anchorRef,
			pinnedEmojis: this.emojisRef,
			asReactionPicker: false,
			hover,
			compact: options.compact,
			choseAndClose,
		}, {
			done: (emoji: string) => {
				if (!disposed && !closing) onChosen?.(emoji);
			},
			closed: () => {
				if (disposed) return;
				picker.dispose();
				onClosed?.();
			},
		});
		return picker;
	}
}

export const emojiPicker = new EmojiPicker();

/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import * as Misskey from 'misskey-js';
import { computed, shallowRef, ref } from 'vue';
import MkEmojiPickerDialog from '@/components/MkEmojiPickerDialog.vue';
import { isAdminPresentationAnchor } from '@/admin/context.js';
import { popup } from '@/os.js';
import { prefer } from '@/preferences.js';

class ReactionPicker {
	private reactionsRef = computed(() => {
		const paletteId = prefer.r.emojiPaletteForReaction.value;
		const palettes = prefer.r.emojiPalettes.value;
		return (paletteId == null ? palettes[0] : palettes.find(palette => palette.id === paletteId))?.emojis ?? [];
	});
	private anchorElement = shallowRef<HTMLElement | null>(null);
	private targetNote = shallowRef<Misskey.entities.Note | null>(null);
	private showing = ref(false);
	private registered = false;
	private onChosen?: (reaction: string) => void;
	private onClosed?: () => void;

	public show(
		anchorElement: HTMLElement | null,
		targetNote: Misskey.entities.Note | null,
		onChosen?: (reaction: string) => void,
		onClosed?: () => void,
	) {
		if (this.showing.value && this.anchorElement.value === anchorElement) {
			this.close();
			return;
		}

		const previousClosed = this.onClosed;
		this.anchorElement.value = anchorElement;
		this.targetNote.value = targetNote;
		this.onChosen = onChosen;
		this.onClosed = onClosed;
		this.showing.value = true;
		if (!this.registered) {
			this.registerPopup();
			this.registered = true;
		}
		previousClosed?.();
	}

	private close() {
		this.showing.value = false;
		this.onChosen = undefined;
	}

	private registerPopup() {
		// defineAsyncComponentはiOS等でユーザーアクティベーションが失われてfocusが効かなくなるため使用不可
		popup(MkEmojiPickerDialog, {
			admin: computed(() => isAdminPresentationAnchor(this.anchorElement.value)),
			anchorElement: this.anchorElement,
			pinnedEmojis: this.reactionsRef,
			asReactionPicker: true,
			targetNote: this.targetNote,
			manualShowing: this.showing,
		}, {
			done: reaction => {
				if (this.showing.value) this.onChosen?.(reaction);
			},
			close: () => this.close(),
			closed: () => {
				if (this.showing.value) return;
				const callback = this.onClosed;
				this.onClosed = undefined;
				this.anchorElement.value = null;
				this.targetNote.value = null;
				callback?.();
			},
		});
	}
}

export const reactionPicker = new ReactionPicker();

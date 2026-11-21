/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import type { Ref } from 'vue';
import { defineAsyncComponent } from 'vue';
import * as os from '@/os.js';

/**
 * MFMの装飾のリストを表示する
 */
export function mfmFunctionPicker(anchorElement: HTMLElement | EventTarget | null, onChosen: (tag: string) => void, onClosed?: () => void, closeRequested?: Readonly<Ref<boolean>>) {
	if (closeRequested?.value) {
		onClosed?.();
		return;
	}
	const { dispose } = os.popup(defineAsyncComponent(() => import('@/components/MkMfmFunctionPicker.vue')), {
		anchorElement: anchorElement instanceof HTMLElement ? anchorElement : null,
		closeRequested,
	}, {
		choose: onChosen,
		closed: () => {
			dispose();
			onClosed?.();
		},
	});
}


/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { createApp } from 'vue';
import { common } from './common.js';
import { emojiPicker } from '@/utility/emoji-picker.js';
import UiMinimum from '@/ui/minimum.vue';
import UiDocument from '@/ui/document.vue';
import { mainRouter } from '@/router.js';

export async function subBoot() {
	await common(async () => createApp(UiDocument, { shell: UiMinimum, router: mainRouter }));

	emojiPicker.init();
}

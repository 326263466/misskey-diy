/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import * as os from '@/os.js';
import { i18n } from '@/i18n.js';

/**
 * Clipboardに値をコピー(TODO: 文字列以外も対応)
 */
export async function copyToClipboard(input: string | null, options: { showToast?: boolean } = {}): Promise<boolean> {
	if (!input) return false;
	try {
		await navigator.clipboard.writeText(input);
		if (options.showToast !== false) os.success(i18n.ts.copiedToClipboard);
		return true;
	} catch {
		if (options.showToast !== false) os.toast(i18n.ts.somethingHappened, 'error');
		return false;
	}
}

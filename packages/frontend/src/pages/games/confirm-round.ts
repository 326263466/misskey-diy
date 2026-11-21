/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import * as os from '@/os.js';

export function confirmRound(options: {
	title: string;
	description: string;
	confirmText: string;
	cancelText: string;
	accent: 'bubble' | 'reversi';
	signal?: AbortSignal;
}): Promise<boolean> {
	const { signal, ...props } = options;
	if (signal?.aborted) return Promise.resolve(false);

	return new Promise(resolve => {
		let settled = false;
		let disposed = false;
		let popup: { dispose: () => void } | undefined;

		function settle(confirmed: boolean) {
			if (settled) return;
			settled = true;
			signal?.removeEventListener('abort', abort);
			resolve(confirmed && !signal?.aborted);
		}

		function dispose() {
			if (disposed) return;
			disposed = true;
			popup?.dispose();
		}

		function abort() {
			settle(false);
			dispose();
		}

		signal?.addEventListener('abort', abort, { once: true });
		void os.popupAsyncWithDialog(import('./round-confirm-dialog.vue').then(module => module.default), props, {
			done: settle,
			closed: () => {
				settle(false);
				dispose();
			},
		}, signal).then(instance => {
			popup = instance;
			if (disposed || signal?.aborted) instance.dispose();
		}).catch(() => {
			settle(false);
			dispose();
		});
	});
}

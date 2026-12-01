/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { defineAsyncComponent } from 'vue';
import type * as Misskey from 'misskey-js';
import * as os from '@/os.js';
import { mainRouter } from '@/router.js';

const FlashDialog = defineAsyncComponent(() => import('@/components/MkFlashDialog.vue'));

export function openFlash(flash: Misskey.entities.Flash | string, options: {
	returnFocusTo?: HTMLElement | null;
	onClosed?: () => void;
	onLoadError?: (error: unknown) => void;
	onLoaded?: (flash: Misskey.entities.Flash) => void;
	useHistory?: boolean;
} = {}): { dispose: () => void } {
	let disposed = false;
	const openedPath = mainRouter.getCurrentFullPath();
	const onRouteChange = ({ fullPath }: { fullPath: string }) => {
		if (fullPath !== openedPath) dispose();
	};
	const popup = os.popup(FlashDialog, {
		flashId: typeof flash === 'string' ? flash : flash.id,
		initialFlash: typeof flash === 'string' ? undefined : flash,
		returnFocusTo: options.returnFocusTo,
		useHistory: options.useHistory,
	}, {
		loadError: error => { if (!disposed) options.onLoadError?.(error); },
		loaded: value => { if (!disposed) options.onLoaded?.(value); },
		closed: () => {
			if (disposed) return;
			dispose();
			options.onClosed?.();
		},
	});
	// Subscribe before the async dialog loads, so navigation also cancels a
	// first opening while its component chunk is still being downloaded.
	mainRouter.addListener('change', onRouteChange);

	function dispose() {
		if (disposed) return;
		disposed = true;
		mainRouter.removeListener('change', onRouteChange);
		popup.dispose();
	}

	return { dispose };
}

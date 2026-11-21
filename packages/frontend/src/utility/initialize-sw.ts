/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { instanceName, lang } from '@@/js/config.js';

export async function initializeSw() {
	if (!('serviceWorker' in navigator)) return;

	try {
		const registration = await navigator.serviceWorker.register('/sw.js', {
			scope: '/',
			type: 'classic',
			updateViaCache: 'none',
		});
		void registration.update().catch(error => {
			console.warn('Service Worker update failed', error);
		});
		const readyRegistration = await navigator.serviceWorker.ready;
		readyRegistration.active?.postMessage({
			msg: 'initialize',
			lang,
			siteName: instanceName,
		});
	} catch (error) {
		console.warn('Service Worker initialization failed', error);
	}
}

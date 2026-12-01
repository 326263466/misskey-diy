/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { i18n } from '@/i18n.js';

export function getPasskeyLocalhostUrl(rpId: string | undefined, location: URL | Location, path: '/' | '/settings/security'): string | null {
	if (rpId !== 'localhost' || !['http:', 'https:'].includes(location.protocol)) return null;
	if (location.hostname !== '[::1]' && !/^127(?:\.\d{1,3}){3}$/.test(location.hostname)) return null;
	const url = new URL(location.origin);
	url.hostname = 'localhost';
	url.pathname = path;
	return url.href;
}

export function passkeyErrorMessage(error: unknown): string {
	switch (error instanceof Error ? error.name : null) {
		case 'SecurityError': return i18n.ts.passkeyOriginMismatch;
		case 'NotAllowedError':
		case 'AbortError': return i18n.ts.passkeyNotCompleted;
		default: return i18n.ts.passkeyVerificationFailed;
	}
}

/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { isPublicDocumentPath } from 'i18n/const';
import { url as instanceOrigin } from '@@/js/config.js';
import { tryParseUrl } from '@@/js/url.js';

export function isPublicDocumentLink(href: string): boolean {
	const reference = href.trim();
	if (!reference || /^[?#]/.test(reference)) return false;
	const destination = tryParseUrl(reference, window.document.baseURI);
	return destination != null &&
		(destination.origin === window.location.origin || destination.origin === instanceOrigin) &&
		isPublicDocumentPath(destination.pathname);
}

export function getPublishedDocumentUrl(configured: string | null | undefined, defaultPath: '/privacy-policy' | '/terms-of-service'): string | null {
	const reference = configured?.trim();
	if (!reference) return null;
	const destination = tryParseUrl(reference, instanceOrigin);
	if (!destination || !['https:', 'http:'].includes(destination.protocol)) return null;
	if ((destination.origin === instanceOrigin || destination.origin === window.location.origin) && destination.pathname.replace(/\/+$/, '') === defaultPath) return null;
	return destination.href;
}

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

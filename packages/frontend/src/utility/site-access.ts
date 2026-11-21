/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

export function requiresSiteLogin(fullPath: string, loggedIn: boolean, loginRequired: boolean, requireSetup = false): boolean {
	if (loggedIn || !loginRequired) return false;
	const path = fullPath.split(/[?#]/)[0];
	if (requireSetup && path === '/') return false;
	return ![
		/^\/reset-password(?:\/[^/]+)?\/?$/,
		/^\/(?:signup-complete|verify-email|auth|miauth)\/[^/]+\/?$/,
		/^\/oauth\/authorize\/?$/,
		/^\/(?:about|contact|usage-notes|privacy-policy|terms-of-service)\/?$/,
	].some(pattern => pattern.test(path));
}

/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

export function resolveSupportContact(value: string | null | undefined): string | null {
	const contact = value?.trim();
	if (!contact) return null;
	if (/^\d{5,12}$/.test(contact)) return `https://wpa.qq.com/msgrd?v=3&uin=${contact}&site=qq&menu=yes`;

	try {
		const url = new URL(contact);
		if (url.protocol === 'mailto:' && url.pathname) return contact;
		if (/^(?:https?|mqqwpa|tencent):\/\//i.test(contact) && url.hostname) return contact;
	} catch {
		// Free-form contact text has no link target.
	}
	return null;
}

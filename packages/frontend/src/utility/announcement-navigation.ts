/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import type { entities } from 'misskey-js';
import { $i } from '@/i.js';

let selected: { announcement: entities.Announcement; accountId?: string; expiresAt: number } | undefined;

export function rememberAnnouncement(announcement: entities.Announcement) {
	selected = { announcement: { ...announcement }, accountId: $i?.id, expiresAt: Date.now() + 30_000 };
}

export function takeAnnouncement(id: string) {
	const previous = selected;
	if (!previous || previous.announcement.id !== id) return null;
	selected = undefined;
	return previous.accountId === $i?.id && previous.expiresAt > Date.now() ? previous.announcement : null;
}

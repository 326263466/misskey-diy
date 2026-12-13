/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { isAdminOnlyPage } from 'i18n/const';

export type AdminViewer = {
	isAdmin: boolean;
	isModerator: boolean;
	policies: { canManageCustomEmojis: boolean; canManageAvatarDecorations: boolean };
};

export function canOpenAdminChild(path: string, viewer: AdminViewer | null): boolean {
	if (viewer?.isAdmin) return true;
	if (isAdminOnlyPage(`/admin${path}`)) return false;
	if (path === '/emojis' || path === '/emojis2') return !!viewer?.policies.canManageCustomEmojis;
	if (path === '/avatar-decorations') return !!viewer?.policies.canManageAvatarDecorations;
	return true;
}

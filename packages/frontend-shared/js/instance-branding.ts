/*
 * SPDX-FileCopyrightText: misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import brandAssets from '../../backend/assets/brand-assets.json';

export const DEFAULT_INSTANCE_ICON_URL = brandAssets.logo;

export function resolveInstanceIconUrl(iconUrl?: string | null): string {
	return iconUrl?.trim() || DEFAULT_INSTANCE_ICON_URL;
}

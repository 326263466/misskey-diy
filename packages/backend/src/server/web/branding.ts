/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import brandAssets from '../../../assets/brand-assets.json' with { type: 'json' };

export const DEFAULT_LOGO_URL = brandAssets.logo;
export const DEFAULT_FAVICON_URL = brandAssets.faviconIco;
export const DEFAULT_FAVICON_PNG_URL = brandAssets.faviconPng;

export function resolveBrandIcon(iconUrl?: string | null): string {
	return iconUrl?.trim() || DEFAULT_LOGO_URL;
}

export function resolveAppleTouchIcon(appleTouchIcon?: string | null, iconUrl?: string | null): string {
	return appleTouchIcon?.trim() || iconUrl?.trim() || brandAssets.appleTouchIcon;
}

export function getManifestIcons(settings: {
	iconUrl?: string | null;
	app192IconUrl?: string | null;
	app512IconUrl?: string | null;
}) {
	const iconUrl = settings.iconUrl?.trim();
	const icons: { src: string; sizes?: string; type?: string; purpose: 'maskable' | 'any' }[] = [];
	for (const [size, configured] of [[192, settings.app192IconUrl], [512, settings.app512IconUrl]] as const) {
		const src = configured?.trim();
		// 自定义站点图标存在时，不再混入默认品牌的安装图标。
		if (src || !iconUrl) {
			icons.push({
				src: src || (size === 192 ? brandAssets.appIcon192 : brandAssets.appIcon512),
				sizes: `${size}x${size}`,
				type: 'image/png',
				purpose: 'maskable',
			});
		}
	}
	icons.push(iconUrl
		? { src: iconUrl, purpose: 'any' }
		: { src: DEFAULT_LOGO_URL, sizes: 'any', type: 'image/svg+xml', purpose: 'any' });
	return icons;
}

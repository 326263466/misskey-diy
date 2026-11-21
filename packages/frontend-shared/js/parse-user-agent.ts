/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

export type ParsedUserAgent = {
	browser: string | null;
	os: string | null;
	device: 'smartphone' | 'tablet' | 'desktop' | null;
};

export type UserAgentClientHints = {
	platform: string;
	platformVersion: string;
	brands: { brand: string; version: string; }[];
	fullVersionList: { brand: string; version: string; }[];
	mobile: boolean;
};

// 套壳浏览器的 UA 同时含有 Chrome / Safari，必须排在通用规则之前。
const BROWSERS: [name: string, pattern: RegExp][] = [
	['WeChat', /MicroMessenger\/(\d+)/],
	['QQ Browser', /M?QQBrowser\/(\d+)/],
	['UC Browser', /UCBrowser\/(\d+)/],
	['Quark', /Quark\/(\d+)/],
	['Huawei Browser', /HuaweiBrowser\/(\d+)/],
	['Mi Browser', /MiuiBrowser\/(\d+)/],
	['Samsung Internet', /SamsungBrowser\/(\d+)/],
	['Edge', /(?:Edg|EdgA|EdgiOS|Edge)\/(\d+)/],
	['Opera', /(?:OPR|OPT|Opera)\/(\d+)/],
	['Vivaldi', /Vivaldi\/(\d+)/],
	['Firefox', /(?:Firefox|FxiOS)\/(\d+)/],
	['Chrome', /(?:Chrome|CriOS)\/(\d+)/],
	['Safari', /Version\/(\d+)[^ ]* (?:Mobile\/\S+ )?Safari\//],
];

// iOS / Android 的 UA 也含有 Mac OS X / Linux，顺序不能调换。
// 浏览器已冻结 UA 中的系统版本号，这里只识别系统名称。
const OSES: [name: string, pattern: RegExp][] = [
	['HarmonyOS', /HarmonyOS|OpenHarmony/],
	['iPadOS', /iPad/],
	['iOS', /iPhone|iPod/],
	['Android', /Android/],
	['Windows', /Windows/],
	['ChromeOS', /CrOS/],
	['macOS', /Macintosh|Mac OS X/],
	['Linux', /Linux|X11/],
];

function parseDevice(ua: string): ParsedUserAgent['device'] {
	if (/iPad|Tablet/.test(ua)) return 'tablet';
	if (/Mobile|iPhone|iPod/.test(ua)) return 'smartphone';
	// Android 平板的 UA 不含 Mobile。
	if (/Android/.test(ua)) return 'tablet';
	if (/Windows|Macintosh|CrOS|X11|Linux/.test(ua)) return 'desktop';
	return null;
}

function isHintText(value: unknown): value is string {
	return typeof value === 'string' && value.length <= 64 && /^[\x20-\x7e]+$/.test(value);
}

function isHintVersion(value: unknown): value is string {
	return typeof value === 'string' && value.length <= 32 && /^\d+(?:\.\d+){0,3}$/.test(value);
}

function parseBrands(value: unknown): UserAgentClientHints['brands'] | null {
	if (!Array.isArray(value) || value.length > 8) return null;
	const brands: UserAgentClientHints['brands'] = [];
	for (const entry of value as unknown[]) {
		if (entry == null || typeof entry !== 'object' || Array.isArray(entry)) return null;
		const item = entry as Record<string, unknown>;
		if (!isHintText(item.brand) || !isHintVersion(item.version)) return null;
		brands.push({ brand: item.brand, version: item.version });
	}
	return brands;
}

/** 只接受有限的原始设备字段，不把请求头中的其他内容带入展示或新请求。 */
export function parseClientHints(value: unknown): UserAgentClientHints | null {
	if (typeof value === 'string') {
		if (value.length > 4096) return null;
		try {
			value = JSON.parse(value) as unknown;
		} catch {
			return null;
		}
	}
	if (value == null || typeof value !== 'object' || Array.isArray(value)) return null;
	const hints = value as Record<string, unknown>;
	if (!isHintText(hints.platform) || typeof hints.mobile !== 'boolean') return null;
	const platformVersion = hints.platformVersion;
	if (platformVersion !== '' && !isHintVersion(platformVersion)) return null;
	const brands = parseBrands(hints.brands);
	const fullVersionList = parseBrands(hints.fullVersionList);
	if (brands == null || fullVersionList == null) return null;
	return {
		platform: hints.platform,
		platformVersion,
		brands,
		fullVersionList,
		mobile: hints.mobile,
	};
}

function browserFromHints(hints: UserAgentClientHints, browserName: string | null): string | null {
	const brands = (hints.fullVersionList.length > 0 ? hints.fullVersionList : hints.brands)
		.filter(item => item.brand.replace(/[^a-z]/gi, '').toLowerCase() !== 'notabrand');
	// 套壳浏览器可能只报告 Chromium；不能因此抹掉 UA 已识别的真实品牌。
	const brand = browserName != null && browserName !== 'Chrome'
		? brands.find(item => item.brand === browserName || (browserName === 'Edge' && item.brand === 'Microsoft Edge'))
		: brands.find(item => item.brand !== 'Chromium') ?? brands[0];
	return brand ? `${brand.brand} ${brand.version}` : null;
}

function osFromHints(hints: UserAgentClientHints): string {
	if (hints.platform === 'Windows') {
		// Windows 的高熵平台主版本从 13 起代表 Windows 11，UA 本身已冻结版本。
		const major = Number(hints.platformVersion.split('.')[0]);
		if (major >= 13) return 'Windows 11 or later';
		if (major > 0) return 'Windows 10';
		return 'Windows';
	}
	return [hints.platform, hints.platformVersion].filter(Boolean).join(' ');
}

function deviceFromHints(hints: UserAgentClientHints): ParsedUserAgent['device'] {
	if (hints.mobile) return 'smartphone';
	if (['Windows', 'macOS', 'Linux', 'Chrome OS'].includes(hints.platform)) return 'desktop';
	return null;
}

export function parseUserAgent(ua: string | null | undefined, clientHints?: unknown): ParsedUserAgent {
	const userAgent = ua ?? '';
	const hints = parseClientHints(clientHints);

	let browser: string | null = null;
	let browserName: string | null = null;
	for (const [name, pattern] of BROWSERS) {
		const match = pattern.exec(userAgent);
		if (match) {
			browser = `${name} ${match[1]}`;
			browserName = name;
			break;
		}
	}

	return {
		browser: hints ? browserFromHints(hints, browserName) ?? browser : browser,
		os: hints ? osFromHints(hints) : OSES.find(([, pattern]) => pattern.test(userAgent))?.[0] ?? null,
		device: parseDevice(userAgent) ?? (hints ? deviceFromHints(hints) : null),
	};
}

/** 返回“浏览器 · 系统”，都识别不出时返回 null。 */
export function formatUserAgent(ua: string | null | undefined, clientHints?: unknown): string | null {
	const { browser, os } = parseUserAgent(ua, clientHints);
	const parts = [browser, os].filter(part => part != null);
	return parts.length > 0 ? parts.join(' · ') : null;
}

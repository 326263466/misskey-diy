/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

/** Read-only compatibility for browser drafts saved before content warnings were removed. */
export function readLegacyPostText(value: { text?: string | null }): string | null {
	const legacy = value as { text?: string | null; cw?: unknown; useCw?: unknown };
	const text = typeof legacy.text === 'string' ? legacy.text : null;
	const summary = legacy.useCw !== false && typeof legacy.cw === 'string' ? legacy.cw : '';
	return summary ? text ? `${summary}\n\n${text}` : summary : text;
}

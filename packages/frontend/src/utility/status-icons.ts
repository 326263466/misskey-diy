/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

export const CUSTOM_STATUS_TEXT_LIMIT = 8;

export const customStatusIconKeys = [
	'coffee', 'music', 'gamepad', 'briefcase', 'book', 'moon', 'heart', 'plane',
	'food', 'home', 'pet', 'code', 'focus', 'film', 'car', 'vacation',
	'exercise', 'sun', 'cloud', 'battery', 'chat', 'celebrate', 'gift', 'handshake',
] as const;

export type CustomStatusIcon = typeof customStatusIconKeys[number];

export const customStatusIcons = ['coffee', 'food', 'moon', 'battery', 'briefcase', 'book', 'focus', 'music', 'gamepad', 'exercise', 'car', 'plane', 'vacation'] as const;

export type StatusIconStatus = 'online' | 'offline' | 'unknown' | 'away' | 'busy' | 'doNotDisturb' | 'invisible' | 'custom';
export type CustomStatus = { icon: CustomStatusIcon; text: string };

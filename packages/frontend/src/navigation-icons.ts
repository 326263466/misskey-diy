/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

// 导航、页面和功能入口共用，确保同一功能在各处使用相同图标。
export const navigationIcons = {
	home: 'ti ti-home',
	timeline: 'ti ti-stack-2',
	channels: 'ti ti-device-tv',
	drive: 'ti ti-folder-open',
	poll: 'ti mi-poll',
	redPacket: 'ti mi-red-packet',
	mfm: 'ti ti-text-size',
	chat: 'ti ti-mail',
	controlPanel: 'ti ti-adjustments-horizontal',
	abuseReports: 'ti ti-flag',
	creatorCenter: 'ti ti-feather',
	notifications: 'ti ti-bell',
	search: 'ti ti-search',
	share: 'ti ti-share-3',
	announcements: 'ti ti-speakerphone',
	communityRanking: 'ti ti-trophy',
	settings: 'ti ti-settings',
	widgets: 'ti ti-apps',
	more: 'ti ti-grid-dots',
} as const;

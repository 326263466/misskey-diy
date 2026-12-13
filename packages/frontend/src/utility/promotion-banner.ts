/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { miLocalStorage } from '@/local-storage.js';

const DAY = 1000 * 60 * 60 * 24;
export const VISITOR_PROMOTION_BANNER_DELAY_MS = 1000 * 60;
const VISITOR_PROMOTION_BANNER_DEADLINE_KEY = 'visitorPromotionBannerDeadline';
let visitorPromotionBannerDeadline: number | null = null;

export type PromotionBannerConfig = {
	appDownloadUrl?: string | null;
	communityGroupChatRoomId?: string | null;
};

export function normalizePromotionUrl(url?: string | null): string | null {
	const trimmed = url?.trim() ?? '';
	if (trimmed === '') return null;
	try {
		const parsed = new URL(trimmed);
		return parsed.protocol === 'http:' || parsed.protocol === 'https:' ? trimmed : null;
	} catch {
		return null;
	}
}

export function normalizePromotionRoomId(roomId?: string | null): string | null {
	const trimmed = roomId?.trim() ?? '';
	return trimmed === '' ? null : trimmed;
}

export function hasMemberPromotionActions(config?: PromotionBannerConfig): boolean {
	return normalizePromotionUrl(config?.appDownloadUrl) != null || normalizePromotionRoomId(config?.communityGroupChatRoomId) != null;
}

export function shouldShowPromotionBanner(createdAt: string, pathname: string, config?: PromotionBannerConfig, now = Date.now()): boolean {
	if (miLocalStorage.getItem('neverShowDonationInfo') === 'true' || pathname.startsWith('/miauth')) return false;
	if (!hasMemberPromotionActions(config)) return false;
	return new Date(createdAt).getTime() < now - DAY * 3;
}

export function shouldShowVisitorPromotionBanner(pathname: string, options?: { requireSetup?: boolean; loginRequired?: boolean }): boolean {
	if (pathname.startsWith('/miauth') || options?.requireSetup || options?.loginRequired) return false;
	try {
		if (miLocalStorage.getItem('neverShowVisitorPromotionBanner') === 'true') return false;
	} catch {
		// If the saved opt-out cannot be checked, do not show a promotional prompt.
		return false;
	}
	return true;
}

export function getVisitorPromotionBannerDelay(pathname: string, options?: { requireSetup?: boolean; loginRequired?: boolean }, now = Date.now()): number | null {
	if (!shouldShowVisitorPromotionBanner(pathname, options)) return null;

	let deadline = visitorPromotionBannerDeadline;
	try {
		const saved = window.sessionStorage.getItem(VISITOR_PROMOTION_BANNER_DEADLINE_KEY);
		if (saved != null) deadline = Number(saved);
	} catch {
		// When session storage is unavailable, keep this page's countdown in memory.
	}
	if (deadline == null || !Number.isFinite(deadline) || deadline <= 0 || deadline > now + VISITOR_PROMOTION_BANNER_DELAY_MS) {
		deadline = now + VISITOR_PROMOTION_BANNER_DELAY_MS;
	}
	visitorPromotionBannerDeadline = deadline;
	try {
		window.sessionStorage.setItem(VISITOR_PROMOTION_BANNER_DEADLINE_KEY, deadline.toString());
	} catch {
		// Refresh persistence is optional; a storage failure must not interrupt boot.
	}
	return Math.max(0, deadline - now);
}

/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { nextTick } from 'vue';
import { cleanup, fireEvent, render } from '@testing-library/vue';
import MkPromotionBanner from '@/components/MkPromotionBanner.vue';
import {
	VISITOR_PROMOTION_BANNER_DELAY_MS,
	shouldShowPromotionBanner,
	shouldShowVisitorPromotionBanner,
} from '@/utility/promotion-banner.js';
import { miLocalStorage } from '@/local-storage.js';
import { i18n } from '@/i18n.js';
import { instance } from '@/instance.js';

const mocks = vi.hoisted(() => ({
	routerPush: vi.fn(),
	openAuthentication: vi.fn(),
	confirmExternalLink: vi.fn((event: MouseEvent) => event.preventDefault()),
}));
vi.mock('@/os.js', () => ({ claimZIndex: () => 1000 }));
vi.mock('@/router.js', () => ({ mainRouter: { push: mocks.routerPush } }));
vi.mock('@/utility/authentication-dialog.js', () => ({ openAuthentication: mocks.openAuthentication }));
vi.mock('@/instance.js', async () => {
	const { reactive } = await import('vue');
	return {
		instance: reactive({
			name: 'Test instance' as string | null,
			appDownloadUrl: null as string | null,
			communityGroupChatRoomId: null as string | null,
			disableRegistration: false,
		}),
	};
});
vi.mock('@/utility/external-link.js', () => ({ confirmExternalLink: mocks.confirmExternalLink }));

const now = Date.UTC(2026, 11, 8);
const day = 24 * 60 * 60 * 1000;
const existingAccount = new Date(now - day * 7).toISOString();
const configured = { appDownloadUrl: 'https://example.test/app.apk', communityGroupChatRoomId: 'community-main-room' };

beforeEach(() => {
	instance.name = 'Test instance';
	instance.appDownloadUrl = null;
	instance.communityGroupChatRoomId = null;
	instance.disableRegistration = false;
	miLocalStorage.removeItem('neverShowDonationInfo');
	miLocalStorage.removeItem('neverShowVisitorPromotionBanner');
	vi.clearAllMocks();
	vi.spyOn(Date, 'now').mockReturnValue(now);
});

afterEach(() => {
	cleanup();
	vi.restoreAllMocks();
});

describe('promotion reminder eligibility', () => {
	test('waits until the account is more than three days old', () => {
		expect(shouldShowPromotionBanner(new Date(now - day * 3).toISOString(), '/', configured)).toBe(false);
		expect(shouldShowPromotionBanner(new Date(now - day * 3 - 1).toISOString(), '/', configured)).toBe(true);
	});

	test('requires at least one configured admin entry for logged-in members', () => {
		expect(shouldShowPromotionBanner(existingAccount, '/', { appDownloadUrl: null, communityGroupChatRoomId: null })).toBe(false);
		expect(shouldShowPromotionBanner(existingAccount, '/', { appDownloadUrl: '   ', communityGroupChatRoomId: '' })).toBe(false);
		expect(shouldShowPromotionBanner(existingAccount, '/', { appDownloadUrl: configured.appDownloadUrl, communityGroupChatRoomId: null })).toBe(true);
		expect(shouldShowPromotionBanner(existingAccount, '/', { appDownloadUrl: null, communityGroupChatRoomId: configured.communityGroupChatRoomId })).toBe(true);
	});

	test('suppresses the member reminder during MiAuth and preserves the opt-out', () => {
		expect(shouldShowPromotionBanner(existingAccount, '/miauth/session', configured)).toBe(false);
		miLocalStorage.setItem('neverShowDonationInfo', 'true');
		expect(shouldShowPromotionBanner(existingAccount, '/', configured)).toBe(false);
	});

	test('controls visitor reminder eligibility and 1-minute delay', () => {
		expect(VISITOR_PROMOTION_BANNER_DELAY_MS).toBe(60_000);
		expect(shouldShowVisitorPromotionBanner('/')).toBe(true);
		expect(shouldShowVisitorPromotionBanner('/miauth/session')).toBe(false);
		expect(shouldShowVisitorPromotionBanner('/', { requireSetup: true })).toBe(false);
		expect(shouldShowVisitorPromotionBanner('/', { loginRequired: true })).toBe(false);
		miLocalStorage.setItem('neverShowVisitorPromotionBanner', 'true');
		expect(shouldShowVisitorPromotionBanner('/')).toBe(false);
	});
});

describe('visitor reminder countdown across reloads', () => {
	beforeEach(() => {
		window.sessionStorage.clear();
		vi.resetModules();
	});

	test('waits only the remaining time after refreshing the same tab', async () => {
		const firstPage = await import('@/utility/promotion-banner.js');
		expect(firstPage.getVisitorPromotionBannerDelay('/', undefined, now)).toBe(60_000);
		vi.resetModules();
		const refreshedPage = await import('@/utility/promotion-banner.js');
		expect(refreshedPage.getVisitorPromotionBannerDelay('/explore', undefined, now + 20_000)).toBe(40_000);
		vi.resetModules();
		const refreshedAgain = await import('@/utility/promotion-banner.js');
		expect(refreshedAgain.getVisitorPromotionBannerDelay('/', undefined, now + 59_000)).toBe(1_000);
	});

	test('is immediately eligible at the deadline and after a later refresh', async () => {
		const firstPage = await import('@/utility/promotion-banner.js');
		firstPage.getVisitorPromotionBannerDelay('/', undefined, now);
		expect(firstPage.getVisitorPromotionBannerDelay('/', undefined, now + 60_000)).toBe(0);
		vi.resetModules();
		const refreshedPage = await import('@/utility/promotion-banner.js');
		expect(refreshedPage.getVisitorPromotionBannerDelay('/', undefined, now + 120_000)).toBe(0);
	});

	test('starts counting only after the page first becomes eligible', async () => {
		const { getVisitorPromotionBannerDelay } = await import('@/utility/promotion-banner.js');
		expect(getVisitorPromotionBannerDelay('/miauth/session', undefined, now)).toBeNull();
		expect(getVisitorPromotionBannerDelay('/', { requireSetup: true }, now + 10_000)).toBeNull();
		expect(getVisitorPromotionBannerDelay('/', { loginRequired: true }, now + 20_000)).toBeNull();
		expect(window.sessionStorage.length).toBe(0);
		expect(getVisitorPromotionBannerDelay('/', undefined, now + 30_000)).toBe(60_000);
	});

	test('rechecks display restrictions after the saved deadline has elapsed', async () => {
		const { getVisitorPromotionBannerDelay } = await import('@/utility/promotion-banner.js');
		getVisitorPromotionBannerDelay('/', undefined, now);
		expect(getVisitorPromotionBannerDelay('/miauth/session', undefined, now + 60_000)).toBeNull();
		expect(getVisitorPromotionBannerDelay('/', { loginRequired: true }, now + 60_000)).toBeNull();
		expect(getVisitorPromotionBannerDelay('/', undefined, now + 60_000)).toBe(0);
	});

	test('keeps the permanent close preference after the countdown expires and the page refreshes', async () => {
		const firstPage = await import('@/utility/promotion-banner.js');
		firstPage.getVisitorPromotionBannerDelay('/', undefined, now);
		const view = render(MkPromotionBanner, { props: { mode: 'visitor' } });
		await fireEvent.click(view.getByRole('button', { name: i18n.ts.close }));
		vi.resetModules();
		const refreshedPage = await import('@/utility/promotion-banner.js');
		expect(refreshedPage.getVisitorPromotionBannerDelay('/', undefined, now + 120_000)).toBeNull();
	});

	test('falls back to the current page countdown when session storage is inaccessible', async () => {
		vi.spyOn(window, 'sessionStorage', 'get').mockImplementation(() => { throw new Error('Storage unavailable'); });
		const { getVisitorPromotionBannerDelay } = await import('@/utility/promotion-banner.js');
		expect(getVisitorPromotionBannerDelay('/', undefined, now)).toBe(60_000);
		expect(getVisitorPromotionBannerDelay('/', undefined, now + 20_000)).toBe(40_000);
		expect(getVisitorPromotionBannerDelay('/', undefined, now + 60_000)).toBe(0);
	});

	test('keeps the current page countdown when session storage writes fail', async () => {
		const setItem = vi.fn(() => { throw new Error('Quota exceeded'); });
		vi.spyOn(window, 'sessionStorage', 'get').mockReturnValue({
			length: 0,
			key: () => null,
			getItem: () => null,
			setItem,
			removeItem: vi.fn(),
			clear: vi.fn(),
		});
		const { getVisitorPromotionBannerDelay } = await import('@/utility/promotion-banner.js');
		expect(getVisitorPromotionBannerDelay('/', undefined, now)).toBe(60_000);
		expect(getVisitorPromotionBannerDelay('/', undefined, now + 45_000)).toBe(15_000);
		expect(setItem).toHaveBeenCalled();
	});

	test('does not show a promotion when the saved opt-out cannot be read', async () => {
		vi.spyOn(window, 'localStorage', 'get').mockImplementation(() => { throw new Error('Storage unavailable'); });
		const { getVisitorPromotionBannerDelay } = await import('@/utility/promotion-banner.js');
		expect(getVisitorPromotionBannerDelay('/', undefined, now)).toBeNull();
	});

	test.each(['', 'invalid', '-1', 'Infinity', (now + 120_000).toString()])('restarts a bounded countdown for an invalid saved deadline: %j', async saved => {
		const { getVisitorPromotionBannerDelay } = await import('@/utility/promotion-banner.js');
		getVisitorPromotionBannerDelay('/', undefined, now);
		const key = window.sessionStorage.key(0)!;
		window.sessionStorage.setItem(key, saved);
		vi.resetModules();
		const refreshedPage = await import('@/utility/promotion-banner.js');
		expect(refreshedPage.getVisitorPromotionBannerDelay('/', undefined, now)).toBe(60_000);
	});
});

describe('promotion banner', () => {
	test.each([null, '', ' \t\n '])('uses the community title when the instance name is %j', name => {
		instance.name = name;
		const view = render(MkPromotionBanner);
		expect(view.getByRole('complementary', { name: i18n.ts._promotionBanner.title })).toBeTruthy();
		expect(view.getByText(i18n.ts._promotionBanner.title)).toBeTruthy();
	});

	test('preserves a configured instance name after trimming surrounding whitespace', () => {
		instance.name = '  My Community  ';
		const view = render(MkPromotionBanner);
		expect(view.getByRole('complementary', { name: 'My Community' })).toBeTruthy();
		expect(view.getByText('My Community').textContent).toBe('My Community');
	});

	test('updates the displayed and accessible title when the instance name changes', async () => {
		instance.name = null;
		const view = render(MkPromotionBanner);
		expect(view.getByRole('complementary', { name: i18n.ts._promotionBanner.title })).toBeTruthy();
		instance.name = '  New Community  ';
		await nextTick();
		expect(view.getByRole('complementary', { name: 'New Community' })).toBeTruthy();
		expect(view.getByText('New Community').textContent).toBe('New Community');
		instance.name = ' ';
		await nextTick();
		expect(view.getByRole('complementary', { name: i18n.ts._promotionBanner.title })).toBeTruthy();
		expect(view.getByText(i18n.ts._promotionBanner.title)).toBeTruthy();
	});

	test('links to the configured app and uses the existing external-link confirmation', async () => {
		instance.appDownloadUrl = configured.appDownloadUrl;
		instance.communityGroupChatRoomId = configured.communityGroupChatRoomId;
		const view = render(MkPromotionBanner);
		const link = view.getByRole('link', { name: i18n.ts._promotionBanner.downloadApp });
		expect(link.getAttribute('href')).toBe(configured.appDownloadUrl);
		expect(view.getByText('Test instance')).toBeTruthy();
		await fireEvent.click(link);
		expect(mocks.confirmExternalLink).toHaveBeenCalledOnce();
	});

	test('navigates to the configured built-in group chat room', async () => {
		instance.communityGroupChatRoomId = configured.communityGroupChatRoomId;
		const view = render(MkPromotionBanner);
		await fireEvent.click(view.getByRole('button', { name: i18n.ts._promotionBanner.joinGroup }));
		expect(mocks.routerPush).toHaveBeenCalledWith('/chat/room/:roomId', { params: { roomId: configured.communityGroupChatRoomId } });
	});

	test('hides member entry buttons that are not configured in admin settings', () => {
		const view = render(MkPromotionBanner);
		expect(view.queryByRole('button', { name: i18n.ts._promotionBanner.joinGroup })).toBeNull();
		expect(view.queryByRole('link', { name: i18n.ts._promotionBanner.downloadApp })).toBeNull();
		expect(view.queryByRole('link')).toBeNull();
	});

	test('closes the banner and hides it permanently in local storage', async () => {
		const view = render(MkPromotionBanner);
		await fireEvent.click(view.getByRole('button', { name: i18n.ts.close }));
		expect(view.emitted().closed).toHaveLength(1);
		expect(miLocalStorage.getItem('neverShowDonationInfo')).toBe('true');
		expect(shouldShowPromotionBanner(existingAccount, '/', configured)).toBe(false);
		expect(shouldShowPromotionBanner(existingAccount, '/', configured, now + day * 365)).toBe(false);
	});

	test('offers sign in and sign up for visitors when no app download URL is configured', async () => {
		instance.name = null;
		const view = render(MkPromotionBanner, { props: { mode: 'visitor' } });
		expect(view.getByText(i18n.ts._promotionBanner.visitorTitle)).toBeTruthy();
		await fireEvent.click(view.getByRole('button', { name: i18n.ts._promotionBanner.signin }));
		await fireEvent.click(view.getByRole('button', { name: i18n.ts._promotionBanner.signup }));
		expect(mocks.openAuthentication).toHaveBeenNthCalledWith(1, 'signin');
		expect(mocks.openAuthentication).toHaveBeenNthCalledWith(2, 'signup');
	});

	test('offers app download and sign in / up for visitors when app download URL is configured', async () => {
		instance.appDownloadUrl = configured.appDownloadUrl;
		const view = render(MkPromotionBanner, { props: { mode: 'visitor' } });
		const appLink = view.getByRole('link', { name: i18n.ts._promotionBanner.downloadApp });
		expect(appLink.getAttribute('href')).toBe(configured.appDownloadUrl);
		await fireEvent.click(view.getByRole('button', { name: i18n.ts._promotionBanner.signinOrSignup }));
		expect(mocks.openAuthentication).toHaveBeenCalledWith('signin');
	});

	test('hides visitor banner permanently with its own local storage key', async () => {
		const view = render(MkPromotionBanner, { props: { mode: 'visitor' } });
		await fireEvent.click(view.getByRole('button', { name: i18n.ts.close }));
		expect(view.emitted().closed).toHaveLength(1);
		expect(miLocalStorage.getItem('neverShowVisitorPromotionBanner')).toBe('true');
		expect(miLocalStorage.getItem('neverShowDonationInfo')).toBeNull();
		expect(shouldShowVisitorPromotionBanner('/')).toBe(false);
	});
});

/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { ref } from 'vue';
import { afterEach, expect, test, vi } from 'vitest';
import { cleanup, fireEvent, render, waitFor, within } from '@testing-library/vue';
import type { entities } from 'misskey-js';
import CheckinPage from '@/pages/checkin.vue';
import { i18n } from '@/i18n.js';

let closeActivePopup: (() => void) | undefined;
const mocks = vi.hoisted(() => ({
	api: vi.fn(),
	popup: vi.fn((_component: unknown, _props: unknown, events?: { closed?: () => void }) => {
		closeActivePopup = events?.closed;
		return { dispose: vi.fn() };
	}),
	toast: vi.fn(),
	publish: vi.fn(),
}));

vi.mock('@/utility/misskey-api.js', () => ({ misskeyApi: mocks.api }));
vi.mock('@/os.js', () => ({ popup: mocks.popup, toast: mocks.toast }));
vi.mock('@/i.js', () => ({ ensureSignin: () => ({ id: 'user-1' }) }));
vi.mock('@/page.js', () => ({ definePage: vi.fn() }));
vi.mock('@/composables/use-checkin-status.js', () => ({
	publishCheckinStatus: mocks.publish,
	useCheckinStatus: () => ({ status: ref(null) }),
}));
vi.mock('@/components/MkAchievementBadge.vue', () => ({ default: { props: ['name'], template: '<span :data-badge="name"/>' } }));
vi.mock('@/components/MkCheckinRewardDialog.vue', () => ({ default: { name: 'MkCheckinRewardDialog', template: '<div/>' } }));
vi.mock('@/components/MkCheckinSuccessDialog.vue', () => ({ default: { name: 'MkCheckinSuccessDialog', template: '<div/>' } }));
vi.mock('@/pages/checkin.rules-dialog.vue', () => ({ default: { name: 'CheckinRulesDialog', template: '<div/>' } }));

function createStatus(overrides: Partial<entities.ICheckinStatusResponse> = {}): entities.ICheckinStatusResponse {
	return {
		timeZone: 'Asia/Shanghai',
		today: '2026-12-08',
		month: '2026-12',
		checkedInToday: false,
		todayPoints: null,
		totalDays: 14,
		consecutiveDays: 4,
		lastCheckinDate: '2026-12-07',
		checkedInDates: ['2026-12-05', '2026-12-06', '2026-12-07'],
		makeupDates: ['2026-12-05'],
		registeredDate: '2026-11-01',
		points: 18,
		makeupCards: 2,
		makeupCardProgress: 4,
		makeupCardTarget: 7,
		makeupCardFirstRewardClaimed: false,
		rewardDates: [],
		makeupEarliestDate: '2026-12-01',
		makeupCardLimit: 3,
		achievements: [{ name: 'checkin1', unlockedAt: Date.UTC(2026, 10, 2, 4, 0, 0) }],
		...overrides,
	};
}

function renderCheckinPage(initialStatus = createStatus()) {
	mocks.api.mockImplementation(async (endpoint: string) => {
		if (endpoint === 'i/checkin-status') return initialStatus;
		throw new Error(`Unexpected endpoint: ${endpoint}`);
	});
	return render(CheckinPage, {
		global: {
			stubs: {
				PageWithHeader: { template: '<main><slot/></main>' },
				MkA: { props: ['to'], template: '<a :href="to"><slot/></a>' },
				MkLoading: { template: '<div role="status"/>' },
			},
		},
	});
}

afterEach(() => {
	closeActivePopup = undefined;
	cleanup();
	vi.clearAllMocks();
});

test('renders hero metrics, reward progress, rules digest, calendar states, and unlocked achievement date', async () => {
	const view = renderCheckinPage();
	const submit = await view.findByTestId('checkin-submit');
	expect(submit.textContent).toContain(i18n.ts._checkin.checkIn);
	expect(view.getByTestId('checkin-points').textContent).toBe('18');
	expect(view.getByTestId('checkin-makeup-cards').textContent).toBe('2');
	expect(view.container.querySelector('[data-checkin-date="2026-12-07"]')?.getAttribute('data-day-state')).toBe('completed');
	expect(view.container.querySelector('[data-checkin-date="2026-12-05"]')?.getAttribute('data-day-state')).toBe('madeUp');
	expect(view.container.querySelector('[data-checkin-date="2026-12-04"]')?.getAttribute('data-day-state')).toBe('missed');
	expect(view.container.querySelector('[data-checkin-date="2026-12-10"] [data-card-reward="expected"]')).not.toBeNull();
	const rewardRegion = within(view.getByRole('region', { name: i18n.ts._checkin.rewardPreview }));
	expect(rewardRegion.getByText(i18n.tsx._checkin.progress({ current: 4, target: 7 }))).toBeTruthy();
	expect(view.getByRole('button', { name: i18n.ts._checkin.rules })).toBeTruthy();
	const achievementsRegion = within(view.getByRole('region', { name: i18n.ts._checkin.checkinAchievements }));
	expect(achievementsRegion.getByText(/2026/)).toBeTruthy();
});

test('submits daily check-in, updates status, and opens reward/rules dialogs', async () => {
	const initial = createStatus();
	const updated: entities.ICheckinResponse = {
		...initial,
		checkedInToday: true,
		todayPoints: 1,
		totalDays: 15,
		consecutiveDays: 5,
		points: 19,
		makeupCardProgress: 5,
		checkedInDates: [...initial.checkedInDates, '2026-12-08'],
		newlyCheckedIn: true,
		earnedAchievements: [],
		earnedPoints: 1,
		earnedMakeupCards: 0,
	};
	const view = renderCheckinPage(initial);
	const submit = await view.findByTestId('checkin-submit');

	mocks.api.mockImplementationOnce(async (endpoint: string) => {
		expect(endpoint).toBe('i/checkin');
		return updated;
	});
	await fireEvent.click(submit);

	await waitFor(() => expect(view.getByTestId('checkin-points').textContent).toBe('19'));
	expect(submit.textContent).toContain(i18n.ts._checkin.checkedIn);
	expect(mocks.popup).toHaveBeenCalledTimes(1);
	closeActivePopup?.();

	mocks.popup.mockClear();
	await fireEvent.click(view.getByRole('button', { name: i18n.ts._checkin.rewardPreview }));
	expect(mocks.popup).toHaveBeenCalledTimes(1);

	await fireEvent.click(view.getByRole('button', { name: i18n.ts._checkin.rules }));
	expect(mocks.popup).toHaveBeenCalledTimes(2);
});

test('triggers makeup check-in for eligible missed calendar dates', async () => {
	const initial = createStatus();
	const afterMakeup: entities.ICheckinResponse = {
		...initial,
		totalDays: 15,
		consecutiveDays: 5,
		makeupCards: 1,
		checkedInDates: ['2026-12-04', ...initial.checkedInDates],
		makeupDates: ['2026-12-04', ...initial.makeupDates],
		newlyCheckedIn: true,
		earnedAchievements: [],
		earnedPoints: 0,
		earnedMakeupCards: 0,
	};
	const view = renderCheckinPage(initial);
	await view.findByTestId('checkin-submit');

	const makeupButton = view.container.querySelector<HTMLButtonElement>('[data-makeup-date="2026-12-04"]');
	expect(makeupButton).not.toBeNull();

	mocks.api.mockImplementationOnce(async (endpoint: string, params: { date: string }) => {
		expect(endpoint).toBe('i/checkin-makeup');
		expect(params).toEqual({ date: '2026-12-04' });
		return afterMakeup;
	});
	await fireEvent.click(makeupButton!);

	await waitFor(() => expect(view.getByTestId('checkin-makeup-cards').textContent).toBe('1'));
	expect(view.container.querySelector('[data-checkin-date="2026-12-04"]')?.getAttribute('data-day-state')).toBe('madeUp');
});

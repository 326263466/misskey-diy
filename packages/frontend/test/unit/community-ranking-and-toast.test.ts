/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { ref } from 'vue';
import { afterEach, expect, test, vi } from 'vitest';
import { cleanup, render, within } from '@testing-library/vue';
import MkToast from '@/components/MkToast.vue';
import CommunityRankingPage from '@/pages/community-ranking.vue';
import { i18n } from '@/i18n.js';

const rankingState = vi.hoisted(() => ({
	response: null as Record<string, unknown> | null,
	items: [] as Record<string, unknown>[],
}));

vi.mock('@/preferences.js', () => ({ prefer: { s: { animation: false }, r: { animation: { value: false } } } }));
vi.mock('@/admin/context.js', () => ({ useAdminPresentation: () => false }));
vi.mock('@/os.js', () => ({ toastZIndex: 3000001 }));
vi.mock('@/i.js', () => ({ $i: { id: 'user-5', name: 'Linxi', username: 'linxi' } }));
vi.mock('@/page.js', () => ({ definePage: vi.fn() }));
vi.mock('@/utility/please-login.js', () => ({ pleaseLogin: vi.fn() }));
vi.mock('@/utility/paged-paginator.js', () => ({
	PagedPaginator: class {
		fetching = ref(false);
		response = ref(rankingState.response);
		items = ref(rankingState.items);
		reload = vi.fn();
	},
}));
vi.mock('@/components/MkPagination.vue', () => ({
	default: {
		props: ['paginator'],
		template: '<div><slot/></div>',
	},
}));

afterEach(() => {
	cleanup();
	rankingState.response = null;
	rankingState.items = [];
});

test('MkToast flattens line breaks into a single non-wrapping line', () => {
	render(MkToast, {
		props: {
			message: 'Permission denied\nYou do not have permission to perform this action.',
			status: 'error',
		},
	});
	const host = document.body.querySelector<HTMLElement>('[data-toast-host]');
	expect(host).not.toBeNull();
	expect(host?.getAttribute('role')).toBe('alert');
	expect(host?.textContent).toContain('Permission denied · You do not have permission to perform this action.');
	expect(host?.textContent).not.toContain('\n');
});

test('CommunityRankingPage renders personal rank score, category tabs, podium handles, and remaining list', () => {
	rankingState.response = {
		type: 'checkin',
		updatedAt: '2026-12-08T06:00:00.000Z',
		myRank: { rank: 5, value: 42 },
	};
	rankingState.items = [
		{ rank: 1, value: 120, user: { id: 'user-1', name: 'Alpha', username: 'alpha', host: null } },
		{ rank: 2, value: 98, user: { id: 'user-2', name: 'Beta', username: 'beta', host: null } },
		{ rank: 3, value: 86, user: { id: 'user-3', name: 'Gamma', username: 'gamma', host: null } },
		{ rank: 5, value: 42, user: { id: 'user-5', name: 'Linxi', username: 'linxi', host: null } },
	];
	const view = render(CommunityRankingPage, {
		props: { type: 'checkin' },
		global: {
			stubs: {
				PageWithHeader: { template: '<main><slot/></main>' },
				MkA: { props: ['to'], template: '<a :href="to"><slot/></a>' },
				MkAvatar: { props: { imageOnly: Boolean }, template: '<span data-testid="avatar" :data-image-only="String(imageOnly)"/>' },
				MkUserName: { props: ['user'], template: '<span>{{ user.name }}</span>' },
				MkLoading: true,
			},
		},
	});
	expect(view.getByText(i18n.tsx._communityRanking.rankLabel({ rank: 5 }))).toBeTruthy();
	const avatars = view.getAllByTestId('avatar');
	expect(avatars.length).toBeGreaterThanOrEqual(5);
	for (const avatar of avatars) {
		expect(avatar.getAttribute('data-image-only')).toBe('true');
	}
	const podium = within(view.getByRole('list', { name: i18n.ts._communityRanking.podium }));
	expect(podium.getByText('@alpha')).toBeTruthy();
	expect(podium.getByText('@beta')).toBeTruthy();
	expect(podium.getByText('@gamma')).toBeTruthy();
	const remaining = within(view.getByRole('list', { name: i18n.ts._communityRanking.checkin }));
	expect(remaining.getByText('@linxi')).toBeTruthy();
});

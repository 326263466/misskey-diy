/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { cleanup, fireEvent, render, waitFor } from '@testing-library/vue';
import { defineAsyncComponent, nextTick } from 'vue';
import type * as Misskey from 'misskey-js';
import type { Component } from 'vue';
import UserPage from '@/pages/user/index.vue';
import UserContent from '@/pages/user/content.vue';
import NestedRouterView from '@/components/global/NestedRouterView.vue';
import RouterView from '@/components/global/RouterView.vue';
import StackingRouterView from '@/components/global/StackingRouterView.vue';
import MkUserInfo from '@/components/MkUserInfo.vue';
import MkUserCardMini from '@/components/MkUserCardMini.vue';
import { publishUserProfileUpdate } from '@/composables/use-user-profile.js';
import { Nirax } from '@/lib/nirax.js';
import type { Router } from '@/router.js';
import { DI } from '@/di.js';

const mocks = vi.hoisted(() => ({
	api: vi.fn(), definePage: vi.fn(), homeSetup: vi.fn(), filesSetup: vi.fn(),
	homeReady: null as Promise<void> | null,
}));

vi.mock('@/i.js', () => ({ $i: null }));
vi.mock('@/utility/misskey-api.js', () => ({ misskeyApi: mocks.api, misskeyApiGet: mocks.api }));
vi.mock('@/page.js', () => ({ definePage: mocks.definePage }));
vi.mock('@/router.js', async () => {
	const { inject } = await import('vue');
	const { DI } = await import('@/di.js');
	return { useRouter: () => inject(DI.router) };
});
vi.mock('@/server-context.js', () => ({ serverContext: null, assertServerContext: () => false }));
vi.mock('@/composables/use-scroll-to-top.js', () => ({ useScrollToTop: vi.fn() }));
vi.mock('@/composables/use-route-scroll-restoration.js', () => ({ useRouteScrollRestoration: vi.fn() }));
vi.mock('@/composables/use-user-statistics.js', () => ({ useUserStatistics: vi.fn() }));
vi.mock('@/composables/use-user-statistics-visibility.js', () => ({ useUserStatisticsVisibility: vi.fn() }));
vi.mock('@/components/MkFollowButton.vue', () => ({ default: { template: '<button/>' } }));
vi.mock('@/pages/user/home.vue', async () => {
	const { defineComponent, h, ref } = await import('vue');
	return { __esModule: true, default: defineComponent({
		props: ['user'],
		setup(props) {
			mocks.homeSetup(props.user.id);
			const localState = ref('');
			const renderHome = () => h('section', { 'data-profile-home': '' }, [
				h('h1', props.user.name), h('p', props.user.description),
				h('p', props.user.company), h('p', props.user.jobTitle),
				h('input', {
					'aria-label': 'Homepage local state', value: localState.value,
					onInput: (event: Event) => { localState.value = (event.target as HTMLInputElement).value; },
				}),
			]);
			return mocks.homeReady ? mocks.homeReady.then(() => renderHome) : renderHome;
		},
	}) };
});
vi.mock('@/pages/user/files.vue', async () => {
	const { defineComponent, h } = await import('vue');
	return { __esModule: true, default: defineComponent({
		props: ['user'],
		setup(props) {
			mocks.filesSetup();
			void mocks.api('users/notes', { userId: props.user.id, withFiles: true });
			return () => h('section', { 'data-profile-files': '' });
		},
	}) };
});

const global = {
	components: { NestedRouterView },
	directives: { tooltip: {} },
	stubs: {
		PageWithHeader: { props: ['tab', 'embedded'], template: '<main :data-tab="tab" :data-embedded="embedded"><slot/></main>' },
		MkA: { template: '<a><slot/></a>' },
		MkUserName: { props: ['user'], template: '<span>{{ user.name }}</span>' },
		Mfm: { props: ['text'], template: '<span>{{ text }}</span>' },
		MkLoading: { template: '<div data-loading-spinner/>' },
		MkAvatar: true, MkAcct: true, MkError: true,
	},
};

function createProfileRouter(path = '/@alice', component: Component = UserPage) {
	return new Nirax([{
		name: 'user',
		path: '/@:acct',
		component,
		children: [{ path: '/:page?', component: UserContent, reuseOnPropsChange: ['page'] }],
	}], path, false, UserPage);
}

function renderProfile(path = '/@alice') {
	const router = createProfileRouter(path);
	const view = render(UserPage, {
		props: { acct: 'alice' },
		global: {
			...global,
			provide: { [DI.router as symbol]: router, [DI.routerCurrentDepth as symbol]: 1 },
		},
	});
	return { ...view, router };
}

function profile(id: string): Misskey.entities.UserDetailed {
	return {
		id, username: 'alice', host: null, name: 'Old name', description: 'Old bio',
		company: 'Old Company', jobTitle: 'Old job', bannerUrl: null,
	} as Misskey.entities.UserDetailed;
}

beforeEach(() => {
	vi.clearAllMocks();
	mocks.homeReady = null;
	vi.stubGlobal('ResizeObserver', class {
		observe() {}
		disconnect() {}
	});
});

describe('legacy profile files URLs use the overview', () => {
	function expectOnlyProfileRequest() {
		expect(mocks.filesSetup).not.toHaveBeenCalled();
		expect(mocks.api.mock.calls).toEqual([['users/show', { username: 'alice', host: null }]]);
	}

	test.each(['/@alice', '/@alice/files'])('initial %s keeps the overview header and content loading branch', async path => {
		const pendingHome = Promise.withResolvers<void>();
		mocks.homeReady = pendingHome.promise;
		mocks.api.mockResolvedValue(profile(`initial-${path}`));
		const view = renderProfile(path);
		try {
			await waitFor(() => expect(mocks.homeSetup).toHaveBeenCalledTimes(1));
			expect(view.router.getCurrentFullPath()).toBe(path);
			expect(view.container.querySelector('main')?.getAttribute('data-tab')).toBe('home');
			expect(view.container.querySelector('main')?.getAttribute('data-embedded')).toBe('false');
			expect(view.container.querySelector('#profile-home')).not.toBeNull();
			expect(view.container.querySelector('[data-content-loading]')).not.toBeNull();
			expect(view.container.querySelector('[data-content-loading][data-loading-spinner]')).toBeNull();
			expectOnlyProfileRequest();
		} finally {
			pendingHome.resolve();
			await waitFor(() => expect(view.getByText('Old bio')).toBeTruthy());
		}
		expect(view.container.querySelector('[data-content-loading]')).toBeNull();
		expect(view.container.querySelector('[data-profile-files]')).toBeNull();
	});

	test.each(['/@alice', '/@alice/files'])('same-user overview/files navigation reuses the Home instance from %s', async initialPath => {
		mocks.api.mockResolvedValue(profile(`navigation-${initialPath}`));
		const view = renderProfile(initialPath);
		await waitFor(() => expect(view.getByText('Old bio')).toBeTruthy());
		const home = view.container.querySelector('[data-profile-home]');
		const stateInput = view.getByRole('textbox', { name: 'Homepage local state' });
		await fireEvent.update(stateInput, 'Keep homepage state');
		const otherPath = initialPath === '/@alice' ? '/@alice/files' : '/@alice';
		for (const path of [otherPath, initialPath, '/@alice/home']) {
			view.router.pushByPath(path);
			await waitFor(() => expect(view.router.getCurrentFullPath()).toBe(path));
			await nextTick();
			await waitFor(() => expect(view.getByText('Old bio')).toBeTruthy());
			expect(mocks.homeSetup).toHaveBeenCalledTimes(1);
			expect(view.container.querySelector('[data-profile-home]')).toBe(home);
			expect(view.getByRole('textbox', { name: 'Homepage local state' })).toHaveProperty('value', 'Keep homepage state');
			expect(view.container.querySelector('main')?.getAttribute('data-tab')).toBe('home');
			expect(view.container.querySelector('[data-content-loading]')).toBeNull();
		}
		expect(mocks.definePage).toHaveBeenCalledTimes(1);
		expectOnlyProfileRequest();
	});

	test.each([
		{ name: 'RouterView', component: RouterView, path: '/@alice' },
		{ name: 'RouterView', component: RouterView, path: '/@alice/files' },
		{ name: 'StackingRouterView', component: StackingRouterView, path: '/@alice' },
		{ name: 'StackingRouterView', component: StackingRouterView, path: '/@alice/files' },
	])('$name treats initial $path as overview while the layout module loads', async ({ component, path }) => {
		const pendingLayout = Promise.withResolvers<void>();
		const asyncProfile = defineAsyncComponent(async () => {
			await pendingLayout.promise;
			return UserPage;
		});
		mocks.api.mockResolvedValue(profile(`layout-${path}`));
		const router = createProfileRouter(path, asyncProfile);
		// The views consume the same Nirax state/listeners; this fixture only includes profile routes.
		const view = render(component, { props: { router: router as unknown as Router }, global });
		try {
			await waitFor(() => expect(view.container.querySelector('[data-splash-gate]')).not.toBeNull());
			expect(view.container.querySelector('[data-splash-gate][data-loading-spinner]')).toBeNull();
		} finally {
			pendingLayout.resolve();
			await waitFor(() => expect(view.getByText('Old bio')).toBeTruthy());
		}
		expect(view.container.querySelector('[data-splash-gate]')).toBeNull();
		expect(mocks.homeSetup).toHaveBeenCalledTimes(1);
		expectOnlyProfileRequest();
	});
});
afterEach(() => {
	cleanup();
	vi.unstubAllGlobals();
});

describe('confirmed profile updates in page and cards', () => {
	test('refreshes a mounted homepage and its title without requesting the user again', async () => {
		const snapshot = profile('saved-profile-page');
		mocks.api.mockResolvedValue(snapshot);
		const view = renderProfile();
		await waitFor(() => expect(view.getByText('Old bio')).toBeTruthy());
		publishUserProfileUpdate(snapshot.id, { name: 'New name', description: 'New bio', company: 'New Company', jobTitle: 'Designer' });
		await nextTick();
		expect(view.getByText('New name')).toBeTruthy();
		expect(view.getByText('New bio')).toBeTruthy();
		expect(view.getByText('New Company')).toBeTruthy();
		expect(view.getByText('Designer')).toBeTruthy();
		expect(mocks.definePage.mock.calls[0][0]().title).toBe('New name (@alice)');
		expect(mocks.api).toHaveBeenCalledTimes(1);
	});

	test('uses saved data when navigating to a homepage returning an older snapshot', async () => {
		const snapshot = profile('saved-profile-navigation');
		publishUserProfileUpdate(snapshot.id, { name: 'Saved name', company: 'Saved Company', jobTitle: null });
		mocks.api.mockResolvedValue(snapshot);
		const view = renderProfile();
		await waitFor(() => expect(view.getByText('Saved name')).toBeTruthy());
		expect(view.getByText('Saved Company')).toBeTruthy();
		expect(view.queryByText('Old job')).toBeNull();
		expect(mocks.api).toHaveBeenCalledTimes(1);
	});

	test('updates a mounted user card and removes cleared values without mutating its source', async () => {
		const snapshot = profile('saved-profile-card');
		const view = render(MkUserInfo, { props: { user: snapshot }, global });
		publishUserProfileUpdate(snapshot.id, { name: 'New name', description: 'New bio', company: null, jobTitle: 'Designer', bannerUrl: 'https://example.test/banner.png' });
		await nextTick();
		expect(view.getByText('New name')).toBeTruthy();
		expect(view.getByText('New bio')).toBeTruthy();
		expect(view.getByText('Designer')).toBeTruthy();
		expect(view.queryByText('Old Company')).toBeNull();
		expect(view.container.innerHTML).toContain('https://example.test/banner.png');
		expect(snapshot.company).toBe('Old Company');
		expect(mocks.api).not.toHaveBeenCalled();
		await view.rerender({ user: profile('another-user') });
		expect(view.getByText('Old name')).toBeTruthy();
		expect(view.getByText('Old Company')).toBeTruthy();
	});

	test('replaces the worn badge and keeps it removed when an older card snapshot arrives', async () => {
		const previousBadge = { id: 'previous-badge', name: 'Previous badge', iconUrl: null, displayOrder: 1, isPublic: true };
		const nextBadge = { id: 'next-badge', name: 'Next badge', iconUrl: null, displayOrder: 0, isPublic: true };
		const snapshot = { ...profile('saved-profile-badge'), badgeRoles: [previousBadge], selectedBadgeRoleId: previousBadge.id };
		const view = render(MkUserInfo, { props: { user: snapshot }, global });
		expect(view.getByText(previousBadge.name)).toBeTruthy();

		publishUserProfileUpdate(snapshot.id, { badgeRoles: [nextBadge], selectedBadgeRoleId: nextBadge.id });
		await nextTick();
		expect(view.getByText(nextBadge.name)).toBeTruthy();
		expect(view.queryByText(previousBadge.name)).toBeNull();
		expect(snapshot.badgeRoles).toEqual([previousBadge]);

		publishUserProfileUpdate(snapshot.id, { badgeRoles: [], selectedBadgeRoleId: null });
		await view.rerender({ user: { ...snapshot } });
		expect(view.queryByText(previousBadge.name)).toBeNull();
		expect(view.queryByText(nextBadge.name)).toBeNull();
		expect(mocks.api).not.toHaveBeenCalled();
	});

	test.each(['fresh revocation', 'saved while loading'])('synchronizes an author card badge without overwriting a newer selection: %s', async scenario => {
		const previousBadge = { id: 'previous-badge', name: 'Previous badge', iconUrl: null, displayOrder: 1, isPublic: true };
		const nextBadge = { id: 'next-badge', name: 'Next badge', iconUrl: null, displayOrder: 0, isPublic: true };
		const snapshot = { ...profile(`author-badge-${scenario}`), badgeRoles: [previousBadge], selectedBadgeRoleId: previousBadge.id };
		publishUserProfileUpdate(snapshot.id, { name: 'Confirmed name', badgeRoles: [previousBadge], selectedBadgeRoleId: previousBadge.id });
		const pending = Promise.withResolvers<Misskey.entities.UserDetailed>();
		mocks.api.mockImplementation(endpoint => endpoint === 'users/show' ? pending.promise : Promise.resolve(null));
		const existingCard = render(MkUserInfo, { props: { user: snapshot }, global });
		const authorCard = render(MkUserCardMini, { props: { user: snapshot, author: true, withChart: false }, global });
		expect(existingCard.container.textContent).toContain(previousBadge.name);
		expect(authorCard.container.textContent).toContain(previousBadge.name);
		if (scenario === 'saved while loading') {
			publishUserProfileUpdate(snapshot.id, { badgeRoles: [nextBadge], selectedBadgeRoleId: nextBadge.id });
			await nextTick();
		}

		pending.resolve({ ...snapshot, name: 'Older response name', description: 'Fresh author description', badgeRoles: [], selectedBadgeRoleId: null });
		await waitFor(() => expect(authorCard.container.textContent).toContain('Fresh author description'));
		await nextTick();
		for (const card of [existingCard, authorCard]) {
			expect(card.container.textContent).toContain('Confirmed name');
			expect(card.container.textContent).not.toContain(previousBadge.name);
			if (scenario === 'saved while loading') expect(card.container.textContent).toContain(nextBadge.name);
			else expect(card.container.textContent).not.toContain(nextBadge.name);
		}
		expect(existingCard.container.textContent).toContain('Old bio');
		expect(snapshot.badgeRoles).toEqual([previousBadge]);
		expect(mocks.api.mock.calls.filter(([endpoint]) => endpoint === 'users/show')).toHaveLength(1);
	});
});

/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { afterEach, assert, beforeEach, describe, expect, test, vi } from 'vitest';
import { cleanup, fireEvent, render, type RenderResult } from '@testing-library/vue';
import { computed, ref } from 'vue';
import * as Misskey from 'misskey-js';
import { directives } from '@/directives/index.js';
import { components } from '@/components/index.js';
import XHome from '@/pages/user/home.vue';
import { i18n } from '@/i18n.js';
import * as userRemarkEditor from '@/composables/use-user-remark-editor.js';
import { openUserFollowDialog } from '@/utility/user-follow-dialog.js';
import 'intersection-observer';

const login = vi.hoisted(() => ({ account: null as { id: string } | null }));
vi.mock('@/composables/use-user-statistics.js', () => ({ useUserStatistics: vi.fn() }));
vi.mock('@/utility/user-follow-dialog.js', () => ({ openUserFollowDialog: vi.fn() }));
vi.mock('@/router.js', () => {
	const router = { push: vi.fn(), pushByPath: vi.fn(), back: vi.fn() };
	return { mainRouter: router, useRouter: () => router };
});

vi.mock('@/i.js', async importOriginal => ({
	...await importOriginal<typeof import('@/i.js')>(),
	get $i() { return login.account; },
	iAmModerator: true,
}));

describe('XHome', () => {
	const renderHome = (user: Partial<Misskey.entities.UserDetailed>): RenderResult => {
		return render(XHome, {
			props: { user: user as Misskey.entities.UserDetailed, disableNotes: true },
			global: { directives, components, stubs: { MkFollowButton: true } },
		});
	};
	beforeEach(() => {
		login.account = { id: 'memo-user' };
		vi.mocked(openUserFollowDialog).mockClear();
	});

	afterEach(() => {
		cleanup();
		login.account = null;
		vi.restoreAllMocks();
	});

	test.each([
		{ name: 'Original name', displayedName: 'Original name' },
		{ name: null, displayedName: 'profile-user' },
	])('keeps $displayedName before the editable profile remark in both layouts', async ({ name, displayedName }) => {
		const remark = '完整的个人主页备注';
		const edit = vi.fn(async () => {});
		const retry = vi.fn(async () => {});
		vi.spyOn(userRemarkEditor, 'useUserRemarkEditor').mockReturnValue({
			name: computed(() => remark),
			loading: computed(() => false),
			failed: computed(() => false),
			saving: ref(false),
			editing: ref(false),
			edit,
			retry,
			captureActions: () => ({ edit, retry }),
		});
		const home = renderHome({
			id: 'profile-user', username: 'profile-user', name, host: null,
			roles: [], fields: [], pinnedNotes: [], avatarDecorations: [],
			createdAt: '1970-01-01T00:00:00.000Z',
		});
		const buttons = home.getAllByRole('button', { name: `${i18n.ts._userIdentity.editRemarkName}: ${remark}` });
		expect(buttons).toHaveLength(2);
		for (const button of buttons) {
			expect(button.parentElement?.textContent?.replace(/\s+/g, '')).toBe(`${displayedName}(${remark})`.replace(/\s+/g, ''));
			expect(button.title).toBe(remark);
			await fireEvent.click(button);
		}
		expect(edit).toHaveBeenCalledTimes(2);
	});

	test.each([
		{ viewer: 'owner', account: { id: 'profile-user' }, isFollowing: false, visible: true },
		{ viewer: 'follower', account: { id: 'follower-user' }, isFollowing: true, visible: false },
		{ viewer: 'other user', account: { id: 'other-user' }, isFollowing: false, visible: false },
		{ viewer: 'guest', account: null, isFollowing: false, visible: false },
	])('shows the follower greeting only to the profile owner: $viewer', ({ account, isFollowing, visible }) => {
		login.account = account;
		const followedMessage = 'Thanks for following!';
		const home = renderHome({
			id: 'profile-user', username: 'profile-user', host: null, followedMessage, isFollowing,
			roles: [], fields: [], pinnedNotes: [], avatarDecorations: [],
			createdAt: '1970-01-01T00:00:00.000Z',
		});
		expect(home.queryByText(followedMessage) !== null).toBe(visible);
		expect(home.queryByText(i18n.ts.messageToFollower) !== null).toBe(visible);
	});

	test('loads the profile banner immediately without a fade gate', () => {
		const bannerUrl = 'https://example.test/profile-banner.png';
		const home = renderHome({
			id: 'banner-user', username: 'banner-user', host: null, bannerUrl,
			roles: [], fields: [], pinnedNotes: [], avatarDecorations: [],
			createdAt: '1970-01-01T00:00:00.000Z',
		});
		const banner = home.container.querySelector<HTMLImageElement>('.banner-image img')!;
		expect(banner.src).toBe(bannerUrl);
		expect(banner.getAttribute('loading')).toBe('eager');
		expect(banner.getAttribute('fetchpriority')).toBe('high');
		expect(banner.dataset.imageFade).toBe('off');
		expect(banner.hasAttribute('data-image-fade-background')).toBe(false);
		expect((banner.parentElement as HTMLElement).style.backgroundImage).toContain(bannerUrl);
	});

	test('Should render the remote caution when user.host exists', async () => {
		const home = renderHome({
			id: 'blobcat',
			name: 'blobcat',
			host: 'example.com',
			uri: 'https://example.com/@user',
			url: 'https://example.com/@user/profile',
			roles: [],
			createdAt: '1970-01-01T00:00:00.000Z',
			fields: [],
			pinnedNotes: [],
			avatarUrl: 'https://example.com',
			avatarDecorations: [],
		});

		const anchor = home.container.querySelector<HTMLAnchorElement>('a[href^="https://example.com/"]');
		assert.exists(anchor, 'anchor to the remote exists');
		assert.strictEqual(anchor?.href, 'https://example.com/@user/profile');
	});

	test.each([
		{ company: 'Example Company', jobTitle: 'Engineer' },
		{ company: 'Example Company', jobTitle: null },
		{ company: null, jobTitle: 'Engineer' },
		{ company: null, jobTitle: null },
	])('shows only populated company and job title fields: %j', profile => {
		const home = renderHome({
			id: 'work-user', username: 'work-user', host: null,
			roles: [], fields: [], pinnedNotes: [], avatarDecorations: [],
			createdAt: '1970-01-01T00:00:00.000Z', ...profile,
		});
		const fields = home.getByRole('region', { name: i18n.ts._profile.basicSection });
		for (const [key, value] of Object.entries(profile)) {
			const label = i18n.ts._profile[key as 'company' | 'jobTitle'];
			const field = [...fields.querySelectorAll('dl')].find(row => row.querySelector('dt')?.textContent?.trim() === label);
			if (value) expect(field?.querySelector('dd')?.textContent).toBe(value);
			else expect(field).toBeUndefined();
		}
	});

	test.each([
		{ viewer: 'owner', account: { id: 'profile-user' } },
		{ viewer: 'other user', account: { id: 'another-user' } },
		{ viewer: 'guest', account: null },
	])('labels and opens following and followers for $viewer without navigating away', async ({ account }) => {
		login.account = account;
		const user = {
			id: 'profile-user', username: 'profile-user', host: null,
			roles: [], fields: [], pinnedNotes: [], avatarDecorations: [],
			createdAt: '1970-01-01T00:00:00.000Z',
			followingVisibility: 'public' as const, followersVisibility: 'public' as const,
			followingCount: 5, followersCount: 10,
		};
		const home = renderHome(user);
		for (const [type, count] of [['following', 5], ['followers', 10]] as const) {
			const label = i18n.ts[type];
			await fireEvent.click(home.getByRole('button', { name: `${count} ${label}` }));
			expect(openUserFollowDialog).toHaveBeenLastCalledWith(expect.objectContaining({ id: user.id }), type);
			expect(home.queryByRole('link', { name: `${count} ${label}` })).toBeNull();
		}
	});

	test.each(['following', 'followers'] as const)('does not expose private %s to another user', type => {
		const home = renderHome({
			id: 'profile-user', username: 'profile-user', host: null,
			roles: [], fields: [], pinnedNotes: [], avatarDecorations: [],
			createdAt: '1970-01-01T00:00:00.000Z',
			followingVisibility: 'private', followersVisibility: 'private',
		});
		expect(home.queryByRole('button', { name: new RegExp(i18n.ts[type]) })).toBeNull();
		expect(openUserFollowDialog).not.toHaveBeenCalled();
	});

	test('places statistics in the identity card before one grouped profile card and keeps verified links', () => {
		const website = 'https://example.test/a-long-profile-link/with-public-details';
		const home = renderHome({
			id: 'details-user', username: 'details-user', host: null,
			description: 'About this profile', location: 'Example City', birthday: '2000-01-01',
			roles: [], fields: [{ name: 'Website', value: website }], verifiedLinks: [website],
			pinnedNotes: [], avatarDecorations: [], createdAt: '1970-01-01T00:00:00.000Z',
		});
		const description = home.getByRole('region', { name: i18n.ts._profile.description });
		expect(description.textContent).toContain('About this profile');
		const basic = home.getByRole('region', { name: i18n.ts._profile.basicSection });
		expect(basic.textContent).toContain('Example City');
		expect(basic.textContent).toContain('2000/01/01');
		expect(basic.textContent).toContain(i18n.ts.registeredDate);
		expect(basic.textContent).not.toContain('Website');
		const custom = home.getByRole('region', { name: i18n.ts._profile.metadata });
		expect(custom.textContent).toContain('Website');
		expect(custom.querySelector('a')?.getAttribute('href')).toBe(website);
		expect(custom.contains(home.getByRole('img', { name: i18n.ts.verifiedLink }))).toBe(true);
		const identity = home.getByRole('link', { name: new RegExp(i18n.ts.notes) }).closest('._panel');
		const profile = description.closest('._panel');
		expect(identity?.nextElementSibling).toBe(profile);
		expect(profile).not.toBe(identity);
		expect(profile?.firstElementChild).toBe(description);
		expect(description.nextElementSibling).toBe(basic);
		expect(basic.nextElementSibling).toBe(custom);
		for (const section of [description, basic, custom]) expect(section.parentElement).toBe(profile);
	});

	test('keeps the empty description but omits an empty custom-details section', () => {
		const home = renderHome({
			id: 'empty-user', username: 'empty-user', host: null,
			roles: [], fields: [], pinnedNotes: [], avatarDecorations: [],
			createdAt: '1970-01-01T00:00:00.000Z',
		});
		expect(home.getByRole('region', { name: i18n.ts._profile.description }).textContent).toContain(i18n.ts.noAccountDescription);
		expect(home.queryByRole('region', { name: i18n.ts._profile.metadata })).toBeNull();
	});

	test.each([
		{ onlineStatus: 'offline' as const, lastActiveAt: '2026-01-01T00:00:00.000Z', visible: true },
		{ onlineStatus: 'online' as const, lastActiveAt: '2026-01-01T00:00:00.000Z', visible: false },
		{ onlineStatus: 'offline' as const, lastActiveAt: null, visible: false },
	])('shows last activity only when offline with a known time: %j', ({ onlineStatus, lastActiveAt, visible }) => {
		const home = renderHome({
			id: 'activity-user', username: 'activity-user', host: null, onlineStatus, lastActiveAt,
			roles: [], fields: [], pinnedNotes: [], avatarDecorations: [],
			createdAt: '1970-01-01T00:00:00.000Z',
		});
		const basic = home.getByRole('region', { name: i18n.ts._profile.basicSection });
		expect(basic.textContent?.includes(i18n.ts.lastActiveDate)).toBe(visible);
	});

	test('The remote caution should fall back to uri if url is null', async () => {
		const home = renderHome({
			id: 'blobcat',
			name: 'blobcat',
			host: 'example.com',
			uri: 'https://example.com/@user',
			url: null,
			roles: [],
			createdAt: '1970-01-01T00:00:00.000Z',
			fields: [],
			pinnedNotes: [],
			avatarUrl: 'https://example.com',
			avatarDecorations: [],
		});

		const anchor = home.container.querySelector<HTMLAnchorElement>('a[href^="https://example.com/"]');
		assert.exists(anchor, 'anchor to the remote exists');
		assert.strictEqual(anchor?.href, 'https://example.com/@user');
	});
});

/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { beforeEach, expect, test, vi } from 'vitest';

type SearchPolicies = { canSearchNotes: boolean; canSearchArticles: boolean; canSearchUsers: boolean };

const mocks = vi.hoisted(() => ({
	user: null as null | { policies: SearchPolicies },
	instance: {
		loginRequired: false,
		noteSearchableScope: 'local',
		policies: { canSearchNotes: false, canSearchArticles: false, canSearchUsers: false } as SearchPolicies | null | undefined,
	},
}));
vi.mock('@/i.js', () => ({ get $i() { return mocks.user; } }));
vi.mock('@/instance.js', () => ({ instance: mocks.instance }));

beforeEach(() => {
	vi.resetModules();
	mocks.user = null;
	mocks.instance.loginRequired = false;
	mocks.instance.policies = { canSearchNotes: false, canSearchArticles: false, canSearchUsers: false };
});

test.each([false, true])('anonymous search respects role policies with loginRequired=%s', async loginRequired => {
	mocks.instance.loginRequired = loginRequired;
	const permissions = await import('@/utility/check-permissions.js');
	expect(permissions.notesSearchAvailable.value).toBe(false);
	expect(permissions.articlesSearchAvailable.value).toBe(false);
	expect(permissions.usersSearchAvailable.value).toBe(false);
});

test.each(['canSearchNotes', 'canSearchArticles', 'canSearchUsers'] as const)('anonymous search uses each independent %s policy', async policy => {
	mocks.instance.policies = { canSearchNotes: false, canSearchArticles: false, canSearchUsers: false, [policy]: true };
	const permissions = await import('@/utility/check-permissions.js');
	expect(permissions.notesSearchAvailable.value).toBe(policy === 'canSearchNotes');
	expect(permissions.articlesSearchAvailable.value).toBe(policy === 'canSearchArticles');
	expect(permissions.usersSearchAvailable.value).toBe(policy === 'canSearchUsers');
});

test.each([null, undefined])('anonymous search is unavailable without instance policies (%s)', async policies => {
	mocks.instance.policies = policies;
	const permissions = await import('@/utility/check-permissions.js');
	expect(permissions.notesSearchAvailable.value).toBe(false);
	expect(permissions.articlesSearchAvailable.value).toBe(false);
	expect(permissions.usersSearchAvailable.value).toBe(false);
});

test.each([true, false])('signed-in search retains role permissions (%s)', async allowed => {
	mocks.instance.loginRequired = true;
	mocks.instance.policies = { canSearchNotes: !allowed, canSearchArticles: !allowed, canSearchUsers: !allowed };
	mocks.user = { policies: { canSearchNotes: allowed, canSearchArticles: allowed, canSearchUsers: allowed } };
	const permissions = await import('@/utility/check-permissions.js');
	expect(permissions.notesSearchAvailable.value).toBe(allowed);
	expect(permissions.articlesSearchAvailable.value).toBe(allowed);
	expect(permissions.usersSearchAvailable.value).toBe(allowed);
});

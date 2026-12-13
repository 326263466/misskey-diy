/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { expect, test, vi } from 'vitest';
import { Nirax } from '@/lib/nirax.js';
import { NotFoundPage, ROUTE_DEF } from '@/router.definition.js';

vi.mock('@/i.js', () => ({ $i: null, iAmModerator: false }));
vi.mock('@/instance.js', () => ({ instance: {} }));
vi.mock('@/pages/not-found.vue', () => ({ default: {} }));
vi.mock('@/pages/_error_.vue', () => ({ default: {} }));

test.each(['/checkin', '/cart', '/coupons', '/my', '/settings', '/admin/overview', '/admin/system-webhook', '/chat'])('keeps %s at its URL and requests login for a guest', path => {
	const router = new Nirax(ROUTE_DEF, path, false, NotFoundPage);
	router.init();
	expect(router.getCurrentFullPath()).toBe(path);
	expect(router.isNotFoundRoute()).toBe(true);
	expect('component' in router.current.route && router.current.route.component).toBe(NotFoundPage);
	expect(router.current.props.get('showLoginPopup')).toBe(true);
	expect(router.current.child).toBeUndefined();
});

test.each(['/community-ranking', '/shop', '/membership'])('keeps %s publicly accessible', path => {
	const router = new Nirax(ROUTE_DEF, path, false, NotFoundPage);
	router.init();
	expect(router.isNotFoundRoute()).toBe(false);
});

test.each(['/not-a-page', '/admin/nonexistent'])('keeps missing routes as 404: %s', path => {
	const router = new Nirax(ROUTE_DEF, path, false, NotFoundPage);
	router.init();
	expect(router.isNotFoundRoute()).toBe(true);
	expect(router.current.props.has('showLoginPopup')).toBe(false);
});

test('allows members to open check-in but denies an ordinary member access to admin pages', () => {
	const router = new Nirax(ROUTE_DEF, '/checkin', true, NotFoundPage);
	router.init();
	expect(router.isNotFoundRoute()).toBe(false);
	router.pushByPath('/admin/system-webhook');
	expect(router.isNotFoundRoute()).toBe(true);
	expect(router.current.props.has('showLoginPopup')).toBe(false);
});

test.each([
	{
		role: 'member',
		policies: { canManageCustomEmojis: true, chatAvailability: 'unavailable' },
		allowed: '/custom-emojis-manager',
		denied: ['/avatar-decorations', '/admin/emojis', '/chat/room/42/members'],
	},
	{
		role: 'moderator',
		policies: { canManageAvatarDecorations: true },
		allowed: '/admin/avatar-decorations',
		denied: ['/admin/emojis2', '/admin/roles/new'],
	},
])('applies delegated permissions for a $role', async ({ role, policies, allowed, denied }) => {
	const isModerator = role === 'moderator';
	vi.resetModules();
	vi.doMock('@/i.js', () => ({ $i: { isAdmin: false, isModerator, policies }, iAmModerator: isModerator }));
	try {
		const routes = await import('@/router.definition.js');
		const router = new Nirax(routes.ROUTE_DEF, allowed, true, routes.NotFoundPage);
		router.init();
		expect(router.isNotFoundRoute()).toBe(false);
		for (const path of denied) {
			router.pushByPath(path);
			expect(router.isNotFoundRoute(), path).toBe(true);
		}
	} finally {
		vi.doUnmock('@/i.js');
		vi.resetModules();
	}
});

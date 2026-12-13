/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { afterEach, expect, test, vi } from 'vitest';
import { cleanup, render } from '@testing-library/vue';
import { requiresSiteLogin } from 'i18n/const';
import { Nirax } from '@/lib/nirax.js';
import { NotFoundPage, guestEntrance, ROUTE_DEF } from '@/router.definition.js';
import { instance } from '@/instance.js';
import RouterView from '@/components/global/RouterView.vue';
import NestedRouterView from '@/components/global/NestedRouterView.vue';
import type { Router } from '@/router.js';

const modules = vi.hoisted(() => new Set<string>());
const loadRestrictedPage = vi.hoisted(() => vi.fn(() => ({ __esModule: true, default: { template: '<h1>Restricted page</h1>' } })));
vi.mock('@/i.js', () => ({ $i: null, iAmModerator: false }));
vi.mock('@/instance.js', () => ({ instance: {} }));
vi.mock('@/pages/share.vue', loadRestrictedPage);
vi.mock('@/pages/install-extensions.vue', loadRestrictedPage);
vi.mock('@/pages/welcome.vue', () => ({ __esModule: true, default: { template: '<h1>Sign in</h1>' } }));
vi.mock('@/pages/_error_.vue', () => ({ default: { template: '<h1>Failed to load</h1>' } }));
vi.mock('@/pages/not-found.vue', () => ({ default: { props: ['showLoginPopup'], template: '<h1>Not found</h1>' } }));
vi.mock('@/composables/use-route-scroll-restoration.js', () => ({ useRouteScrollRestoration: vi.fn() }));
vi.mock('@/preferences.js', () => ({ prefer: { s: { numberOfPageCache: 4 } } }));
vi.mock('@/pages/articles/index.vue', () => {
	modules.add('articles');
	return { __esModule: true, default: { template: '<section><h1>Articles</h1><NestedRouterView/></section>' } };
});
vi.mock('@/pages/articles/list.vue', () => {
	modules.add('list');
	return { __esModule: true, default: { props: ['tab', 'categoryId'], template: '<p>Article list {{ categoryId }} {{ tab }}</p>' } };
});
vi.mock('@/pages/timeline/index.vue', () => {
	modules.add('timeline');
	return { __esModule: true, default: { template: '<section><h1>Timeline</h1><NestedRouterView/></section>' } };
});
vi.mock('@/pages/timeline.vue', () => {
	modules.add('feed');
	return { __esModule: true, default: { props: ['initialTab'], template: '<p>Feed {{ initialTab }}</p>' } };
});

afterEach(cleanup);

function renderRoute(router: Router) {
	return render(RouterView, {
		props: { router },
		global: {
			components: { NestedRouterView },
			stubs: { MkLoading: { template: '<span data-loading-visible/>' } },
		},
	});
}

test.each(['/share', '/auth/token', '/oauth/authorize', '/miauth/session', '/signup-complete/code', '/verify-email/code', '/install-extensions'])('resolves the standalone page %s', path => {
	const router = new Nirax(ROUTE_DEF, path, true, NotFoundPage);
	router.init();
	expect(router.isNotFoundRoute()).toBe(false);
	expect(router.getCurrentFullPath()).toBe(path);
});

test.each(['/share?text=example#post', '/install-extensions/?url=example'])('closed browsing renders only the guest entrance for %s', async path => {
	instance.loginRequired = true;
	try {
		const router = new Nirax(ROUTE_DEF, path, false, NotFoundPage, undefined, url => requiresSiteLogin(url, false, instance.loginRequired) ? guestEntrance : undefined);
		router.init();
		expect(router.current.route).toBe(guestEntrance);
		expect(router.getCurrentFullPath()).toBe(path);
		await renderRoute(router).findByText('Sign in');
		expect(loadRestrictedPage).not.toHaveBeenCalled();
		router.pushByPath('/share/unknown');
		expect(router.current.route).toBe(guestEntrance);
	} finally {
		instance.loginRequired = false;
	}
});

test.each(['/', '/timeline', '/share/unknown'])('shows the guest entrance for %s on a closed site', path => {
	const router = new Nirax(ROUTE_DEF, path, false, NotFoundPage, undefined, url => requiresSiteLogin(url, false, true) ? guestEntrance : undefined);
	router.init();
	expect(router.current.route).toBe(guestEntrance);
	expect(router.getCurrentFullPath()).toBe(path);
});

test.each(['/about', '/privacy-policy', '/terms-of-service'])('allows public document %s on a closed site', path => {
	const router = new Nirax(ROUTE_DEF, path, false, NotFoundPage, undefined, url => requiresSiteLogin(url, false, true) ? guestEntrance : undefined);
	router.init();
	expect(router.current.route.path).toBe(path);
	expect(router.isNotFoundRoute()).toBe(false);
});

test('loads article and timeline components only when their route is rendered', async () => {
	expect([...modules]).toEqual([]);
	const router = new Nirax(ROUTE_DEF, '/?tab=latest', false, NotFoundPage);
	router.init();
	expect([...modules]).toEqual([]);
	const view = renderRoute(router);
	await view.findByText('Article list latest');
	expect(modules).toEqual(new Set(['articles', 'list']));
	router.pushByPath('/articles/category/news?tab=latest');
	await view.findByText('Article list news latest');
	expect(modules).toEqual(new Set(['articles', 'list']));
	router.pushByPath('/timeline?tab=local');
	await view.findByText('Feed local');
	expect(modules).toEqual(new Set(['articles', 'list', 'timeline', 'feed']));
	router.back();
	await view.findByText('Article list news latest');
});

test.each(['/community-ranking', '/shop', '/membership'])('guests can open the public page %s', path => {
	const router = new Nirax(ROUTE_DEF, path, false, NotFoundPage);
	router.init();
	expect(router.current.route.path).toBe(path);
	expect(router.current.route.notFound).not.toBe(true);
	expect('component' in router.current.route && router.current.route.component).not.toBe(NotFoundPage);
});

test.each(['/checkin', '/cart', '/coupons', '/my', '/settings', '/admin/overview', '/admin/system-webhook', '/chat'])('account pages keep their URL and request login for guests: %s', path => {
	const router = new Nirax(ROUTE_DEF, path, false, NotFoundPage);
	router.init();
	expect(router.getCurrentFullPath()).toBe(path);
	expect(router.current.route.notFound).not.toBe(true);
	expect(router.current.props.get('showLoginPopup')).toBe(true);
	expect('component' in router.current.route && router.current.route.component).toBe(NotFoundPage);
	expect(router.current.child).toBeUndefined();
});

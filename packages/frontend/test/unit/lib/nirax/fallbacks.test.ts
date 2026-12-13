/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { assert, describe, test } from 'vitest';
import { requiresSiteLogin } from 'i18n/const';
import { createRouter, homeComponent, loginFallbackComponent, routes } from './fixture.js';
import { Nirax } from '@/lib/nirax.js';

describe('[NIRAX] フォールバック', () => {
	test('pushの際、ページが見つからなかったらforcePushを発火する', () => {
		const router = createRouter('/');
		const forcePushes: string[] = [];

		router.addListener('forcePush', ctx => {
			forcePushes.push(ctx.fullPath);
			assert.strictEqual(ctx.onInit, false);
		});

		router.init();

		router.pushByPath('/missing');

		assert.deepStrictEqual(forcePushes, ['/missing']);
		assert.strictEqual(router.getCurrentFullPath(), '/');
		assert.strictEqual(router.current.route.path, '/');
	});

	test('replaceの際、ページが見つからなかったらforceReplaceを発火する', () => {
		const router = createRouter('/');
		const forceReplacements: string[] = [];

		router.addListener('forceReplace', ctx => {
			forceReplacements.push(ctx.fullPath);
			assert.strictEqual(ctx.onInit, false);
		});

		router.init();

		router.replaceByPath('/also-missing');

		assert.deepStrictEqual(forceReplacements, ['/also-missing']);
		assert.strictEqual(router.getCurrentFullPath(), '/');
		assert.strictEqual(router.current.route.path, '/');
	});

	test('初期ページが見つからない場合でも初回はforceReplaceを発火しない', () => {
		const router = createRouter('/missing');
		const forceReplacements: string[] = [];

		router.addListener('forceReplace', ctx => {
			forceReplacements.push(ctx.fullPath);
			assert.strictEqual(ctx.onInit, true);
		});

		router.init();

		assert.deepStrictEqual(forceReplacements, []); // 初回はforceReplaceを発火しない
		assert.strictEqual(router.getCurrentFullPath(), '/missing');
		assert.strictEqual(router.current.route.path, '/:(*)');
	});

	test('初期ページが見つからない場合でも、initで明示した場合はforceReplaceを発火する', () => {
		const router = createRouter('/missing');
		const forceReplacements: string[] = [];

		router.addListener('forceReplace', ctx => {
			forceReplacements.push(ctx.fullPath);
			assert.strictEqual(ctx.onInit, true);
		});

		router.init({ forceReplace: true });

		assert.deepStrictEqual(forceReplacements, ['/missing']);
		assert.strictEqual(router.getCurrentFullPath(), '/missing');
		assert.strictEqual(router.current.route.path, '/:(*)');
	});

	test('initializes the current history entry with the normalized document path', () => {
		const router = createRouter('/posts/42?loginId=old&from=mail#pswp');
		const before = router.navigationRef.value.entryId;
		const replacements: string[] = [];
		router.addListener('replace', event => replacements.push(event.fullPath));
		router.init({ fullPath: '/posts/42?from=mail' });
		assert.deepStrictEqual(replacements, ['/posts/42?from=mail']);
		assert.strictEqual(router.getCurrentFullPath(), '/posts/42?from=mail');
		assert.strictEqual(router.current.props.get('source'), 'mail');
		assert.deepStrictEqual(router.historyRef.value, [{ entryId: before, resolved: router.current }]);
	});

	test('private pages request login on the not-found view', () => {
		const router = createRouter('/', false);

		router.init();

		router.pushByPath('/private');

		assert.strictEqual(router.current.route.path, '/private');
		assert.ok('component' in router.current.route);
		assert.strictEqual(router.current.route.component, loginFallbackComponent);
		assert.notStrictEqual(router.current.route.notFound, true);
		assert.isTrue(router.isNotFoundRoute());
		assert.isTrue(router.current.props.get('showLoginPopup'));
	});

	test.each([true, false])('guards nested private pages and preserves unknown children (private parent: %s)', privateParent => {
		const router = new Nirax([{
			path: '/account', component: homeComponent, loginRequired: privateParent, children: [
				{ path: '/profile', component: homeComponent, loginRequired: !privateParent, children: [{ path: '/', component: homeComponent }] },
				{ path: '/:(*)', component: homeComponent, notFound: true },
			],
		}], '/account/profile?tab=details#name', false, loginFallbackComponent);
		router.init();
		const blocked = privateParent ? router.current : router.current.child!;
		assert.ok('component' in blocked.route);
		assert.strictEqual(blocked.route.component, loginFallbackComponent);
		assert.notStrictEqual(blocked.route.notFound, true);
		assert.isTrue(blocked.props.get('showLoginPopup'));
		assert.isUndefined(blocked.child);
		assert.strictEqual(router.getCurrentFullPath(), '/account/profile?tab=details#name');
		router.pushByPath('/account/missing');
		assert.strictEqual(router.current.child?.route.notFound, true);
		router.back();
		assert.strictEqual(router.getCurrentFullPath(), '/account/profile?tab=details#name');
	});

	test('signed-in users retain the private page component', () => {
		const router = createRouter('/private', true);
		router.init();
		assert.strictEqual(router.current.route, routes.find(route => route.path === '/private'));
	});

	test('closed browsing keeps restricted and unknown URLs, but still resolves public documents', () => {
		const legal = { path: '/privacy-policy', component: homeComponent };
		const entrance = { path: '/', component: homeComponent };
		const router = new Nirax([legal, ...routes], '/old?from=mail#reply', false, loginFallbackComponent, undefined, path => requiresSiteLogin(path, false, true) ? entrance : undefined);
		router.init();
		assert.strictEqual(router.getCurrentFullPath(), '/old?from=mail#reply');
		for (const path of ['/posts/42?from=mail#reply', '/user/42/followers', '/welcome', '/privacy-policy/missing', '/new-route']) {
			router.pushByPath(path);
			assert.strictEqual(router.getCurrentFullPath(), path);
			assert.strictEqual(router.current.route, entrance);
			assert.isUndefined(router.current.route.notFound);
			assert.isUndefined(router.current.child);
		}
		router.pushByPath('/privacy-policy#section');
		assert.strictEqual(router.current.route, legal);
		router.back();
		assert.strictEqual(router.current.route, entrance);
		router.replaceByPath('/');
		assert.strictEqual(router.current.route, entrance);
	});

	test('closed browsing does not change member routes or turn a member 404 into a login prompt', () => {
		const router = new Nirax([...routes], '/posts/42', true, loginFallbackComponent, undefined, () => ({ path: '/', component: loginFallbackComponent }));
		router.init();
		assert.strictEqual(router.current.route, routes[1]);
		assert.strictEqual(router.resolve('/missing')?.route.path, '/:(*)');
	});

	test('closed browsing hides restricted route props and children', () => {
		const entrance = { path: '/', component: homeComponent, name: 'guest-entry' };
		const path = '/account/42?from=mail#reply';
		const router = new Nirax([{
			path: '/account/:id', loginRequired: true, component: loginFallbackComponent,
			children: [{ path: '/', component: loginFallbackComponent, query: { from: 'source' }, hash: 'section' }],
		}, ...routes], path, false, loginFallbackComponent, undefined, () => entrance);
		router.init();
		assert.strictEqual(router.current.route, entrance);
		assert.strictEqual(router.current.props.size, 0);
		assert.isUndefined(router.current.child);
		assert.strictEqual(router.getCurrentFullPath(), path);
		router.pushByPath('/posts/42?from=mail#reply');
		assert.strictEqual(router.current.route, entrance);
		assert.strictEqual(router.current.props.size, 0);
	});
});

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

		router.init(true); // forceReplaceを強制的に発火させる

		assert.deepStrictEqual(forceReplacements, ['/missing']);
		assert.strictEqual(router.getCurrentFullPath(), '/missing');
		assert.strictEqual(router.current.route.path, '/:(*)');
	});

	test('loginRequiredなルートではコンポーネントを差し替えてshowLoginPopupを設定する', () => {
		const router = createRouter('/', false);

		router.init();

		router.pushByPath('/private');

		assert.strictEqual(router.current.route.path, '/private');
		assert.ok('component' in router.current.route);
		assert.strictEqual(router.current.route.component, loginFallbackComponent);
		assert.strictEqual(router.current.props.get('showLoginPopup'), true);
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
});

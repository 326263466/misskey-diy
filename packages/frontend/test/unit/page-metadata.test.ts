/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { afterEach, describe, expect, test, vi } from 'vitest';
import { createApp, defineComponent, h, nextTick, provide, ref } from 'vue';
import { createHead, renderDOMHead } from '@unhead/vue/client';
import { DI } from '@/di.js';
import { Nirax } from '@/lib/nirax.js';
import { definePage, provideDocumentMetadata } from '@/page.js';
import type { Router } from '@/router.js';
import type { PageMetadata } from '@/page.js';
import type { App, Component } from 'vue';

vi.mock('@@/js/config.js', () => ({ instanceName: '测试站' }));
vi.mock('@@/js/locale.js', () => ({
	locale: { home: '首页', timeline: '时间线', _authPage: { welcomeTitle: '社区入口' } },
}));
vi.mock('@/instance.js', () => ({ instance: { articleCategories: [] } }));
vi.mock('@/utility/misskey-api.js', () => ({ getApiErrorStatus: () => undefined }));

const emptyPage = defineComponent(() => () => null);
const apps: App[] = [];

function createRouter(path = '/', extra: { guest?: boolean } = {}) {
	const router = new Nirax([
		{ path: '/', component: emptyPage },
		{ path: '/timeline', component: emptyPage },
		{ path: '/notes/:id', component: emptyPage },
		{ path: '/:(*)', component: emptyPage, notFound: true },
	], path, !extra.guest, emptyPage, undefined, extra.guest ? () => ({ path: '/', name: 'guest-entry', component: emptyPage }) : undefined);
	router.init();
	return router as unknown as Router;
}

function mountMetadata(router: Router, page: Component = emptyPage) {
	const head = createHead();
	const app = createApp(defineComponent(() => {
		provide(DI.router, router);
		provideDocumentMetadata(ref<PageMetadata | null>(null), router);
		return () => h(page);
	}));
	app.use(head);
	app.mount(document.createElement('div'));
	apps.push(app);
	return async () => {
		await nextTick();
		await renderDOMHead(head);
		expect(document.head.querySelectorAll('title')).toHaveLength(1);
		return document.title;
	};
}

afterEach(() => {
	for (const app of apps.splice(0)) app.unmount();
	document.title = '';
});

describe('document titles', () => {
	test.each(['测试站', '社区入口 - 测试站', '旧页面 - 测试站'])('replaces stale initial HTML title: %s', async initialTitle => {
		document.title = initialTitle;
		const router = createRouter();
		const title = mountMetadata(router);
		expect(await title()).toBe('首页 - 测试站');
		router.push('/timeline');
		expect(await title()).toBe('时间线 - 测试站');
		router.back();
		expect(await title()).toBe('首页 - 测试站');
	});

	test('active page data replaces the route fallback; inactive pages cannot replace the next title', async () => {
		const router = createRouter('/notes/one');
		const active = ref(true);
		const name = ref('加载中的帖子');
		const content = defineComponent(() => {
			definePage(() => ({ title: name.value }));
			return () => null;
		});
		const page = defineComponent(() => {
			provide(DI.pageActive, active);
			return () => h(content);
		});
		const title = mountMetadata(router, page);
		name.value = '动态帖子标题';
		expect(await title()).toBe('动态帖子标题 - 测试站');
		active.value = false;
		router.push('/timeline');
		name.value = '离开的帖子后来更新了';
		expect(await title()).toBe('时间线 - 测试站');
	});

	test('a route window does not change the document title', async () => {
		const page = defineComponent(() => {
			provide(DI.router, createRouter('/notes/window'));
			return () => h(defineComponent(() => {
				definePage({ title: '窗口中的帖子' });
				return () => null;
			}));
		});
		const title = mountMetadata(createRouter('/timeline'), page);
		expect(await title()).toBe('时间线 - 测试站');
	});

	test('guest entrance uses its own label; an authenticated missing route uses a standalone 404', async () => {
		const guestTitle = mountMetadata(createRouter('/not-a-route', { guest: true }));
		expect(await guestTitle()).toBe('社区入口 - 测试站');
		const memberTitle = mountMetadata(createRouter('/not-a-route'));
		expect(await memberTitle()).toBe('404');
	});
});

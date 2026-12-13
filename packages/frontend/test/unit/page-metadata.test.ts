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
	locale: { notFound: '未找到', home: '首页', timeline: '时间线', noteDetails: '帖子详情', _authPage: { welcomeTitle: '社区入口' } },
}));
vi.mock('@/instance.js', () => ({ instance: { articleCategories: [] } }));

const emptyPage = defineComponent(() => () => null);
const notFoundPage = defineComponent(() => () => null);
const apps: App[] = [];

function createRouter(path = '/', extra: { guest?: boolean } = {}) {
	const router = new Nirax([
		{ path: '/', component: emptyPage },
		{ path: '/timeline', component: emptyPage },
		{ path: '/notes/:id', pageQuery: ['commentPage'], component: emptyPage },
		{ path: '/@:acct', name: 'user', component: emptyPage, children: [{ path: '/:page?', component: emptyPage }] },
		{ path: '/admin', component: notFoundPage },
		{ path: '/:(*)', component: notFoundPage, notFound: true },
	], path, !extra.guest, notFoundPage, undefined, extra.guest ? () => ({ path: '/', name: 'guest-entry', component: emptyPage }) : undefined);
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
	document.querySelector('title')?.remove();
	window.history.replaceState(null, '', '/');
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
			definePage(() => ({ title: name.value, documentTitle: name.value }));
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

	test('guest entrance uses its own label; an authenticated missing route uses the localized not-found title', async () => {
		const guestTitle = mountMetadata(createRouter('/not-a-route', { guest: true }));
		expect(await guestTitle()).toBe('社区入口 - 测试站');
		const memberTitle = mountMetadata(createRouter('/not-a-route'));
		expect(await memberTitle()).toBe('未找到 - 测试站');
	});

	test('a forbidden route uses the localized not-found title', async () => {
		const router = createRouter('/admin');
		const title = mountMetadata(router);
		expect(await title()).toBe('未找到 - 测试站');
		router.push('/timeline');
		expect(await title()).toBe('时间线 - 测试站');
		router.back();
		expect(await title()).toBe('未找到 - 测试站');
	});

	test('a page error overrides the route title until the page recovers', async () => {
		const failed = ref(true);
		const page = defineComponent(() => {
			definePage(() => failed.value ? { title: '错误', documentTitle: '错误' } : { title: '时间线' });
			return () => null;
		});
		const title = mountMetadata(createRouter('/timeline'), page);
		expect(await title()).toBe('错误 - 测试站');
		failed.value = false;
		expect(await title()).toBe('时间线 - 测试站');
	});

	test('retains the initial 404 while a matched note route loads and reports a missing note', async () => {
		window.history.replaceState(null, '', '/notes/missing?commentPage=2');
		document.title = '未找到 - 测试站';
		const element = document.querySelector('title')!;
		element.dataset.pageTitle = '未找到';
		const state = ref<PageMetadata>({ title: '帖子详情', documentTitle: null });
		const page = defineComponent(() => {
			definePage(state);
			return () => null;
		});
		const router = createRouter('/notes/missing?commentPage=2');
		const title = mountMetadata(router, page);
		expect(await title()).toBe('未找到 - 测试站');
		state.value = { title: '未找到', documentTitle: '未找到' };
		expect(await title()).toBe('未找到 - 测试站');
		router.replacePageQuery({ commentPage: '3' });
		expect(router.getCurrentFullPath()).toBe('/notes/missing?commentPage=3');
		expect(await title()).toBe('未找到 - 测试站');
		state.value = { title: '帖子详情', documentTitle: '帖子详情' };
		expect(await title()).toBe('帖子详情 - 测试站');
	});

	test('keeps the profile title between tabs and clears it for another user', async () => {
		const router = createRouter('/@alice');
		const page = defineComponent(() => {
			definePage({ title: 'Alice', documentTitle: 'Alice 的主页' });
			return () => null;
		});
		const title = mountMetadata(router, page);
		expect(await title()).toBe('Alice 的主页 - 测试站');
		router.pushByPath('/@alice/notes');
		expect(await title()).toBe('Alice 的主页 - 测试站');
		router.pushByPath('/@bob');
		expect(await title()).toBe('测试站');
	});

	test('uses the initial HTML title once and waits for note data on subsequent navigation', async () => {
		window.history.replaceState(null, '', '/notes/one');
		document.title = '帖子详情 - 测试站';
		document.querySelector('title')!.dataset.pageTitle = '帖子详情';
		const router = createRouter('/notes/one');
		const title = mountMetadata(router);
		expect(await title()).toBe('帖子详情 - 测试站');
		router.pushByPath('/notes/missing');
		expect(await title()).toBe('测试站');
		router.push('/timeline');
		expect(await title()).toBe('时间线 - 测试站');
	});

	test('formats normal content once, even when it has the same name as an error', async () => {
		const name = ref('未找到');
		const page = defineComponent(() => {
			definePage(() => ({ title: name.value, documentTitle: name.value }));
			return () => null;
		});
		const title = mountMetadata(createRouter('/notes/one'), page);
		expect(await title()).toBe('未找到 - 测试站');
		name.value = '文章 - 测试站';
		expect(await title()).toBe('文章 - 测试站');
	});
});

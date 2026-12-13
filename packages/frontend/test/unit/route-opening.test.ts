/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { afterEach, expect, test, vi } from 'vitest';
import { cleanup, fireEvent, render, waitFor } from '@testing-library/vue';
import { defineAsyncComponent, defineComponent, h, nextTick } from 'vue';
import RouterView from '@/components/global/RouterView.vue';
import NestedRouterView from '@/components/global/NestedRouterView.vue';
import { Nirax } from '@/lib/nirax.js';
import type { Router } from '@/router.js';

vi.mock('@/composables/use-route-scroll-restoration.js', () => ({ useRouteScrollRestoration: vi.fn() }));
vi.mock('@/preferences.js', () => ({ prefer: { s: { numberOfPageCache: 4 } } }));

afterEach(cleanup);

test.each([false, true])('a delayed route replaces the old page while preserving its cache (nested: %s)', async (nested) => {
	const home = defineComponent(() => () => h('input', { 'aria-label': 'Home draft' }));
	const editor = defineComponent(() => () => h('input', { 'aria-label': 'Editor' }));
	const chunk = Promise.withResolvers<typeof editor>();
	const routes = [
		{ path: '/', component: home },
		{ path: '/editor', component: defineAsyncComponent(() => chunk.promise) },
	];
	const shell = defineComponent(() => () => h('div', [h('nav', 'Workspace menu'), h(NestedRouterView)]));
	const prefix = nested ? '/workspace' : '';
	const router = new Nirax(nested ? [{ path: prefix, component: shell, children: routes }] : routes, `${prefix}/`, true, home);
	router.init();
	const view = render(RouterView, {
		props: { router: router as unknown as Router },
		global: { stubs: { MkLoading: {
			props: { page: Boolean, fillHeight: Boolean },
			template: '<span data-loading-visible :data-fills-page="page && fillHeight" />',
		} } },
	});
	const previous = await view.findByRole('textbox', { name: 'Home draft' });
	await fireEvent.update(previous, 'Keep this draft');
	router.pushByPath(`${prefix}/editor`);
	await nextTick();
	expect(view.container.querySelector('[data-content-loading][data-loading-visible]')?.getAttribute('data-fills-page')).toBe('true');
	expect(view.container.querySelector('[role="dialog"]')).toBeNull();
	expect(previous.isConnected).toBe(false);
	if (nested) expect(view.getByRole('navigation').textContent).toBe('Workspace menu');
	chunk.resolve(editor);
	await waitFor(() => expect(view.getByRole('textbox', { name: 'Editor' })).toBeTruthy());
	expect(view.container.querySelector('[data-loading-visible]')).toBeNull();
	expect(view.container.querySelector('[data-content-loading]')).toBeNull();
	router.back();
	await waitFor(() => expect(view.getByRole('textbox', { name: 'Home draft' })).toBe(previous));
	expect((previous as HTMLInputElement).value).toBe('Keep this draft');
});

test('leaving a pending route prevents its late result from replacing the current page', async () => {
	const home = defineComponent(() => () => h('h1', 'Home'));
	const announcements = defineComponent(() => () => h('h1', 'Announcements'));
	const channels = defineComponent(() => () => h('h1', 'Channels'));
	const chunk = Promise.withResolvers<typeof announcements>();
	const router = new Nirax([
		{ path: '/', component: home },
		{ path: '/announcements', component: defineAsyncComponent(() => chunk.promise) },
		{ path: '/channels', component: channels },
	], '/', true, home);
	router.init();
	const view = render(RouterView, {
		props: { router: router as unknown as Router },
		global: { stubs: { MkLoading: { template: '<span data-loading-visible />' } } },
	});
	await view.findByRole('heading', { name: 'Home' });
	router.pushByPath('/announcements');
	await nextTick();
	expect(view.queryByRole('heading', { name: 'Home' })).toBeNull();
	expect(view.container.querySelector('[data-content-loading]')).not.toBeNull();
	router.pushByPath('/channels');
	await view.findByRole('heading', { name: 'Channels' });
	chunk.resolve(announcements);
	await new Promise<void>(resolve => setTimeout(resolve, 0));
	expect(view.getByRole('heading', { name: 'Channels' })).toBeTruthy();
	expect(view.queryByRole('heading', { name: 'Announcements' })).toBeNull();
	expect(view.container.querySelector('[data-content-loading]')).toBeNull();
});

/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { afterEach, expect, test, vi } from 'vitest';
import { cleanup, render, waitFor } from '@testing-library/vue';
import { defineAsyncComponent, defineComponent, h, nextTick } from 'vue';
import RouterView from '@/components/global/RouterView.vue';
import { Nirax } from '@/lib/nirax.js';
import type { Router } from '@/router.js';

vi.mock('@/composables/use-route-scroll-restoration.js', () => ({ useRouteScrollRestoration: vi.fn() }));
vi.mock('@/page.js', () => ({ getPageResourceStatus: vi.fn() }));
vi.mock('@/preferences.js', () => ({ prefer: { s: { numberOfPageCache: 4 } } }));

afterEach(cleanup);

test('a delayed route has no loading dialog and does not leave the old page actionable', async () => {
	const home = defineComponent(() => () => h('button', 'Home action'));
	const editor = defineComponent(() => () => h('input', { 'aria-label': 'Editor' }));
	const chunk = Promise.withResolvers<typeof editor>();
	const router = new Nirax([
		{ path: '/', component: home },
		{ path: '/editor', component: defineAsyncComponent(() => chunk.promise) },
	], '/', true, home);
	router.init();
	const view = render(RouterView, {
		props: { router: router as unknown as Router },
		global: { stubs: { MkLoading: { template: '<span data-loading-visible />' } } },
	});
	const previous = await view.findByText('Home action');
	router.pushByPath('/editor');
	await nextTick();
	expect(view.container.querySelector('[data-loading-visible]')).toBeNull();
	expect(view.container.querySelector('[data-content-loading]')).not.toBeNull();
	expect(previous.isConnected && !previous.closest('[inert]')).toBe(false);
	chunk.resolve(editor);
	await waitFor(() => expect(view.getByRole('textbox', { name: 'Editor' })).toBeTruthy());
	expect(view.container.querySelector('[data-loading-visible]')).toBeNull();
	expect(view.container.querySelector('[data-content-loading]')).toBeNull();
});

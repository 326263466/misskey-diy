/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { expect, test } from './fixtures.js';
import {
	// const
	BASE_URL,
	// utils
	resetState, registerUser,
	// page utils
	signIn, closeUserSetupDialogIfVisible,
} from './utils.js';

test('opens policy links in a new tab and reserves the five-dot splash for document reloads', async ({ page }) => {
	await page.addInitScript(() => {
		new MutationObserver(records => {
			for (const { addedNodes } of records) {
				for (const node of addedNodes) {
					if (node instanceof HTMLElement && node.id === 'splash') {
						document.documentElement.dataset.splashDots = String(node.querySelectorAll('.dot').length);
					}
				}
			}
		}).observe(document, { childList: true, subtree: true });
	});
	await page.goto('/about');
	const article = page.locator('#misskey_app article');
	await expect(article.locator('h1')).toBeVisible();
	const firstDocument = await page.evaluate(() => performance.timeOrigin);
	const splashDots = () => page.locator('html').getAttribute('data-splash-dots');
	expect(await splashDots()).toBeNull();

	const [policy] = await Promise.all([
		page.waitForEvent('popup'),
		article.locator('a[href="/privacy-policy"]').first().click(),
	]);
	await expect(policy).toHaveURL(/\/privacy-policy$/);
	await expect(policy.locator('#misskey_app article a[href="/terms-of-service"]').first()).toBeVisible();
	await expect(page).toHaveURL(/\/about$/);
	expect(await page.evaluate(() => performance.timeOrigin)).toBe(firstDocument);
	expect(await splashDots()).toBeNull();

	await page.reload();
	await expect(article.locator('h1')).toBeVisible();
	expect(await splashDots()).toBe('5');
	await expect(page.locator('#splash')).toHaveCount(0);
});

test.describe('Router transition', () => {
	test.beforeAll(async () => {
		await resetState();
		await registerUser('admin', 'pass', true);
		await registerUser('alice', 'alice1234');
	});

	test.beforeEach(async ({ page }) => {
		await signIn(page, 'alice', 'alice1234');

		// 表示に時間がかかるのでデフォルト秒数だとタイムアウトする。少し待つ
		await page.waitForTimeout(1000);

		await closeUserSetupDialogIfVisible(page);
	});

	test('scrolls the settings menu up to the header and down to its last item independently', async ({ page }) => {
		await page.setViewportSize({ width: 1360, height: 700 });
		await page.goto('/settings/profile');
		const menu = page.locator('._pageNavigationViewport > nav');
		await expect(menu).toBeVisible();
		const measure = () => menu.evaluate(nav => {
			const route = nav.closest<HTMLElement>('._routeViewport')!;
			const view = route.getBoundingClientRect();
			const card = nav.getBoundingClientRect();
			return {
				x: card.left + card.width / 2, top: card.top, bottom: card.bottom, viewportTop: view.top, viewportBottom: view.bottom,
				contentAtTop: nav.contains(document.elementFromPoint(card.left + card.width / 2, view.top + 2)),
				pageScroll: route.scrollTop,
			};
		});
		const start = await measure();
		const headerBottom = await page.getByRole('banner').evaluate(header => header.getBoundingClientRect().bottom);
		expect(start.top - headerBottom).toBeCloseTo(16, 0);
		await page.mouse.move(start.x, start.top + 50);
		await page.mouse.wheel(0, 240);
		await expect.poll(measure).toMatchObject({ contentAtTop: true, pageScroll: start.pageScroll });
		await page.mouse.wheel(0, 10000);
		await expect.poll(async () => start.viewportBottom - (await measure()).bottom).toBeCloseTo(16, 0);
		await page.mouse.wheel(0, -10000);
		await expect.poll(measure).toMatchObject({ top: start.top, pageScroll: start.pageScroll });
	});

	test.describe('Redirect', () => {
		test('redirect to user profile', async ({ page }) => {
			await page.goto(`${BASE_URL}/redirect-test`);
			await page.waitForURL('**/@alice');
		});
	});
});

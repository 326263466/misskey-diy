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

	test.describe('Redirect', () => {
		test('redirect to user profile', async ({ page }) => {
			await page.goto(`${BASE_URL}/redirect-test`);
			await page.waitForURL('**/@alice');
		});
	});
});

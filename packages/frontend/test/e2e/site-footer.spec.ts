/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { expect, test } from './fixtures.js';

test.use({ viewport: { width: 1440, height: 800 } });

for (const [layout, count] of [
	['desktop', 0], ['desktop', 1], ['desktop', 10],
	['stacked', 1], ['stacked', 10], ['mobile', 10],
] as const) {
	test(`keeps the ${layout} page edges around ${count} announcement(s)`, async ({ page }) => {
		if (layout === 'mobile') await page.setViewportSize({ width: 390, height: 760 });
		if (layout === 'stacked') {
			await page.addInitScript(() => localStorage.setItem('preferences', JSON.stringify({
				id: 'layout-test', version: '', type: 'main', name: '', modifiedAt: 0,
				preferences: { 'experimental.stackingRouterView': [[{}, true, {}]] },
			})));
		}
		const items = Array.from({ length: count }, (_, index) => ({
			id: `announcement${index}`, title: `Announcement ${index}`, text: 'Community update', createdAt: '2026-01-01T00:00:00Z',
		}));
		await page.route('**/api/announcements', route => {
			const active = route.request().postDataJSON().isActive;
			return route.fulfill({ json: { items: active ? items : [], total: active ? count : 0, page: 1 } });
		});
		await page.goto('/announcements');
		const main = page.getByRole('main');
		const cards = main.getByRole('article');
		const surfaces = count > 0 ? cards : main.locator('div:has(> ._emptyStateText)');
		const footer = layout === 'mobile' ? page.getByRole('navigation').filter({ has: page.locator('button i.ti-menu-2') }) : page.getByRole('contentinfo');
		await expect(cards).toHaveCount(count);
		await expect(surfaces.first()).toBeVisible();
		if (layout === 'stacked') await expect(main.locator('[data-page-path="/announcements"]')).toBeVisible();
		const headerBottom = await page.getByRole('banner').evaluate(header => header.getBoundingClientRect().bottom);
		expect(await surfaces.first().evaluate(el => el.getBoundingClientRect().top) - headerBottom).toBeCloseTo(16, 0);
		if (count > 1) {
			if (layout !== 'mobile') await expect(footer).not.toBeInViewport();
			await page.mouse.move(page.viewportSize()!.width / 2, 400);
			await page.mouse.wheel(0, 5000);
		}
		if (layout !== 'mobile') {
			await expect.poll(() => footer.evaluate(el => Math.abs(el.getBoundingClientRect().bottom - window.innerHeight))).toBeLessThan(1);
		}
		const gap = async () => await footer.evaluate(el => el.getBoundingClientRect().top) - await surfaces.last().evaluate(el => el.getBoundingClientRect().bottom);
		if (count <= 1) expect(await gap()).toBeGreaterThan(16);
		else await expect.poll(async () => Math.abs(await gap() - 16)).toBeLessThan(1);
	});
}

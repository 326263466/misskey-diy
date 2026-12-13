/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { expect, test } from './fixtures.js';

test.use({ viewport: { width: 1440, height: 550 } });

for (const articleCount of [1, 16]) {
	test(`scrolls the full home sidebar independently beside ${articleCount} article(s)`, async ({ page }) => {
		const articles = Array.from({ length: articleCount }, (_, index) => ({
			id: `article${index}`, title: `Layout article ${index}`, createdAt: '2026-01-01T00:00:00.000Z',
			content: [{ type: 'markdown', text: 'An article for the scroll test.' }],
			userId: 'author', user: { id: 'author', name: 'Author', username: 'author', host: null, emojis: {} },
		}));
		await page.routeWebSocket('**/streaming*', () => {});
		await page.route('**/api/articles/list', route => {
			const { sinceId, untilId } = route.request().postDataJSON();
			return route.fulfill({ json: sinceId || untilId ? [] : articles });
		});
		await page.route('**/api/pages/show', route => route.fulfill({ json: articles.find(article => article.id === route.request().postDataJSON().pageId) }));
		await page.route('**/api/announcements', route => route.fulfill({ json: { items: [] } }));
		await page.route('**/api/checkin/ranking', route => route.fulfill({ json: { items: [] } }));
		await page.route('**/api/channels/featured', route => route.fulfill({ json: { items: [], total: 0 } }));
		await page.route('**/api/hashtags/trend*', route => route.fulfill({ json: Array.from({ length: 5 }, (_, index) => ({
			tag: `topic${index + 1}`, usersCount: 5, totalUsersCount: 5, chart: [],
		})) }));
		await page.goto('/?tab=latest');

		const firstArticle = page.getByRole('heading', { name: articles[0].title, exact: true });
		const topics = page.getByTestId('mkw-trends');
		const lastTopic = topics.getByRole('link', { name: /#topic5/ });
		const firstCard = page.getByRole('region').filter({ has: page.locator('a[href="/announcements"]') });
		const firstCardLink = firstCard.locator('a[href="/announcements"]');
		const footer = page.getByRole('contentinfo');
		await expect(firstArticle).toBeVisible();
		await expect(lastTopic).toBeAttached();
		const articleBox = (await firstArticle.boundingBox())!;
		const topicBox = (await topics.boundingBox())!;
		const articleX = articleBox.x + articleBox.width / 2;
		const sidebarX = topicBox.x + topicBox.width / 2;
		const topOf = (element: typeof firstArticle) => element.evaluate(el => el.getBoundingClientRect().top);
		const headerBottom = await page.getByRole('banner').evaluate(header => header.getBoundingClientRect().bottom);
		expect(await topOf(firstCard) - headerBottom).toBeCloseTo(16, 0);

		await page.mouse.move(sidebarX, 200);
		await page.mouse.wheel(0, 48);
		await expect.poll(() => topOf(topics)).toBeLessThan(topicBox.y - 20);
		await expect.poll(() => firstCard.evaluate((card, point) => card.contains(document.elementFromPoint(point.x, point.y)), { x: sidebarX, y: headerBottom + 1 })).toBe(true);
		expect(await topOf(firstArticle)).toBeCloseTo(articleBox.y, 0);
		await page.mouse.wheel(0, 2000);
		await expect(lastTopic).toBeInViewport({ ratio: 1 });
		expect(await topOf(firstArticle)).toBeCloseTo(articleBox.y, 0);
		await page.mouse.wheel(0, -2000);
		await expect.poll(() => topOf(topics)).toBeCloseTo(topicBox.y, 0);
		expect(await topOf(firstArticle)).toBeCloseTo(articleBox.y, 0);

		await page.mouse.move(articleX, 220);
		await page.mouse.wheel(0, 5000);
		await expect(footer).toBeInViewport({ ratio: 0.99 });
		await expect(lastTopic).toBeInViewport({ ratio: 1 });
		const cardBottom = await topics.evaluate(card => {
			const { left, width, bottom } = card.getBoundingClientRect();
			return card.contains(document.elementFromPoint(left + width / 2, bottom - 1)) ? bottom : null;
		});
		expect(cardBottom).not.toBeNull();
		expect(Math.abs(await topOf(footer) - cardBottom! - 16)).toBeLessThan(1);

		await page.mouse.move(sidebarX, 200);
		await page.mouse.wheel(0, -5000);
		await expect(firstCardLink).toBeInViewport({ ratio: 1 });
		await page.mouse.wheel(0, 5000);
		await expect(lastTopic).toBeInViewport({ ratio: 1 });

		if (articleCount > 1) {
			const articleTop = await topOf(firstArticle);
			const topicsAtBottom = await topOf(topics);
			await page.mouse.wheel(0, -100);
			await expect.poll(() => topOf(topics)).toBeGreaterThan(topicsAtBottom + 50);
			expect(await topOf(firstArticle)).toBeCloseTo(articleTop, 0);
			const topicsTop = await topOf(topics);
			await page.getByRole('banner').locator('a[href="/timeline"]').click();
			await expect(page.locator('main a[href="/community-ranking"]')).toBeVisible();
			await page.goBack();
			await expect(page).toHaveURL(/\/\?tab=latest$/);
			await expect.poll(() => topOf(firstArticle)).toBeCloseTo(articleTop, 0);
			await expect.poll(() => topOf(topics)).toBeCloseTo(topicsTop, 0);
		}
	});
}

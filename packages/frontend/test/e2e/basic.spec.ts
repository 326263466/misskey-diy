/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { expect, test } from './fixtures.js';
import {
	// const
	ADMIN_SETUP_PASSWORD, BASE_URL, DEFAULT_INVITATION_CODE,
	// locator helper
	locateMkInput, locateMkTextarea,
	// utils
	registerUser, resetState, visitHome, closeUserSetupDialog, postNote,
	// page utils
	waitApiResponse, signIn,
} from './utils.js';
import type { RegisteredUser } from './utils.js';

test.describe('Before setup instance', () => {
	test.beforeEach(async ({ request }) => {
		await resetState();
	});

	test('successfully loads', async ({ page }) => {
		await visitHome(page);
	});

	test('setup instance', async ({ page }) => {
		await visitHome(page);

		await locateMkInput(page, 'admin-initial-password').fill(ADMIN_SETUP_PASSWORD);
		await locateMkInput(page, 'admin-username').fill('admin');
		await locateMkInput(page, 'admin-password').fill('admin1234');

		const signupResponse = waitApiResponse(page, '/api/admin/accounts/create');
		await page.getByTestId('admin-ok').click();
		await signupResponse;

		await page.getByTestId('next').click();
		await locateMkInput(page, 'server-setup-server-name').fill('Testskey');
		const updateMetaResponse = waitApiResponse(page, '/api/admin/update-meta');
		await page.getByTestId('server-setup-wizard-apply').click();
		await updateMetaResponse;
	});
});

test.describe('After setup instance', () => {
	let admin: RegisteredUser;

	test.beforeEach(async () => {
		await resetState();
		admin = await registerUser('admin', 'pass', true);
	});

	test('successfully loads', async ({ page }) => {
		await visitHome(page);
	});

	test('signup', async ({ page }) => {
		const rule = 'Respect other members.';
		const update = await page.request.post(`${BASE_URL}/api/admin/update-meta`, {
			data: { i: admin.token, serverRules: [rule] },
		});
		await expect(update).toBeOK();
		await visitHome(page);
		await page.getByRole('button', { name: /^sign up$/i }).first().click();
		const dialog = page.getByTestId('auth-dialog');
		await expect(dialog.getByTestId('signup-username')).toBeVisible();
		await dialog.getByTestId('auth-switch-mode').click();
		await expect(dialog.getByTestId('signin-username')).toBeVisible();
		await dialog.getByTestId('auth-switch-mode').click();
		const username = locateMkInput(page, 'signup-username');
		const consent = page.getByTestId('signup-consent');
		const submit = page.getByTestId('signup-submit');
		await expect(consent).not.toBeChecked();
		await username.fill('alice');
		await locateMkInput(page, 'signup-password').fill('alice1234');
		await locateMkInput(page, 'signup-password-retype').fill('alice1234');
		await locateMkInput(page, 'signup-invitation-code').fill(DEFAULT_INVITATION_CODE);
		const agreement = page.getByTestId('signup-user-agreement');
		const privacy = dialog.getByRole('link', { name: 'Privacy Policy' });
		await expect(dialog.getByText(rule)).toBeHidden();
		await expect(agreement).toHaveAttribute('href', '/terms-of-service');
		await expect(privacy).toHaveAttribute('href', '/privacy-policy');
		const termsPageOpened = page.waitForEvent('popup');
		await agreement.click();
		const termsPage = await termsPageOpened;
		await expect(termsPage).toHaveURL(`${BASE_URL}/terms-of-service`);
		await expect(termsPage.getByText(rule)).toBeVisible();
		await termsPage.close();
		const privacyPageOpened = page.waitForEvent('popup');
		await privacy.click();
		const privacyPage = await privacyPageOpened;
		await expect(privacyPage).toHaveURL(`${BASE_URL}/privacy-policy`);
		await privacyPage.close();
		await expect(username).toHaveValue('alice');
		await expect(consent).not.toBeChecked();
		await expect(submit).toBeDisabled();
		await consent.check();
		await expect(submit).toBeEnabled();
		await consent.uncheck();
		await expect(submit).toBeDisabled();
		await consent.check();

		const signupResponse = page.waitForResponse(response => response.url().endsWith('/api/signup'));
		await submit.click();
		expect((await signupResponse).ok()).toBe(true);
	});

	test('signup with duplicated username', async ({ page }) => {
		await registerUser('alice', 'alice1234');
		await visitHome(page);

		await page.getByRole('button', { name: /^sign up$/i }).first().click();
		await locateMkInput(page, 'signup-username').fill('alice');
		await locateMkInput(page, 'signup-password').fill('alice1234');
		await locateMkInput(page, 'signup-password-retype').fill('alice1234');
		await locateMkInput(page, 'signup-invitation-code').fill(DEFAULT_INVITATION_CODE);
		await page.getByTestId('signup-consent').check();
		await expect(page.getByTestId('signup-username')).toContainText('Not available');
		await expect(page.getByTestId('signup-submit')).toBeDisabled();
	});
});

test.describe('After user signup', () => {
	let admin: RegisteredUser;
	let alice: RegisteredUser;

	test.beforeEach(async () => {
		await resetState();
		admin = await registerUser('admin', 'pass', true);
		alice = await registerUser('alice', 'alice1234');
	});

	test('successfully loads', async ({ page }) => {
		await visitHome(page);
	});

	test('signin', async ({ page }) => {
		await visitHome(page);

		await page.getByRole('button', { name: /^sign in$/i }).first().click();
		const dialog = page.getByTestId('auth-dialog');
		await expect(dialog.getByTestId('signin-username')).toBeVisible();
		await dialog.getByTestId('auth-switch-mode').click();
		await expect(dialog.getByTestId('signup-username')).toBeVisible();
		await dialog.getByTestId('auth-switch-mode').click();
		const username = locateMkInput(page, 'signin-username');
		const password = locateMkInput(page, 'signin-password');
		await expect(username).toBeVisible();
		await expect(password).toBeHidden();
		await username.fill('missing_user');
		await username.press('Enter');
		await expect(page.getByRole('alert')).toContainText('User not found');
		await expect(password).toBeHidden();

		await username.fill('admin');
		await username.press('Enter');
		await expect(password).toBeFocused();
		await password.fill('draft');
		await username.click();
		await username.press('ControlOrMeta+a');
		await username.press('Backspace');
		await expect(password).toBeHidden();
		await username.fill('alice');
		await expect(username).toHaveValue('alice');
		await username.press('Enter');
		await expect(password).toBeFocused();
		await expect(username).toBeVisible();
		await expect(username).toHaveValue('alice');
		await expect(password).toBeEmpty();
		await password.fill('alice1234');
		const signinResponse = page.waitForResponse(response => response.url().endsWith('/api/signin-flow'));
		await password.press('Enter');
		expect(await (await signinResponse).json()).toMatchObject({ finished: true, id: alice.id });
	});

	test('suspend', async ({ page }) => {
		await page.request.post(`${BASE_URL}/api/admin/suspend-user`, {
			data: {
				i: admin.token,
				userId: alice.id,
			},
		});

		await visitHome(page);

		await page.getByRole('button', { name: /^sign in$/i }).first().click();

		await page.getByTestId('signin-page-input').waitFor({ state: 'visible', timeout: 10000 });
		await locateMkInput(page, 'signin-username').fill('alice');
		await page.keyboard.press('Enter');

		await page.getByText('This account has been suspended due to').waitFor({ timeout: 10000 });
	});
});

test.describe('After user signed in', () => {
	test.beforeEach(async ({ page }) => {
		await resetState();
		await registerUser('admin', 'pass', true);
		await registerUser('alice', 'alice1234');
		await signIn(page, 'alice', 'alice1234');
	});

	test('successfully loads', async ({ page }) => {
		// 表示に時間がかかるのでデフォルト秒数だとタイムアウトする
		await page.getByTestId('user-setup-continue').waitFor({ state: 'visible', timeout: 30000 });
	});

	test('account setup wizard', async ({ page }) => {
		// 表示に時間がかかるのでデフォルト秒数だとタイムアウトする
		await page.getByTestId('user-setup-continue').click({ timeout: 30000 });

		await locateMkInput(page, 'user-setup-user-name').fill('ありす');
		await locateMkTextarea(page, 'user-setup-user-description').fill('ほげ');
		// TODO: アイコン設定のテスト
		await page.getByTestId('user-setup-continue').click();

		// プライバシー設定
		await page.getByTestId('user-setup-continue').click();

		// フォロー設定
		await page.getByTestId('user-setup-continue').click();

		// プッシュ通知設定
		await page.getByTestId('user-setup-continue').click();

		// 完了
		await page.getByTestId('user-setup-continue').click();
	});
});

test.describe('After user setup', () => {
	test.beforeEach(async ({ page }) => {
		await resetState();
		await registerUser('admin', 'pass', true);
		await registerUser('alice', 'alice1234');
		await signIn(page, 'alice', 'alice1234');

		await closeUserSetupDialog(page);
	});

	test('note', async ({ page }) => {
		await postNote(page, 'Hello, Misskey!');
	});

	for (const width of [1280, 390]) {
		test(`opens a writable article editor in place without waiting for site metadata at ${width}px`, async ({ page }) => {
			await page.setViewportSize({ width, height: 800 });
			const link = page.locator(`${width === 390 ? 'nav' : 'header'} a[href="/articles/new"]`).filter({ visible: true });
			await expect(link).toBeVisible();
			const origin = await page.evaluate(() => performance.timeOrigin);
			const metadata = Promise.withResolvers<void>();
			await page.route('**/api/meta', async route => {
				await metadata.promise;
				await route.abort();
			});
			try {
				await link.click();
				await expect(page).toHaveURL(/\/articles\/new$/);
				await page.getByTestId('article-editor-title').fill('New title');
				await page.locator('.md-editor .cm-content').fill('New body');
				await expect(page.locator('.md-editor .cm-content')).toHaveText('New body');
				expect(await page.evaluate(() => performance.timeOrigin)).toBe(origin);
				const refresh = page.waitForRequest('**/api/meta');
				await page.getByRole('button', { name: 'Publish', exact: true }).click();
				await refresh;
				await expect(page.getByRole('dialog')).toBeVisible();
				await page.keyboard.press('Escape');
				await expect(page.getByRole('dialog')).toHaveCount(0);
				await page.goBack();
				await expect(link).toBeVisible();
				await page.goForward();
				await expect(page.getByTestId('article-editor-title')).toHaveValue('New title');
				await expect(page.locator('.md-editor .cm-content')).toHaveText('New body');
			} finally {
				metadata.resolve();
				await page.unrouteAll({ behavior: 'wait' });
			}
		});
	}

	test('honors links to a specific cloud draft and to a blank editor', async ({ page }) => {
		const draftId = 'a000000000000001';
		await page.route('**/api/articles/drafts/show', async route => {
			expect(route.request().postDataJSON().draftId).toBe(draftId);
			await route.fulfill({ json: {
				id: draftId, title: 'Cloud title', text: 'Cloud body', summary: '', name: 'cloud-article',
				articleId: null, articleCategoryId: null, articleTags: [], cover: null,
				revision: 1, updatedAt: '2026-01-01T00:00:00Z',
			} });
		});
		await page.goto(`/articles/new?cloudDraft=${draftId}`);
		const title = page.getByTestId('article-editor-title');
		await expect(title).toHaveValue('Cloud title');
		await expect(page.locator('.md-editor .cm-content')).toHaveText('Cloud body');
		await page.goto('/articles/new?draft=new');
		await expect(title).toBeEditable();
		await expect(title).toHaveValue('');
		await expect(page.locator('.md-editor .cm-content')).toHaveText('');
	});

	test('focus the timeline composer with the note hotkey', async ({ page }) => {
		await page.keyboard.press('KeyN');
		await expect(page).toHaveURL(/\/timeline(?:[?#]|$)/);
		await expect(page.getByTestId('timeline-composer').getByTestId('post-form-text')).toBeFocused();
		await expect(page.getByTestId('post-form-dialog')).toHaveCount(0);
	});
});

// TODO: 投稿フォームの公開範囲指定のテスト
// TODO: 投稿フォームのファイル添付のテスト
// TODO: 投稿フォームのハッシュタグ保持フィールドのテスト

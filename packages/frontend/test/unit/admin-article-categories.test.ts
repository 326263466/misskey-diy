/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { afterEach, expect, test, vi } from 'vitest';
import { cleanup, fireEvent, render, waitFor, within } from '@testing-library/vue';
import { PopupPresentation } from '@/admin/context.js';
import ArticleCategories from '@/pages/admin/article-categories.vue';
import { i18n } from '@/i18n.js';

const mocks = vi.hoisted(() => ({ api: vi.fn(), toast: vi.fn() }));
vi.mock('@/utility/misskey-api.js', () => ({ misskeyApi: mocks.api }));
vi.mock('@/os.js', () => ({ claimZIndex: () => 100, toast: mocks.toast }));
vi.mock('@/instance.js', () => ({ instance: {}, fetchInstance: vi.fn(async () => {}) }));
vi.mock('@/page.js', () => ({ definePage: vi.fn() }));
vi.mock('@/preferences.js', () => ({ prefer: { s: { animation: false }, r: { animation: { value: false } } } }));
vi.mock('@/utility/popup-history.js', () => ({ setPopupHistoryDismissal: vi.fn(), syncPopupHistory: vi.fn() }));
vi.mock('@/components/global/MkA.vue', () => ({ default: {} }));

const categories = [{ id: 'one', name: 'First' }, { id: 'two', name: 'Second' }];

function renderPage() {
	mocks.api.mockResolvedValueOnce({ articleCategories: categories, articleTags: [] });
	return render({
		components: { ArticleCategories, PopupPresentation },
		template: '<div><div id="misskey-popups"></div><PopupPresentation admin><Suspense><ArticleCategories/></Suspense></PopupPresentation></div>',
	}, {
		global: { stubs: { PageWithHeader: { template: '<main><slot name="header-actions"/><slot/></main>' }, MkResult: true, transition: false } },
	});
}

afterEach(() => {
	cleanup();
	vi.resetAllMocks();
});

test('canceling a new category discards the draft and restores focus to Add', async () => {
	const view = renderPage();
	const add = await view.findByRole('button', { name: i18n.ts._article.addCategory });
	await fireEvent.click(add);
	const editor = within(view.getByRole('dialog', { name: i18n.ts._article.addCategory }));
	expect(editor.getByRole<HTMLInputElement>('spinbutton', { name: i18n.ts.sort }).value).toBe('3');
	await fireEvent.update(editor.getByRole('textbox', { name: i18n.ts._article.categoryName }), 'New');
	await fireEvent.click(editor.getByRole('button', { name: i18n.ts.cancel }));
	await waitFor(() => expect(view.queryByRole('dialog')).toBeNull());
	expect(document.activeElement).toBe(add);
	expect(mocks.api).toHaveBeenCalledExactlyOnceWith('admin/meta');
	expect(view.queryByRole('button', { name: 'New' })).toBeNull();
});

test('editing preserves the name and order on failure and applies them together on retry', async () => {
	const view = renderPage();
	await fireEvent.click(await view.findByRole('button', { name: 'Second' }));
	const dialog = view.getByRole('dialog');
	expect(dialog.classList.contains('_dialogSurface')).toBe(true);
	const editor = within(dialog);
	const name = editor.getByRole<HTMLInputElement>('textbox', { name: i18n.ts._article.categoryName });
	const position = editor.getByRole<HTMLInputElement>('spinbutton', { name: i18n.ts.sort });
	const save = editor.getByRole<HTMLButtonElement>('button', { name: i18n.ts.save });
	expect(name.value).toBe('Second');
	expect(position.value).toBe('2');
	expect(save.disabled).toBe(true);
	await fireEvent.update(name, 'Renamed');
	await fireEvent.update(position, '1');
	mocks.api.mockRejectedValueOnce(new Error('offline'));
	await fireEvent.click(save);
	await waitFor(() => expect(mocks.toast).toHaveBeenCalledWith(i18n.ts.somethingHappened, 'error'));
	expect(name.value).toBe('Renamed');
	expect(position.value).toBe('1');
	expect(save.disabled).toBe(false);
	await fireEvent.click(save);
	await waitFor(() => expect(view.queryByRole('dialog')).toBeNull());
	expect(mocks.api).toHaveBeenLastCalledWith('admin/update-meta', {
		articleCategories: [{ id: 'two', name: 'Renamed' }, categories[0]], expectedArticleCategories: categories,
	});
	const rows = view.getAllByRole('row');
	expect(within(rows[1]).getByRole('button', { name: 'Renamed' })).toBeTruthy();
	expect(within(rows[2]).getByRole('button', { name: 'First' })).toBeTruthy();
});

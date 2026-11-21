/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { cleanup, fireEvent, render } from '@testing-library/vue';
import type { ComponentProps } from 'vue-component-type-helpers';
import Search from '@/pages/search.vue';
import { i18n } from '@/i18n.js';

const mocks = vi.hoisted(() => ({
	pushByPath: vi.fn(),
	permissions: { article: true, note: true, user: true },
}));

vi.mock('@/router.js', () => ({ useRouter: () => ({ pushByPath: mocks.pushByPath }) }));
vi.mock('@/page.js', () => ({ definePage: vi.fn() }));
vi.mock('@/preferences.js', () => ({ prefer: { s: { numberOfPageCache: 3 } } }));
vi.mock('@/utility/device-kind.js', () => ({ deviceKind: 'desktop' }));
vi.mock('@/utility/check-permissions.js', () => ({
	articlesSearchAvailable: { get value() { return mocks.permissions.article; } },
	notesSearchAvailable: { get value() { return mocks.permissions.note; } },
	usersSearchAvailable: { get value() { return mocks.permissions.user; } },
}));
vi.mock('@/pages/search.article.vue', () => ({ __esModule: true, default: { props: ['query'], template: '<div data-testid="article-results">{{ query }}</div>' } }));
vi.mock('@/pages/search.note.vue', () => ({ __esModule: true, default: { props: ['query'], template: '<div data-testid="note-results">{{ query }}</div>' } }));
vi.mock('@/pages/search.user.vue', () => ({ __esModule: true, default: { props: ['query'], template: '<div data-testid="user-results">{{ query }}</div>' } }));

type SearchProps = ComponentProps<typeof Search>;

function renderSearch(props: SearchProps = {}) {
	return render(Search, {
		props,
		global: {
			components: {
				PageWithHeader: {
					props: ['tabs', 'tab'],
					emits: ['update:tab'],
					template: '<div><nav role="tablist"><button v-for="item in tabs" :key="item.key" role="tab" :aria-selected="tab === item.key" @click="$emit(\'update:tab\', item.key)">{{ item.title }}</button></nav><slot name="header-actions"/><slot name="header-after"/><slot/></div>',
				},
			},
			stubs: { MkLoading: true, MkResult: true },
		},
	});
}

beforeEach(() => {
	vi.clearAllMocks();
	Object.assign(mocks.permissions, { article: true, note: true, user: true });
});
afterEach(cleanup);

describe('search categories', () => {
	test.each([undefined, 'all' as SearchProps['type']])('opens only article results for a default or legacy combined URL (%s)', async type => {
		const view = renderSearch({ query: 'Vue', type });
		expect((await view.findByTestId('article-results')).textContent).toBe('Vue');
		expect(view.queryByTestId('note-results')).toBeNull();
		expect(view.queryByTestId('user-results')).toBeNull();
		expect(view.getAllByRole('tab').map(tab => tab.textContent)).toEqual([i18n.ts._article.article, i18n.ts.notes, i18n.ts.users]);
		expect(view.getByRole('tab', { name: i18n.ts._article.article }).getAttribute('aria-selected')).toBe('true');
	});

	test.each(['note', 'user'] as const)('switches to %s using the shared query only', async type => {
		const view = renderSearch({ query: '  Vue & UI  ' });
		await view.findByTestId('article-results');
		await fireEvent.click(view.getByRole('tab', { name: type === 'note' ? i18n.ts.notes : i18n.ts.users }));
		const path = mocks.pushByPath.mock.calls[0][0] as string;
		const params = new URL(path, 'https://example.test').searchParams;
		expect(Object.fromEntries(params)).toEqual({ q: 'Vue & UI', type });
	});

	test.each(['article', 'note', 'user'] as const)('uses the selected %s permission instead of falling back to another category', async type => {
		mocks.permissions[type] = false;
		const view = renderSearch({ query: 'Vue', type });
		const message = type === 'article' ? i18n.ts.articlesSearchNotAvailable : type === 'note' ? i18n.ts.notesSearchNotAvailable : i18n.ts.usersSearchNotAvailable;
		expect(view.getByText(message)).toBeTruthy();
		expect(view.queryByTestId('article-results')).toBeNull();
		expect(view.queryByTestId('note-results')).toBeNull();
		expect(view.queryByTestId('user-results')).toBeNull();
	});

	test.each(['article', 'note', 'user'] as const)('loads only the selected %s results and retains the type on resubmission', async type => {
		const view = renderSearch({ query: 'Vue', type });
		expect((await view.findByTestId(`${type}-results`)).textContent).toBe('Vue');
		await fireEvent.update(view.getByRole('searchbox'), '  新查询 & UI  ');
		await fireEvent.submit(view.getByRole('search'));
		expect(mocks.pushByPath).toHaveBeenCalledExactlyOnceWith(`/search?${new URLSearchParams({ q: '新查询 & UI', type })}`);
	});
});

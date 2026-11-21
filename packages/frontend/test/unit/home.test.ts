/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { afterEach, assert, beforeEach, describe, expect, test, vi } from 'vitest';
import { cleanup, render, type RenderResult } from '@testing-library/vue';
import * as Misskey from 'misskey-js';
import { directives } from '@/directives/index.js';
import { components } from '@/components/index.js';
import XHome from '@/pages/user/home.vue';
import { i18n } from '@/i18n.js';
import 'intersection-observer';

const login = vi.hoisted(() => ({ account: null as { id: string } | null }));
vi.mock('@/composables/use-user-statistics.js', () => ({ useUserStatistics: vi.fn() }));
vi.mock('@/router.js', () => {
	const router = { push: vi.fn(), pushByPath: vi.fn(), back: vi.fn() };
	return { mainRouter: router, useRouter: () => router };
});

vi.mock('@/i.js', async importOriginal => ({
	...await importOriginal<typeof import('@/i.js')>(),
	get $i() { return login.account; },
	iAmModerator: true,
}));

describe('XHome', () => {
	const renderHome = (user: Partial<Misskey.entities.UserDetailed>): RenderResult => {
		return render(XHome, {
			props: { user: user as Misskey.entities.UserDetailed, disableNotes: true },
			global: { directives, components, stubs: { MkFollowButton: true } },
		});
	};
	beforeEach(() => {
		login.account = { id: 'memo-user' };
	});

	afterEach(() => {
		cleanup();
		login.account = null;
		vi.restoreAllMocks();
	});

	test('Should render the remote caution when user.host exists', async () => {
		const home = renderHome({
			id: 'blobcat',
			name: 'blobcat',
			host: 'example.com',
			uri: 'https://example.com/@user',
			url: 'https://example.com/@user/profile',
			roles: [],
			createdAt: '1970-01-01T00:00:00.000Z',
			fields: [],
			pinnedNotes: [],
			avatarUrl: 'https://example.com',
			avatarDecorations: [],
		});

		const anchor = home.container.querySelector<HTMLAnchorElement>('a[href^="https://example.com/"]');
		assert.exists(anchor, 'anchor to the remote exists');
		assert.strictEqual(anchor?.href, 'https://example.com/@user/profile');
	});

	test.each([
		{ company: 'Example Company', jobTitle: 'Engineer' },
		{ company: 'Example Company', jobTitle: null },
		{ company: null, jobTitle: 'Engineer' },
		{ company: null, jobTitle: null },
	])('shows only populated company and job title fields: %j', profile => {
		const home = renderHome({
			id: 'work-user', username: 'work-user', host: null,
			roles: [], fields: [], pinnedNotes: [], avatarDecorations: [],
			createdAt: '1970-01-01T00:00:00.000Z', ...profile,
		});
		const fields = home.container.querySelector('.fields')!;
		for (const [key, value] of Object.entries(profile)) {
			const label = i18n.ts._profile[key as 'company' | 'jobTitle'];
			const field = [...fields.querySelectorAll('dl')].find(row => row.querySelector('dt')?.textContent?.trim() === label);
			if (value) expect(field?.querySelector('dd')?.textContent).toBe(value);
			else expect(field).toBeUndefined();
		}
	});

	test('The remote caution should fall back to uri if url is null', async () => {
		const home = renderHome({
			id: 'blobcat',
			name: 'blobcat',
			host: 'example.com',
			uri: 'https://example.com/@user',
			url: null,
			roles: [],
			createdAt: '1970-01-01T00:00:00.000Z',
			fields: [],
			pinnedNotes: [],
			avatarUrl: 'https://example.com',
			avatarDecorations: [],
		});

		const anchor = home.container.querySelector<HTMLAnchorElement>('a[href^="https://example.com/"]');
		assert.exists(anchor, 'anchor to the remote exists');
		assert.strictEqual(anchor?.href, 'https://example.com/@user');
	});
});

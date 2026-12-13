/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { afterEach, expect, test, vi } from 'vitest';
import { cleanup, render } from '@testing-library/vue';
import MkA from '@/components/global/MkA.vue';
import MkLink from '@/components/MkLink.vue';
import { sanitizeMarkdown } from '@/utility/markdown.js';
import { getPublishedDocumentUrl } from '@/utility/public-document-link.js';

vi.mock('@/os.js', () => ({}));
vi.mock('@/router.js', () => ({ useRouter: () => ({}) }));
vi.mock('@/utility/url-preview.js', () => ({ isEnabledUrlPreview: { value: false } }));

afterEach(cleanup);

test('keeps built-in policy pages readable when the published URL points to the same page', () => {
	const page = '/privacy-policy';
	expect(getPublishedDocumentUrl(null, page)).toBeNull();
	expect(getPublishedDocumentUrl(`${location.origin}${page}/#section`, page)).toBeNull();
	expect(getPublishedDocumentUrl('javascript:void(0)', page)).toBeNull();
	const published = 'https://community.example/legal/privacy';
	expect(getPublishedDocumentUrl(`  ${published}  `, page)).toBe(published);
});

test('a post link to a local document keeps its new tab and link relationships', () => {
	const view = render(MkLink, {
		props: { url: `${location.origin}/privacy-policy`, rel: 'nofollow noopener' },
		slots: { default: 'Privacy' },
		global: { components: { MkA } },
	});
	const link = view.getByRole<HTMLAnchorElement>('link', { name: 'Privacy' });
	expect(link.target).toBe('_blank');
	expect(new Set(link.relList)).toEqual(new Set(['nofollow', 'noopener', 'noreferrer']));
});

test('Markdown resolves document links against the current page without promoting anchors or external links', () => {
	const previous = location.href;
	window.history.replaceState(null, '', '/about');
	try {
		const references: [string, boolean][] = [
			['/about#contact', true],
			[`${location.origin}/privacy-policy/?from=about`, true],
			['./terms-of-service', true],
			['privacy-policy', true],
			['#contact', false],
			['?section=contact', false],
			['https://other.example/about', false],
			['/settings/privacy', false],
		];
		for (const [href, opensTab] of references) {
			const element = document.createElement('div');
			element.innerHTML = sanitizeMarkdown(`<a href="${href}" target="_blank" rel="opener">Document</a>`);
			const link = element.querySelector('a')!;
			expect(link.getAttribute('href')).toBe(href);
			expect(link.target, href).toBe(opensTab ? '_blank' : '');
			expect(link.rel, href).toBe(opensTab ? 'noopener noreferrer' : '');
		}
		window.history.replaceState(null, '', '/articles/example');
		const content = sanitizeMarkdown('<a href="../about">About</a><a href="./about">Article</a>');
		const element = document.createElement('div');
		element.innerHTML = content;
		expect([...element.querySelectorAll('a')].map(link => link.target)).toEqual(['_blank', '']);
	} finally {
		window.history.replaceState(null, '', previous);
	}
});

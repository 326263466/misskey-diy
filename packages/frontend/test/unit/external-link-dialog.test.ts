/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { afterEach, expect, test, vi } from 'vitest';
import { cleanup, fireEvent, render, waitFor } from '@testing-library/vue';
import { nextTick } from 'vue';
import MkExternalLinkDialog from '@/components/MkExternalLinkDialog.vue';
import { i18n } from '@/i18n.js';

vi.mock('@/preferences.js', () => ({ prefer: { s: { animation: true }, r: { animation: { value: true }, useBlurEffectForModal: { value: true } } } }));
vi.mock('@/os.js', () => ({ claimZIndex: () => 3000000 }));
vi.mock('@/utility/device-kind.js', () => ({ deviceKind: 'desktop', DEFAULT_DEVICE_KIND: 'desktop' }));
vi.mock('@/utility/touch.js', () => ({ isTouchUsing: false }));
vi.mock('@/utility/popup-history.js', () => ({ setPopupHistoryDismissal: vi.fn(), syncPopupHistory: vi.fn() }));
vi.mock('@/components/global/MkA.vue', () => ({ default: {} }));

const url = 'https://outside.example/article';
const opener = document.createElement('button');

afterEach(() => {
	cleanup();
	opener.remove();
	vi.restoreAllMocks();
});

function renderDialog() {
	document.body.append(opener);
	return render(MkExternalLinkDialog, {
		props: { url, returnFocusTo: opener },
		global: { stubs: { transition: false } },
	});
}

test('allows native navigation before dismissing without a leave transition', async () => {
	const view = renderDialog();
	const link = view.getByRole<HTMLAnchorElement>('link', { name: i18n.ts._externalLink.continue });
	expect(link.href).toBe(url);
	expect(link.target).toBe('_blank');
	expect([...link.relList]).toEqual(expect.arrayContaining(['noopener', 'noreferrer']));
	let navigationAllowed = false;
	link.addEventListener('click', event => {
		navigationAllowed = !event.defaultPrevented;
		event.preventDefault();
	}, { once: true });
	link.click();
	expect(navigationAllowed).toBe(true);
	await nextTick();
	expect(view.getByRole('dialog')).toBeTruthy();
	expect(view.emitted().closed).toBeUndefined();
	await new Promise<void>(resolve => window.setTimeout(resolve, 0));
	expect(view.emitted().closed).toHaveLength(1);
	expect(view.queryByRole('dialog')).toBeNull();
	expect(document.activeElement).toBe(opener);
});

test('a tab visibility change completes a middle-click without waiting for a timer', async () => {
	const view = renderDialog();
	const link = view.getByRole('link', { name: i18n.ts._externalLink.continue });
	link.dispatchEvent(new MouseEvent('auxclick', { button: 1, bubbles: true }));
	await nextTick();
	expect(view.getByRole('dialog')).toBeTruthy();
	document.dispatchEvent(new Event('visibilitychange'));
	await nextTick();
	expect(view.emitted().closed).toHaveLength(1);
	expect(view.queryByRole('dialog')).toBeNull();
});

test('staying on the page keeps the normal leave transition', async () => {
	const view = renderDialog();
	await fireEvent.click(view.getByRole('button', { name: i18n.ts._externalLink.stay }));
	expect(view.emitted().closed).toBeUndefined();
	expect(view.getByRole('dialog')).toBeTruthy();
	await waitFor(() => expect(view.emitted().closed).toHaveLength(1));
});

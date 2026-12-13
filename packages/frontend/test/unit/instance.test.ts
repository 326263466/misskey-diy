/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { afterEach, expect, test, vi } from 'vitest';

const misskeyApi = vi.hoisted(() => vi.fn());
vi.mock('@/utility/misskey-api.js', () => ({ misskeyApi }));

function setDocumentMeta(meta: object) {
	const element = window.document.createElement('script');
	element.id = 'misskey_meta';
	element.type = 'application/json';
	element.textContent = JSON.stringify(meta);
	window.document.head.appendChild(element);
}

afterEach(() => {
	window.document.getElementById('misskey_meta')?.remove();
	window.localStorage.removeItem('instance');
	misskeyApi.mockReset();
	vi.resetModules();
});

test.each([true, false])('uses the current document access policy (loginRequired=%s) without a duplicate request', async loginRequired => {
	window.localStorage.setItem('instance', JSON.stringify({ loginRequired: !loginRequired }));
	setDocumentMeta({ loginRequired });
	const { instance, fetchInstance } = await import('@/instance.js');
	expect(instance.loginRequired).toBe(loginRequired);
	expect(await fetchInstance()).toBe(instance);
	expect(misskeyApi).not.toHaveBeenCalled();
	expect(JSON.parse(window.localStorage.getItem('instance')!)).toEqual({ loginRequired });
});

test.each([null, { name: 'Site' }])('loads the access policy when missing from %j', async meta => {
	if (meta) setDocumentMeta(meta);
	misskeyApi.mockResolvedValue({ loginRequired: true });
	const { fetchInstance } = await import('@/instance.js');
	expect((await fetchInstance()).loginRequired).toBe(true);
	await fetchInstance();
	expect(misskeyApi).toHaveBeenCalledExactlyOnceWith('meta', { detail: true }, null);
});

test('an explicit refresh updates the reactive instance and the cross-tab snapshot', async () => {
	setDocumentMeta({ loginRequired: false });
	misskeyApi.mockResolvedValue({ loginRequired: true });
	const { instance, fetchInstance } = await import('@/instance.js');
	expect(await fetchInstance(true)).toBe(instance);
	expect(instance.loginRequired).toBe(true);
	expect(JSON.parse(window.localStorage.getItem('instance')!)).toEqual({ loginRequired: true });
});

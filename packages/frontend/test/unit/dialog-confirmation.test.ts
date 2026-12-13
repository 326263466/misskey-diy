/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { afterEach, expect, test, vi } from 'vitest';
import { cleanup, fireEvent, render } from '@testing-library/vue';
import { toHandlers } from 'vue';
import { i18n } from '@/i18n.js';
import { confirm, popups } from '@/os.js';

vi.mock('@/components/MkPageWindow.vue', () => ({ default: {} }));
vi.mock('@/components/MkPopupMenu.vue', () => ({ default: {} }));
vi.mock('@/components/MkContextMenu.vue', () => ({ default: {} }));
vi.mock('@/components/global/MkA.vue', () => ({ default: {} }));
vi.mock('@/router.js', () => ({ mainRouter: {} }));
vi.mock('@/i.js', () => ({ $i: null }));
vi.mock('@/instance.js', () => ({ instance: {} }));

const checkboxLabel = 'Do not show this again';

afterEach(() => {
	cleanup();
	popups.value = [];
});

function openConfirmation(label?: string) {
	const response = confirm({ type: 'question', checkboxLabel: label, useHistory: false });
	const [popup] = popups.value;
	const view = render(popup.component, {
		props: { ...popup.props, ...toHandlers(popup.events) },
		global: { stubs: { MkButton: { template: '<button><slot/></button>' }, MkSystemIcon: true, MkLoading: true, Mfm: true } },
	});
	return { view, response };
}

test.each([false, true])('confirming reports whether the checkbox was checked: %s', async checked => {
	const { view, response } = openConfirmation(checkboxLabel);
	const checkbox = view.getByRole<HTMLInputElement>('checkbox', { name: checkboxLabel });
	expect(checkbox.checked).toBe(false);
	expect(view.queryByTestId('modal-dialog-cancel')).toBeNull();
	if (checked) await fireEvent.click(checkbox);
	await fireEvent.click(view.getByTestId('modal-dialog-ok'));
	await expect(response).resolves.toMatchObject({ canceled: false, checked });
});

test.each(['Escape', 'close', 'backdrop'])('%s discards the checkbox even after it was checked', async dismiss => {
	const { view, response } = openConfirmation(checkboxLabel);
	await fireEvent.click(view.getByRole('checkbox', { name: checkboxLabel }));
	if (dismiss === 'Escape') await fireEvent.keyDown(document, { key: 'Escape' });
	else if (dismiss === 'close') await fireEvent.click(view.getByRole('button', { name: i18n.ts.close }));
	else await fireEvent.click(view.getByTestId('bg'));
	const result = await response;
	expect(result.canceled).toBe(true);
	expect(result).not.toHaveProperty('checked');
});

test.each([false, true])('ordinary confirmations still allow cancel and omit checked: canceled=%s', async canceled => {
	const { view, response } = openConfirmation();
	expect(view.queryByRole('checkbox')).toBeNull();
	expect(view.queryByTestId('modal-dialog-cancel')).not.toBeNull();
	await fireEvent.click(view.getByTestId(canceled ? 'modal-dialog-cancel' : 'modal-dialog-ok'));
	const result = await response;
	expect(result.canceled).toBe(canceled);
	expect(result).not.toHaveProperty('checked');
});

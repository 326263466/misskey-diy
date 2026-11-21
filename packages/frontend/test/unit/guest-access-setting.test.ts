/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { cleanup, fireEvent, render, waitFor } from '@testing-library/vue';
import { h, Suspense } from 'vue';
import Moderation from '@/pages/admin/moderation.vue';

const mocks = vi.hoisted(() => ({
	meta: {
		loginRequired: true, disableRegistration: true, emailRequiredForSignup: true,
		sensitiveWords: [], prohibitedWords: [], prohibitedWordsForNameOfUser: [], hiddenTags: [], preservedUsernames: [], blockedHosts: [], silencedHosts: [], mediaSilencedHosts: [],
	},
	save: vi.fn(), refresh: vi.fn(), confirm: vi.fn(),
}));
vi.mock('@/utility/misskey-api.js', () => ({ misskeyApi: (endpoint: string, data?: unknown) => endpoint === 'admin/meta' ? Promise.resolve(mocks.meta) : mocks.save(endpoint, data) }));
vi.mock('@/instance.js', () => ({ instance: {}, fetchInstance: mocks.refresh }));
vi.mock('@/os.js', () => ({ apiWithDialog: mocks.save, confirm: mocks.confirm, toast: vi.fn() }));
vi.mock('@/page.js', () => ({ definePage: vi.fn() }));
vi.mock('@/pages/admin/server-rules.vue', () => ({ default: { render: () => null } }));
vi.mock('@/components/MkSwitch.vue', () => ({ default: {
	props: ['modelValue', 'disabled'], emits: ['update:modelValue'],
	template: '<input type="checkbox" :checked="modelValue" :disabled="disabled" @change="$emit(\'update:modelValue\', $event.target.checked)"/>',
} }));
vi.mock('@/components/MkSelect.vue', () => ({ default: {
	props: ['modelValue', 'items'], emits: ['update:modelValue'],
	template: '<select :value="modelValue" @change="$emit(\'update:modelValue\', $event.target.value)"><option v-for="item in items" :key="item.value" :value="item.value">{{ item.label }}</option></select>',
} }));
vi.mock('@/components/MkInput.vue', () => ({ default: { render: () => null } }));
vi.mock('@/components/MkTextarea.vue', () => ({ default: { render: () => null } }));
vi.mock('@/components/MkFolder.vue', () => ({ default: { render: () => null } }));
vi.mock('@/components/MkButton.vue', () => ({ default: { render: () => null } }));
vi.mock('@/components/form/link.vue', () => ({ default: { render: () => null } }));

beforeEach(() => {
	vi.resetAllMocks();
	mocks.save.mockResolvedValue({});
	mocks.refresh.mockResolvedValue({ disableRegistration: true });
	mocks.confirm.mockResolvedValue({ canceled: false });
	mocks.meta.disableRegistration = true;
	mocks.meta.loginRequired = true;
});
afterEach(cleanup);

async function mountSetting() {
	const wrapper = { inheritAttrs: false, template: '<div><slot/></div>' };
	const view = render({ render: () => h('div', [h(Suspense, null, { default: () => h(Moderation) })]) }, {
		global: { components: { PageWithHeader: wrapper, SearchMarker: wrapper, SearchLabel: wrapper, SearchText: wrapper, SearchIcon: wrapper } },
	});
	await waitFor(() => expect(view.getByRole('combobox')).toBeTruthy());
	return { view, visibility: view.getByRole('combobox') as HTMLSelectElement };
}

test.each([false, true])('retains saved loginRequired=%s without changing registration', async loginRequired => {
	mocks.meta.loginRequired = loginRequired;
	const { visibility: select } = await mountSetting();
	expect(select.value).toBe(loginRequired ? 'login' : 'public');
	expect(mocks.save).not.toHaveBeenCalled();
	expect(mocks.meta.loginRequired).toBe(loginRequired);
	expect(mocks.meta.disableRegistration).toBe(true);
});

test('updates community access without changing registration', async () => {
	const { visibility } = await mountSetting();
	await fireEvent.update(visibility, 'public');
	await waitFor(() => expect(mocks.refresh).toHaveBeenCalledWith(true));
	expect(mocks.save).toHaveBeenCalledExactlyOnceWith('admin/update-meta', { loginRequired: false });
	expect(visibility.value).toBe('public');
	expect(mocks.meta.disableRegistration).toBe(true);
});

test('locks registration until saving and server refresh finish', async () => {
	const saving = Promise.withResolvers<void>();
	const refreshing = Promise.withResolvers<{ disableRegistration: boolean }>();
	mocks.save.mockReturnValueOnce(saving.promise);
	mocks.refresh.mockReturnValueOnce(refreshing.promise);
	const { view } = await mountSetting();
	const registration = view.getAllByRole('checkbox')[0] as HTMLInputElement;
	await fireEvent.click(registration);
	await fireEvent.click(registration);
	expect(mocks.save).toHaveBeenCalledExactlyOnceWith('admin/update-meta', { disableRegistration: false });
	expect(mocks.confirm).not.toHaveBeenCalled();
	expect(registration.disabled).toBe(true);
	expect(mocks.refresh).not.toHaveBeenCalled();
	saving.resolve();
	await waitFor(() => expect(mocks.refresh).toHaveBeenCalledWith(true));
	expect(registration.disabled).toBe(true);
	refreshing.resolve({ disableRegistration: true });
	await waitFor(() => expect(registration.disabled).toBe(false));
	expect(registration.checked).toBe(false);
});

test('restores the access mode after a failed save', async () => {
	mocks.save.mockRejectedValueOnce(new Error('Save failed'));
	const { visibility } = await mountSetting();
	await fireEvent.update(visibility, 'public');
	await waitFor(() => expect(visibility.value).toBe('login'));
	expect(mocks.refresh).not.toHaveBeenCalled();
});

test.each(['save', 'refresh'] as const)('registration %s failure unlocks the control without reversing a successful save', async failure => {
	if (failure === 'save') mocks.save.mockRejectedValueOnce(new Error('Save failed'));
	else mocks.refresh.mockRejectedValueOnce(new Error('Refresh failed'));
	const { view } = await mountSetting();
	const registration = view.getAllByRole('checkbox')[0] as HTMLInputElement;
	await fireEvent.click(registration);
	await waitFor(() => expect(registration.disabled).toBe(false));
	expect(registration.checked).toBe(failure === 'refresh');
	if (failure === 'save') expect(mocks.refresh).not.toHaveBeenCalled();
});

/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { cleanup, fireEvent, render, waitFor } from '@testing-library/vue';
import { nextTick } from 'vue';
import MkRedPacketDialog from '@/components/MkRedPacketDialog.vue';
import { createRedPacketDraft, redPacketValidation, redPacketValidationErrors } from '@/utility/red-packet.js';
import { i18n } from '@/i18n.js';

const mocks = vi.hoisted(() => ({
	api: vi.fn(), payment: vi.fn(), toast: vi.fn(), selectUser: vi.fn(),
	account: { id: 'sender', username: 'sender', token: 'test-token' },
	storage: new Map<string, string>(),
}));
vi.mock('@/utility/misskey-api.js', () => ({ misskeyApi: mocks.api }));
vi.mock('@/utility/payment-confirmation.js', () => ({ confirmPayment: mocks.payment }));
vi.mock('@/os.js', () => ({ toast: mocks.toast, selectUser: mocks.selectUser }));
vi.mock('@/i.js', () => ({ $i: mocks.account, ensureSignin: () => mocks.account }));
vi.mock('@/local-storage.js', () => ({ miLocalStorage: {
	getItem: (key: string) => mocks.storage.get(key) ?? null,
	getItemAsJson: (key: string) => JSON.parse(mocks.storage.get(key) ?? 'null'),
	setItem: (key: string, value: string) => mocks.storage.set(key, value),
	removeItem: (key: string) => mocks.storage.delete(key),
} }));
vi.mock('@/utility/wallet.js', () => ({ createPendingRequestChannel: () => ({ notify: vi.fn(), close: vi.fn() }) }));
vi.mock('@/components/MkModalWindow.vue', () => ({ default: { template: '<section><slot name="header"/><slot/><slot name="footer"/></section>', methods: { close() {} } } }));
vi.mock('@/components/MkRedPacketCover.vue', () => ({ default: { template: '<div><slot/></div>' } }));
vi.mock('@/components/MkButton.vue', () => ({ default: { template: '<button><slot/></button>' } }));
vi.mock('@/components/MkInfo.vue', () => ({ default: { template: '<div><slot/></div>' } }));

const originalLocks = Object.getOwnPropertyDescriptor(navigator, 'locks');
beforeEach(() => {
	mocks.storage.clear();
	mocks.storage.set('account', JSON.stringify(mocks.account));
	mocks.payment.mockResolvedValue(false);
	mocks.api.mockImplementation(async (endpoint: string) => endpoint === 'users/show' ? [] : { balance: 100 });
	Object.defineProperty(navigator, 'locks', { configurable: true, value: {
		request: async (_name: string, optionsOrCallback: unknown, callback?: () => unknown) => (callback ?? optionsOrCallback as () => unknown)(),
	} });
	vi.spyOn(HTMLElement.prototype, 'scrollIntoView').mockImplementation(() => {});
});
afterEach(() => {
	cleanup();
	vi.resetAllMocks();
	vi.restoreAllMocks();
	if (originalLocks) Object.defineProperty(navigator, 'locks', originalLocks);
	else Reflect.deleteProperty(navigator, 'locks');
});

function open(props: { chat?: boolean; roomId?: string } = {}) {
	return render(MkRedPacketDialog, { props, global: { stubs: { MkAvatar: true, MkUserName: true, MkAcct: true } } });
}

test('empty form stays clickable, then highlights fields without starting payment, and clears errors after correction', async () => {
	const view = open();
	const submit = view.getByRole<HTMLButtonElement>('button', { name: i18n.ts._redPacket.create });
	const count = view.getByRole<HTMLInputElement>('spinbutton', { name: i18n.ts._redPacket.count });
	const amount = view.getByRole<HTMLInputElement>('spinbutton', { name: i18n.ts._redPacket.totalAmount });
	expect(submit.disabled).toBe(false);
	expect(view.queryAllByRole('alert')).toHaveLength(0);
	await fireEvent.click(submit);
	expect(count.getAttribute('aria-invalid')).toBe('true');
	expect(amount.getAttribute('aria-invalid')).toBe('true');
	expect(document.activeElement).toBe(count);
	expect(document.getElementById(count.getAttribute('aria-describedby')!)?.textContent).toBe(i18n.ts._redPacket.invalidCount);
	expect(mocks.payment).not.toHaveBeenCalled();
	expect(mocks.api.mock.calls.some(call => call[0] === 'red-packets/create')).toBe(false);
	await fireEvent.update(count, '2');
	expect(count.hasAttribute('aria-invalid')).toBe(false);
	await fireEvent.update(amount, '5');
	expect(view.queryAllByRole('alert')).toHaveLength(0);
	await fireEvent.submit(count.form!);
	expect(mocks.payment).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ amount: 5 }));
	expect(mocks.api.mock.calls.some(call => call[0] === 'red-packets/create')).toBe(false);
});

test('equal packets validate the combined total and allow a valid per-person amount', async () => {
	const view = open();
	await fireEvent.click(view.getByRole('button', { name: i18n.ts._redPacket.ordinaryPacket }));
	await fireEvent.update(view.getByRole('spinbutton', { name: i18n.ts._redPacket.count }), '2');
	const amount = view.getByRole<HTMLInputElement>('spinbutton', { name: i18n.ts._redPacket.eachAmount });
	await fireEvent.update(amount, '0.01');
	await fireEvent.click(view.getByRole('button', { name: i18n.ts._redPacket.create }));
	expect(amount.getAttribute('aria-invalid')).toBe('true');
	expect(document.activeElement).toBe(amount);
	expect(mocks.payment).not.toHaveBeenCalled();
	await fireEvent.update(amount, '0.001');
	expect(amount.getAttribute('aria-invalid')).toBe('true');
	await fireEvent.update(amount, '0.5');
	expect(amount.hasAttribute('aria-invalid')).toBe(false);
	await fireEvent.click(view.getByRole('button', { name: i18n.ts._redPacket.create }));
	expect(mocks.payment).toHaveBeenCalledWith(expect.objectContaining({ amount: 1 }));
});

test('valid submission waits for payment confirmation and prevents duplicate creation', async () => {
	const confirmation = Promise.withResolvers<boolean>();
	mocks.payment.mockReturnValue(confirmation.promise);
	mocks.api.mockImplementation(async (endpoint: string) => endpoint === 'red-packets/create' ? { id: 'new', status: 'active' } : { balance: 100 });
	const view = open();
	await fireEvent.update(view.getByRole('spinbutton', { name: i18n.ts._redPacket.count }), '2');
	await fireEvent.update(view.getByRole('spinbutton', { name: i18n.ts._redPacket.totalAmount }), '5');
	const submit = view.getByRole<HTMLButtonElement>('button', { name: i18n.ts._redPacket.create });
	await fireEvent.click(submit);
	await fireEvent.click(submit);
	expect(submit.disabled).toBe(true);
	expect(mocks.payment).toHaveBeenCalledOnce();
	expect(mocks.api.mock.calls.some(call => call[0] === 'red-packets/create')).toBe(false);
	confirmation.resolve(true);
	await waitFor(() => expect(view.emitted('created')).toEqual([[{ id: 'new', status: 'active' }]]));
	expect(mocks.api.mock.calls.filter(call => call[0] === 'red-packets/create')).toHaveLength(1);
	expect(submit.disabled).toBe(true);
});

test('password and exclusive recipient errors identify the missing control', async () => {
	const view = open({ chat: true, roomId: 'room' });
	await fireEvent.update(view.getByRole('spinbutton', { name: i18n.ts._redPacket.count }), '2');
	await fireEvent.update(view.getByRole('spinbutton', { name: i18n.ts._redPacket.totalAmount }), '5');
	await fireEvent.click(view.getByRole('button', { name: i18n.ts._redPacket.passwordPacket }));
	const password = view.getByRole<HTMLInputElement>('textbox', { name: i18n.ts._redPacket.password });
	await fireEvent.update(password, '   ');
	await fireEvent.click(view.getByRole('button', { name: i18n.ts._redPacket.create }));
	expect(password.getAttribute('aria-invalid')).toBe('true');
	expect(document.activeElement).toBe(password);
	expect(view.getByRole('alert').textContent).toBe(i18n.ts._redPacket.passwordInvalid);
	await fireEvent.update(password, 'Good luck');
	expect(view.queryAllByRole('alert')).toHaveLength(0);
	await fireEvent.click(view.getByRole('button', { name: i18n.ts._redPacket.exclusivePacket }));
	await fireEvent.click(view.getByRole('button', { name: i18n.ts._redPacket.create }));
	const recipient = view.getByRole('button', { name: `${i18n.ts._redPacket.selectRecipient} ${i18n.ts.selectUser}` });
	expect(recipient.getAttribute('aria-invalid')).toBe('true');
	expect(document.activeElement).toBe(recipient);
	expect(mocks.payment).not.toHaveBeenCalled();
});

test('pending retries reuse the same request without a second payment confirmation', async () => {
	const draft = { ...createRedPacketDraft(), count: 2, totalCoins: 5 };
	mocks.storage.set('red-packet-create:sender:group:public:', JSON.stringify({ draft, pending: true, createdPacketId: null }));
	const pending = Promise.withResolvers<unknown>();
	mocks.api.mockImplementation(async (endpoint: string) => endpoint === 'red-packets/create' ? pending.promise : { balance: 0 });
	const view = open();
	const retry = view.getByRole<HTMLButtonElement>('button', { name: i18n.ts.retry });
	expect(retry.disabled).toBe(false);
	await fireEvent.click(retry);
	await waitFor(() => expect(mocks.api).toHaveBeenCalledWith('red-packets/create', expect.objectContaining({ requestId: draft.requestId }), mocks.account.token));
	expect(mocks.payment).not.toHaveBeenCalled();
	expect(retry.disabled).toBe(true);
	expect(view.queryAllByRole('alert')).toHaveLength(0);
	pending.reject({ code: 'OFFLINE' });
	await waitFor(() => expect(retry.disabled).toBe(false));
	await nextTick();
	expect(JSON.parse(mocks.storage.get('red-packet-create:sender:group:public:')!).draft.requestId).toBe(draft.requestId);
});

test('created retries recover the existing result even if old form fields are invalid', async () => {
	const draft = createRedPacketDraft();
	mocks.storage.set('red-packet-create:sender:group:public:', JSON.stringify({ draft, pending: true, createdPacketId: 'existing' }));
	mocks.api.mockImplementation(async (endpoint: string) => endpoint === 'red-packets/show' ? { id: 'existing', status: 'active' } : { balance: 0 });
	const view = open();
	await fireEvent.click(view.getByRole('button', { name: i18n.ts.retry }));
	await waitFor(() => expect(view.emitted('created')).toEqual([[{ id: 'existing', status: 'active' }]]));
	expect(mocks.payment).not.toHaveBeenCalled();
	expect(mocks.api.mock.calls.some(call => call[0] === 'red-packets/create')).toBe(false);
});

test('structured validation preserves amount precision, count, audience and draft restrictions', () => {
	const draft = { ...createRedPacketDraft(), count: 3, totalCoins: 1, mode: 'equal' as const };
	expect(redPacketValidationErrors(draft).totalCoins).toBe(i18n.ts._redPacket.equalNotDivisible);
	expect(redPacketValidation({ ...draft, totalCoins: 1.02 })).toBeNull();
	expect(redPacketValidationErrors({ ...draft, totalCoins: 1.001 }).totalCoins).toBe(i18n.ts._redPacket.invalidCoins);
	expect(redPacketValidationErrors({ ...draft, count: 1.5 }).count).toBe(i18n.ts._redPacket.invalidCount);
	expect(redPacketValidationErrors({ ...draft, audience: 'recipients', recipientIds: ['one'] }).count).toBe(i18n.ts._redPacket.tooManyRecipients);
	expect(redPacketValidationErrors({ ...draft, roomId: 'unexpected' }).form).toBe(i18n.ts._redPacket.invalidDraft);
});

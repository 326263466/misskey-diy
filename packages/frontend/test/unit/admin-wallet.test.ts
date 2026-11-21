/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { nextTick, ref } from 'vue';
import type { Ref } from 'vue';
import type { entities } from 'misskey-js';
import { cleanup, fireEvent, render, waitFor, within } from '@testing-library/vue';
import Wallet from '@/pages/admin/wallet.vue';
import MkTipDialog from '@/components/MkTipDialog.vue';
import { i18n } from '@/i18n.js';
import { DI } from '@/di.js';

const mocks = vi.hoisted(() => {
	const channels = new Set<PendingChannel>();
	class PendingChannel {
		onmessage: (() => void) | null = null;
		constructor(public name: string) { channels.add(this); }
		postMessage(message: unknown) {
			if (message !== 'changed') throw new Error('Unexpected pending-request message');
			for (const peer of channels) if (peer !== this && peer.name === this.name) queueMicrotask(() => { if (channels.has(peer)) peer.onmessage?.(); });
		}
		close() { channels.delete(this); }
	}
	return { api: vi.fn(), confirm: vi.fn(), selectUser: vi.fn(), toast: vi.fn(), success: vi.fn(), lockRequest: vi.fn(), PendingChannel, account: { id: 'admin', token: 'admin-token' } };
});
vi.mock('@/utility/misskey-api.js', () => ({ misskeyApi: mocks.api }));
vi.mock('@/utility/typed-broadcast-channel.js', () => ({ TypedBroadcastChannel: mocks.PendingChannel }));
vi.mock('@/os.js', () => ({ confirm: mocks.confirm, selectUser: mocks.selectUser, toast: mocks.toast, success: mocks.success }));
vi.mock('@/i.js', () => ({ ensureSignin: () => mocks.account, $i: mocks.account }));
vi.mock('@/page.js', () => ({ definePage: vi.fn() }));
vi.mock('@/components/MkButton.vue', () => ({ default: { props: ['disabled', 'type'], template: '<button :type="type || \'button\'" :disabled="disabled"><slot/></button>' } }));
vi.mock('@/components/MkModalWindow.vue', () => ({ default: {
	emits: ['closed'],
	setup(_props: unknown, { emit, expose }: { emit: (event: string) => void; expose: (value: unknown) => void }) { expose({ close: () => emit('closed') }); },
	template: '<section><slot name="header"/><slot/></section>',
} }));
vi.mock('@/components/MkInfo.vue', () => ({ default: { template: '<div><slot/></div>' } }));
vi.mock('@/components/MkUserCardMini.vue', () => ({ default: { template: '<div>Selected user</div>' } }));

const global = { stubs: { PageWithHeader: { template: '<main><slot/></main>' }, MkLoading: true } };
const originalLocks = Object.getOwnPropertyDescriptor(navigator, 'locks');
let lockQueue: Promise<unknown>;
beforeEach(() => {
	vi.clearAllMocks();
	mocks.api.mockReset();
	mocks.confirm.mockReset();
	mocks.selectUser.mockReset();
	mocks.lockRequest.mockReset();
	Object.assign(mocks.account, { id: 'admin', token: 'admin-token' });
	localStorage.clear();
	lockQueue = Promise.resolve();
	mocks.lockRequest.mockImplementation((_name: string, { signal }: { signal: AbortSignal }, callback: () => Promise<void>) => {
		const result = lockQueue.then(() => {
			if (signal.aborted) throw new DOMException('Canceled', 'AbortError');
			return callback();
		});
		lockQueue = result.catch(() => {});
		return result;
	});
	Object.defineProperty(navigator, 'locks', { value: { request: mocks.lockRequest }, configurable: true });
	mocks.confirm.mockResolvedValue({ canceled: false });
	mocks.selectUser.mockResolvedValue({ id: 'selected', username: 'alice', host: null });
	mocks.api.mockResolvedValue({ balance: 10000, adjusted: true });
});
afterEach(() => {
	cleanup();
	vi.restoreAllMocks();
	if (originalLocks) Object.defineProperty(navigator, 'locks', originalLocks);
	else Reflect.deleteProperty(navigator, 'locks');
});

test('shows wallet adjustment controls without loading settings', async () => {
	const view = render(Wallet, { global });
	expect(mocks.api).not.toHaveBeenCalled();
	await fireEvent.click(view.getByRole('button', { name: i18n.ts.selectUser }));
	await waitFor(() => expect(view.getByText('Selected user')).toBeTruthy());
	expect(view.getByLabelText(i18n.ts._wallet.amount)).toBeTruthy();
});

async function form(amount: number, reason = '', pageActive?: Ref<boolean>) {
	const view = render(Wallet, { global: pageActive ? { ...global, provide: { [DI.pageActive]: pageActive } } : global });
	const scope = within(view.container as HTMLElement);
	await fireEvent.click(scope.getByRole('button', { name: i18n.ts.selectUser }));
	await waitFor(() => expect(scope.getByText('Selected user')).toBeTruthy());
	await fireEvent.update(scope.getByLabelText(i18n.ts._wallet.amount), String(amount));
	await fireEvent.update(scope.getByLabelText(i18n.ts._wallet.reason), reason);
	return view;
}

function deferred<T>() {
	let resolve!: (value: T) => void;
	let reject!: (reason: unknown) => void;
	const promise = new Promise<T>((success, failure) => { resolve = success; reject = failure; });
	return { promise, resolve, reject };
}

const storageKey = 'wallet-adjust:admin';

function pendingRequest(requestId = '00000000-0000-4000-8000-000000000001') {
	return { userId: 'selected', username: 'alice', amount: 10, reason: '', requestId };
}

test.each([10000, -10000])('confirms a %i change with only its direction and absolute amount, without requiring a reason', async amount => {
	const view = await form(amount);
	const action = amount < 0 ? i18n.ts._wallet.decrease : i18n.ts._wallet.increase;
	await fireEvent.click(view.getByRole('button', { name: action }));
	await waitFor(() => expect(view.getByRole('status')).toBeTruthy());
	expect(mocks.confirm).toHaveBeenCalledWith({
		type: 'warning', title: action, okText: action,
		text: amount < 0 ? i18n.tsx._wallet.decreaseConfirm({ amount: '10,000' }) : i18n.tsx._wallet.increaseConfirm({ amount: '10,000' }),
	});
	expect(mocks.api).toHaveBeenCalledWith('admin/wallet/adjust', { userId: 'selected', amount, reason: '', requestId: expect.any(String) }, 'admin-token');
	expect(localStorage.getItem('wallet-adjust:admin')).toBeNull();
});

test.each([0.29, -0.29])('allows a decimal adjustment of %s coins', async amount => {
	const view = await form(amount);
	await fireEvent.click(view.getByRole('button', { name: amount < 0 ? i18n.ts._wallet.decrease : i18n.ts._wallet.increase }));
	await waitFor(() => expect(mocks.api).toHaveBeenCalledWith('admin/wallet/adjust', expect.objectContaining({ amount }), 'admin-token'));
});

test('keeps an optional reason in the request but out of the dialog', async () => {
	const view = await form(10, '  Thank you  ');
	await fireEvent.click(view.getByRole('button', { name: i18n.ts._wallet.increase }));
	await waitFor(() => expect(view.getByRole('status')).toBeTruthy());
	expect(mocks.api).toHaveBeenCalledWith('admin/wallet/adjust', expect.objectContaining({ reason: 'Thank you' }), 'admin-token');
	expect(JSON.stringify(mocks.confirm.mock.lastCall)).not.toContain('Thank you');
	expect(JSON.stringify(mocks.confirm.mock.lastCall)).not.toContain('alice');
});

test('canceling does not send or persist an adjustment', async () => {
	mocks.confirm.mockResolvedValue({ canceled: true });
	const view = await form(-10);
	await fireEvent.click(view.getByRole('button', { name: i18n.ts._wallet.decrease }));
	await waitFor(() => expect(mocks.confirm).toHaveBeenCalledOnce());
	expect(mocks.api.mock.calls.some(([endpoint]) => endpoint === 'admin/wallet/adjust')).toBe(false);
	expect(localStorage.getItem('wallet-adjust:admin')).toBeNull();
});

test('an uncertain adjustment with no reason reuses the same request after reopening', async () => {
	const requests: unknown[] = [];
	mocks.api.mockImplementation(async (_endpoint: string, data: unknown) => {
		requests.push(data);
		if (requests.length === 1) throw new Error('response lost');
		return { balance: 10, adjusted: false };
	});
	const first = await form(10, ' \n ');
	await fireEvent.click(first.getByRole('button', { name: i18n.ts._wallet.increase }));
	await waitFor(() => expect(mocks.toast).toHaveBeenCalledWith(i18n.ts._wallet.operationFailed, 'error'));
	expect(first.queryByRole('alert')).toBeNull();
	first.unmount();
	const second = render(Wallet, { global });
	expect((second.getByLabelText(i18n.ts._wallet.amount) as HTMLInputElement).disabled).toBe(true);
	await fireEvent.click(second.getByRole('button', { name: i18n.ts.retry }));
	await waitFor(() => expect(second.getByRole('status')).toBeTruthy());
	expect(requests[1]).toEqual(requests[0]);
	expect(requests[0]).toMatchObject({ reason: '' });
	expect(mocks.confirm).toHaveBeenCalledOnce();
	expect(localStorage.getItem('wallet-adjust:admin')).toBeNull();
});

test.each([{ amount: 0, reason: '' }, { amount: 1.005, reason: '' }, { amount: 2000000001, reason: '' }, { amount: 1, reason: 'a'.repeat(501) }])('rejects invalid adjustment input (%#)', async ({ amount, reason }) => {
	const view = await form(amount, reason);
	await fireEvent.click(view.getByRole('button', { name: i18n.ts._wallet.increase }));
	await waitFor(() => expect(mocks.toast).toHaveBeenCalledWith(i18n.ts._wallet.invalidAdjustment, 'error'));
	expect(view.queryByRole('alert')).toBeNull();
	expect(mocks.confirm).not.toHaveBeenCalled();
	expect(mocks.api.mock.calls.some(([endpoint]) => endpoint === 'admin/wallet/adjust')).toBe(false);
});

test('serializes two tabs without overwriting an uncertain request, and broadcasts its confirmation', async () => {
	const first = await form(10);
	const second = await form(20);
	const firstScope = within(first.container as HTMLElement);
	const secondScope = within(second.container as HTMLElement);
	const confirmFirst = deferred<{ canceled: boolean }>();
	const confirmSecond = deferred<{ canceled: boolean }>();
	const response = deferred<{ balance: number; adjusted: boolean }>();
	mocks.confirm.mockReturnValueOnce(confirmFirst.promise).mockReturnValueOnce(confirmSecond.promise);
	mocks.api.mockReturnValueOnce(response.promise);
	await fireEvent.click(firstScope.getByRole('button', { name: i18n.ts._wallet.increase }));
	await fireEvent.click(secondScope.getByRole('button', { name: i18n.ts._wallet.increase }));
	confirmFirst.resolve({ canceled: false });
	await waitFor(() => expect(mocks.api).toHaveBeenCalledOnce());
	const saved = localStorage.getItem(storageKey);
	expect(saved).not.toBeNull();
	confirmSecond.resolve({ canceled: false });
	await waitFor(() => expect(mocks.lockRequest).toHaveBeenCalledTimes(2));
	for (const [name] of mocks.lockRequest.mock.calls) expect(name).toBe(storageKey);
	expect(mocks.api).toHaveBeenCalledOnce();
	response.reject(new Error('response lost'));
	await mocks.lockRequest.mock.results[1].value;
	await nextTick();
	expect(mocks.api).toHaveBeenCalledOnce();
	expect(localStorage.getItem(storageKey)).toBe(saved);
	expect((secondScope.getByLabelText(i18n.ts._wallet.amount) as HTMLInputElement).value).toBe('10');
	await fireEvent.click(secondScope.getByRole('button', { name: i18n.ts.retry }));
	await waitFor(() => expect(secondScope.getByRole('status')).toBeTruthy());
	expect(mocks.api.mock.calls[1]).toEqual(mocks.api.mock.calls[0]);
	await waitFor(() => expect(firstScope.queryByRole('button', { name: i18n.ts.retry })).toBeNull());
	expect(firstScope.queryByText('Selected user')).toBeNull();
	expect(localStorage.getItem(storageKey)).toBeNull();
});

test('a queued retry does not adopt a different request written while waiting for the lock', async () => {
	const original = pendingRequest();
	const replacement = { ...pendingRequest('00000000-0000-4000-8000-000000000002'), amount: 20 };
	localStorage.setItem(storageKey, JSON.stringify(original));
	const gate = deferred<void>();
	lockQueue = gate.promise;
	const view = render(Wallet, { global });
	await fireEvent.click(view.getByRole('button', { name: i18n.ts.retry }));
	await waitFor(() => expect(mocks.lockRequest).toHaveBeenCalledOnce());
	localStorage.setItem(storageKey, JSON.stringify(replacement));
	gate.resolve();
	await mocks.lockRequest.mock.results[0].value;
	await nextTick();
	expect(mocks.api).not.toHaveBeenCalled();
	expect(mocks.confirm).not.toHaveBeenCalled();
	expect(localStorage.getItem(storageKey)).toBe(JSON.stringify(replacement));
	expect((view.getByLabelText(i18n.ts._wallet.amount) as HTMLInputElement).value).toBe('20');
});

test('a late successful response cannot remove another pending request', async () => {
	const response = deferred<{ balance: number; adjusted: boolean }>();
	mocks.api.mockReturnValueOnce(response.promise);
	const view = await form(10);
	await fireEvent.click(view.getByRole('button', { name: i18n.ts._wallet.increase }));
	await waitFor(() => expect(mocks.api).toHaveBeenCalledOnce());
	const replacement = JSON.stringify(pendingRequest('00000000-0000-4000-8000-000000000002'));
	localStorage.setItem(storageKey, replacement);
	response.resolve({ balance: 10, adjusted: true });
	await mocks.lockRequest.mock.results[0].value;
	await nextTick();
	expect(localStorage.getItem(storageKey)).toBe(replacement);
	expect(view.getByRole('button', { name: i18n.ts.retry })).toBeTruthy();
});

test.each(['{broken', 'null', JSON.stringify({ ...pendingRequest(), amount: 1.005 })])('damaged pending data remains intact and prevents a new adjustment (%#)', async saved => {
	localStorage.setItem(storageKey, saved);
	const view = render(Wallet, { global });
	expect(view.getByRole('alert')).toBeTruthy();
	expect((view.getByLabelText(i18n.ts._wallet.amount) as HTMLInputElement).disabled).toBe(true);
	await fireEvent.click(view.getByRole('button', { name: i18n.ts.selectUser }));
	await fireEvent.click(view.getByRole('button', { name: i18n.ts._wallet.increase }));
	expect(mocks.selectUser).not.toHaveBeenCalled();
	expect(mocks.confirm).not.toHaveBeenCalled();
	expect(mocks.api).not.toHaveBeenCalled();
	expect(localStorage.getItem(storageKey)).toBe(saved);
});

test('unavailable locks or a failed local write never send an unprotected adjustment', async () => {
	Object.defineProperty(navigator, 'locks', { value: undefined, configurable: true });
	const view = await form(10);
	await fireEvent.click(view.getByRole('button', { name: i18n.ts._wallet.increase }));
	expect(mocks.toast).toHaveBeenCalledWith(i18n.ts._marketplace.securePurchaseUnavailable, 'error');
	expect(mocks.confirm).not.toHaveBeenCalled();
	expect(mocks.api).not.toHaveBeenCalled();
	expect(localStorage.getItem(storageKey)).toBeNull();
	Object.defineProperty(navigator, 'locks', { value: { request: mocks.lockRequest }, configurable: true });
	vi.spyOn(localStorage, 'setItem').mockImplementationOnce(() => { throw new Error('storage denied'); });
	await fireEvent.click(view.getByRole('button', { name: i18n.ts._wallet.increase }));
	await waitFor(() => expect(view.getByRole('alert')).toBeTruthy());
	expect(mocks.api).not.toHaveBeenCalled();
	expect(localStorage.getItem(storageKey)).toBeNull();
});

test.each([false, true])('only a first explicit rejection clears pending data; retrying=%s', async retrying => {
	if (retrying) localStorage.setItem(storageKey, JSON.stringify(pendingRequest()));
	const view = retrying ? render(Wallet, { global }) : await form(10);
	mocks.api.mockRejectedValueOnce({ code: 'INSUFFICIENT_BALANCE' });
	await fireEvent.click(view.getByRole('button', { name: retrying ? i18n.ts.retry : i18n.ts._wallet.increase }));
	await waitFor(() => expect(mocks.toast).toHaveBeenCalledWith(i18n.ts._wallet.insufficientBalance, 'error'));
	expect(localStorage.getItem(storageKey)).toBe(retrying ? JSON.stringify(pendingRequest()) : null);
});

test('leaving the page cancels a queued adjustment before it can be persisted or sent', async () => {
	const gate = deferred<void>();
	lockQueue = gate.promise;
	const view = await form(10);
	await fireEvent.click(view.getByRole('button', { name: i18n.ts._wallet.increase }));
	await waitFor(() => expect(mocks.lockRequest).toHaveBeenCalledOnce());
	view.unmount();
	gate.resolve();
	await expect(mocks.lockRequest.mock.results[0].value).rejects.toMatchObject({ name: 'AbortError' });
	expect(mocks.api).not.toHaveBeenCalled();
	expect(localStorage.getItem(storageKey)).toBeNull();
	expect(mocks.toast).not.toHaveBeenCalled();
});

test('a confirmation from a previous page activation cannot start a new adjustment after returning', async () => {
	const pageActive = ref(true);
	const confirmation = deferred<{ canceled: boolean }>();
	mocks.confirm.mockReturnValueOnce(confirmation.promise);
	const view = await form(10, '', pageActive);
	await fireEvent.click(view.getByRole('button', { name: i18n.ts._wallet.increase }));
	pageActive.value = false;
	await nextTick();
	pageActive.value = true;
	await nextTick();
	confirmation.resolve({ canceled: false });
	await nextTick();
	expect(mocks.lockRequest).not.toHaveBeenCalled();
	expect(mocks.api).not.toHaveBeenCalled();
	expect(localStorage.getItem(storageKey)).toBeNull();
});

test('an already sent adjustment keeps its request when the response is lost after leaving', async () => {
	const response = deferred<{ balance: number; adjusted: boolean }>();
	mocks.api.mockReturnValueOnce(response.promise);
	const view = await form(10);
	await fireEvent.click(view.getByRole('button', { name: i18n.ts._wallet.increase }));
	await waitFor(() => expect(mocks.api).toHaveBeenCalledOnce());
	const saved = localStorage.getItem(storageKey);
	view.unmount();
	response.reject(new Error('response lost'));
	await mocks.lockRequest.mock.results[0].value;
	expect(localStorage.getItem(storageKey)).toBe(saved);
	expect(mocks.toast).not.toHaveBeenCalled();
	const reopened = render(Wallet, { global });
	await fireEvent.click(reopened.getByRole('button', { name: i18n.ts.retry }));
	await waitFor(() => expect(reopened.getByRole('status')).toBeTruthy());
	expect(mocks.api.mock.calls[1]).toEqual(mocks.api.mock.calls[0]);
});

describe('tip pending request protection', () => {
	const tipStorageKey = 'wallet-tip:admin:selected:note:note-one';
	const target = { type: 'note' as const, id: 'note-one' };
	const recipient = { id: 'selected', username: 'alice', name: 'Alice', host: null } as entities.UserLite;
	const tipRequest = (requestId = '00000000-0000-4000-8000-000000000001'): entities.IWalletTipRequest => ({
		userId: 'selected', amount: 10, message: '支持', requestId, targetType: 'note', targetId: 'note-one',
	});
	const renderTip = (enableTipping?: boolean) => render(MkTipDialog, { props: { recipient: { ...recipient, ...(enableTipping != null ? { enableTipping } : {}) }, target } });
	const tipCalls = () => mocks.api.mock.calls.filter(([endpoint]) => endpoint === 'i/wallet/tip');
	const submitTip = (view: ReturnType<typeof renderTip>) => fireEvent.submit(view.container.querySelector<HTMLFormElement>('form')!);

	beforeEach(() => {
		mocks.api.mockImplementation(async (endpoint: string) => endpoint === 'i/wallet' ? { balance: 10000, reservedBalance: 0 } : { balance: 9990, amount: 10, sent: true });
		mocks.lockRequest.mockImplementation((_name: string, callback: () => Promise<void>) => {
			const result = lockQueue.then(callback);
			lockQueue = result.catch(() => {});
			return result;
		});
	});

	test('blocks a new tip to a user who disabled tipping before writing a pending request', async () => {
		const randomId = vi.spyOn(crypto, 'randomUUID');
		const view = renderTip(false);
		await submitTip(view);
		expect(mocks.toast).toHaveBeenCalledWith(i18n.ts._wallet.tippingDisabled, 'error');
		expect(tipCalls()).toHaveLength(0);
		expect(mocks.lockRequest).not.toHaveBeenCalled();
		expect(randomId).not.toHaveBeenCalled();
		expect(localStorage.getItem(tipStorageKey)).toBeNull();
	});

	test('clears a new pending request when the recipient disabled tipping after the dialog opened', async () => {
		mocks.api.mockImplementation(async (endpoint: string) => {
			if (endpoint === 'i/wallet') return { balance: 10000, reservedBalance: 0 };
			throw Object.assign(new Error('Tipping disabled'), { code: 'TIPPING_DISABLED' });
		});
		const view = renderTip();
		await submitTip(view);
		await waitFor(() => expect(tipCalls()).toHaveLength(1));
		await mocks.lockRequest.mock.results[0].value;
		expect(mocks.toast).toHaveBeenCalledWith(i18n.ts._wallet.tippingDisabled, 'error');
		expect(localStorage.getItem(tipStorageKey)).toBeNull();
	});

	test.each(['confirmed', 'rejected'])('retries the original uncertain tip when tipping is disabled and its result is %s', async outcome => {
		const request = tipRequest();
		const raw = JSON.stringify(request);
		localStorage.setItem(tipStorageKey, raw);
		mocks.api.mockImplementation(async (endpoint: string) => {
			if (endpoint === 'i/wallet') return { balance: 9990, reservedBalance: 0 };
			if (outcome === 'rejected') throw Object.assign(new Error('Tipping disabled'), { code: 'TIPPING_DISABLED' });
			return { balance: 9990, amount: 10, sent: false };
		});
		const randomId = vi.spyOn(crypto, 'randomUUID');
		const view = renderTip(false);
		await submitTip(view);
		await waitFor(() => expect(tipCalls()).toHaveLength(1));
		await mocks.lockRequest.mock.results[0].value;
		expect(tipCalls()[0]).toEqual(['i/wallet/tip', request, 'admin-token']);
		expect(randomId).not.toHaveBeenCalled();
		expect(localStorage.getItem(tipStorageKey)).toBe(outcome === 'confirmed' ? null : raw);
		if (outcome === 'rejected') expect(mocks.toast).toHaveBeenCalledWith(i18n.ts._wallet.tippingDisabled, 'error');
	});

	test.each(['{broken', 'null', JSON.stringify({ ...tipRequest(), targetId: 'other-note' })])('tip keeps malformed or unknown pending data and blocks replacement (%#)', async raw => {
		localStorage.setItem(tipStorageKey, raw);
		const randomId = vi.spyOn(crypto, 'randomUUID');
		const view = renderTip();
		expect(view.getByRole('alert').textContent).toContain(i18n.ts._wallet.loadFailed);
		expect(view.getByLabelText(i18n.ts._tip.amount)).toHaveProperty('disabled', true);
		expect(view.getByLabelText(i18n.ts._tip.message)).toHaveProperty('disabled', true);
		await submitTip(view);
		await fireEvent.click(within(view.getByRole('alert')).getByRole('button', { name: i18n.ts.retry }));
		expect(mocks.lockRequest).not.toHaveBeenCalled();
		expect(tipCalls()).toHaveLength(0);
		expect(randomId).not.toHaveBeenCalled();
		expect(localStorage.getItem(tipStorageKey)).toBe(raw);
	});

	test('tip retries a historical API-valid message and request ID without rewriting the stored request', async () => {
		const request = { ...tipRequest('00000000-0000-0000-0000-000000000001'), message: '谢'.repeat(100) };
		localStorage.setItem(tipStorageKey, JSON.stringify(request));
		const view = renderTip();
		const write = vi.spyOn(localStorage, 'setItem');
		const randomId = vi.spyOn(crypto, 'randomUUID');
		expect(view.getByLabelText(i18n.ts._tip.message)).toHaveProperty('value', request.message);
		await submitTip(view);
		await waitFor(() => expect(tipCalls()).toHaveLength(1));
		await mocks.lockRequest.mock.results[0].value;
		expect(tipCalls()[0]).toEqual(['i/wallet/tip', request, 'admin-token']);
		expect(write).not.toHaveBeenCalled();
		expect(randomId).not.toHaveBeenCalled();
		expect(localStorage.getItem(tipStorageKey)).toBeNull();
	});

	test.each([['admin', 'replacement-token'], ['another-account', 'another-token']])('tip keeps the opening account token when the current account changes to %s before the lock', async (id, token) => {
		const gate = deferred<void>();
		lockQueue = gate.promise;
		const view = renderTip();
		await submitTip(view);
		await waitFor(() => expect(mocks.lockRequest).toHaveBeenCalledOnce());
		Object.assign(mocks.account, { id, token });
		gate.resolve();
		await mocks.lockRequest.mock.results[0].value;
		expect(tipCalls()).toHaveLength(1);
		expect(tipCalls()[0]).toEqual(['i/wallet/tip', expect.objectContaining({ userId: 'selected', amount: 10 }), 'admin-token']);
		expect(mocks.lockRequest).toHaveBeenCalledWith(tipStorageKey, expect.any(Function));
		expect(localStorage.getItem(tipStorageKey)).toBeNull();
	});

	test.each([null, JSON.stringify(tipRequest('00000000-0000-4000-8000-000000000002')), '{broken'])('tip queued retry never recreates or replaces a request changed before the lock (%#)', async replacement => {
		localStorage.setItem(tipStorageKey, JSON.stringify(tipRequest()));
		const gate = deferred<void>();
		lockQueue = gate.promise;
		const view = renderTip();
		await submitTip(view);
		await waitFor(() => expect(mocks.lockRequest).toHaveBeenCalledOnce());
		if (replacement == null) localStorage.removeItem(tipStorageKey);
		else localStorage.setItem(tipStorageKey, replacement);
		const write = vi.spyOn(localStorage, 'setItem');
		gate.resolve();
		await mocks.lockRequest.mock.results[0].value;
		expect(tipCalls()).toHaveLength(0);
		expect(write).not.toHaveBeenCalled();
		expect(localStorage.getItem(tipStorageKey)).toBe(replacement);
	});

	test('tip preserves an uncertain request across tabs and broadcasts its confirmation without sending again', async () => {
		const gate = deferred<void>();
		lockQueue = gate.promise;
		const first = renderTip();
		const other = renderTip();
		const response = deferred<entities.IWalletTipResponse>();
		mocks.api.mockImplementation(async (endpoint: string) => endpoint === 'i/wallet' ? { balance: 10000, reservedBalance: 0 } : response.promise);
		await submitTip(first);
		await submitTip(other);
		await waitFor(() => expect(mocks.lockRequest).toHaveBeenCalledTimes(2));
		gate.resolve();
		await waitFor(() => expect(tipCalls()).toHaveLength(1));
		const original = localStorage.getItem(tipStorageKey)!;
		expect(first.emitted().closed).toHaveLength(1);
		response.reject(new TypeError('response lost'));
		await mocks.lockRequest.mock.results[1].value;
		expect(tipCalls()).toHaveLength(1);
		expect(localStorage.getItem(tipStorageKey)).toBe(original);
		first.unmount();
		other.unmount();
		const observer = renderTip();
		const retry = renderTip();
		mocks.api.mockResolvedValue({ balance: 9990, amount: 10, sent: false });
		await submitTip(retry);
		await waitFor(() => expect(tipCalls()).toHaveLength(2));
		await mocks.lockRequest.mock.results[2].value;
		await nextTick();
		expect(tipCalls()[1]).toEqual(tipCalls()[0]);
		expect(localStorage.getItem(tipStorageKey)).toBeNull();
		expect(within(observer.container as HTMLElement).getByRole('button', { name: i18n.ts._tip.send })).toBeTruthy();
		expect(within(observer.container as HTMLElement).getByLabelText(i18n.ts._tip.amount)).toHaveProperty('disabled', false);
	});

	test('tip leaves an unknown earlier charge pending when a retry is explicitly rejected', async () => {
		const raw = JSON.stringify(tipRequest());
		localStorage.setItem(tipStorageKey, raw);
		mocks.api.mockImplementation(async (endpoint: string) => {
			if (endpoint === 'i/wallet') return { balance: 0, reservedBalance: 0 };
			throw Object.assign(new Error('Insufficient balance'), { code: 'INSUFFICIENT_BALANCE' });
		});
		const view = renderTip();
		await submitTip(view);
		await waitFor(() => expect(mocks.toast).toHaveBeenCalledWith(i18n.ts._wallet.insufficientBalance, 'error'));
		expect(tipCalls()[0]).toEqual(['i/wallet/tip', tipRequest(), 'admin-token']);
		expect(localStorage.getItem(tipStorageKey)).toBe(raw);
	});

	test('tip late success cannot delete another pending request', async () => {
		const response = deferred<entities.IWalletTipResponse>();
		mocks.api.mockImplementation(async (endpoint: string) => endpoint === 'i/wallet' ? { balance: 10000, reservedBalance: 0 } : response.promise);
		const view = renderTip();
		await submitTip(view);
		await waitFor(() => expect(tipCalls()).toHaveLength(1));
		const replacement = JSON.stringify(tipRequest('00000000-0000-4000-8000-000000000002'));
		localStorage.setItem(tipStorageKey, replacement);
		response.resolve({ balance: 9990, amount: 10, sent: true });
		await mocks.lockRequest.mock.results[0].value;
		expect(localStorage.getItem(tipStorageKey)).toBe(replacement);
	});
});

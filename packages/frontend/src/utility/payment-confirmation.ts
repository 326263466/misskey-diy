/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { $i } from '@/i.js';
import { miLocalStorage } from '@/local-storage.js';
import { i18n } from '@/i18n.js';
import * as os from '@/os.js';
import { misskeyApi } from '@/utility/misskey-api.js';
import { isCoinAmount, toCoinUnits } from '@/utility/coins.js';

export type PaymentConfirmationOptions = {
	title: string;
	amount: number;
	account: { id: string; username: string; token: string };
	recipient?: string;
	description?: string;
	details?: readonly { label: string; value: string }[];
	isCurrent?: () => boolean;
	signal?: AbortSignal;
};

/** 只确认冻结的交易明细；业务方继续负责幂等落盘与真正扣款。 */
export function confirmPayment(options: PaymentConfirmationOptions): Promise<boolean> {
	const { signal, isCurrent } = options;
	const account = Object.freeze({ ...options.account });
	const snapshot = Object.freeze({
		title: options.title, amount: options.amount,
		account: Object.freeze({ id: account.id, username: account.username }),
		recipient: options.recipient, description: options.description,
		details: Object.freeze(options.details?.map(detail => Object.freeze({ ...detail })) ?? []),
	});
	const session = { id: $i?.id, token: $i?.token };
	let savedSession: string | null;
	try { savedSession = miLocalStorage.getItem('account'); } catch {
		os.toast(i18n.ts._wallet.loadFailed, 'error');
		return Promise.resolve(false);
	}
	const current = () => {
		try {
			return !signal?.aborted && (!isCurrent || isCurrent()) && session.id === $i?.id && session.token === $i?.token && savedSession === miLocalStorage.getItem('account');
		} catch { return false; }
	};
	if (!current() || !account.id || !account.username || !account.token || !isCoinAmount(snapshot.amount) || snapshot.amount < 0) return Promise.resolve(false);
	const returnFocusTo = window.document.activeElement instanceof HTMLElement ? window.document.activeElement : undefined;
	return new Promise(resolve => {
		const controller = new AbortController();
		let settled = false;
		let disposed = false;
		let popup: { dispose: () => void } | undefined;
		let balance: number | undefined;

		function settle(confirmed: boolean): void {
			if (settled) return;
			settled = true;
			signal?.removeEventListener('abort', abort);
			resolve(confirmed && current() && balance != null && toCoinUnits(balance) >= toCoinUnits(snapshot.amount));
		}

		function dispose(): void {
			if (disposed) return;
			disposed = true;
			popup?.dispose();
		}

		function abort(): void {
			controller.abort();
			settle(false);
			dispose();
		}

		signal?.addEventListener('abort', abort, { once: true });
		void (async () => {
			try {
				const wallet = await misskeyApi('i/wallet', {}, account.token, controller.signal);
				if (settled || !current()) { settle(false); return; }
				if (!isCoinAmount(wallet.balance) || wallet.balance < 0) throw new Error('Invalid wallet balance');
				balance = wallet.balance;
				const component = await import('@/components/MkPaymentConfirmDialog.vue');
				if (settled || !current()) { settle(false); return; }
				popup = os.popup(component.default, { ...snapshot, balance, returnFocusTo }, {
					done: settle,
					closed: () => { settle(false); dispose(); },
				});
				if (disposed) popup.dispose();
			} catch {
				if (!settled && current()) os.toast(i18n.ts._wallet.loadFailed, 'error');
				settle(false);
				dispose();
			}
		})();
	});
}

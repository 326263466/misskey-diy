/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import type { entities } from 'misskey-js';
import type { Router } from '@/router.js';
import type { EntryDecision } from '@/lib/nirax.js';
import { $i } from '@/i.js';
import { i18n } from '@/i18n.js';
import { getAccountSessionErrorReason } from '@/utility/account-session-error.js';
import * as os from '@/os.js';
import { getAccountWithSigninDialog } from '@/accounts.js';
import { getUrlWithLoginId } from '@/utility/login-id.js';
import { getApiErrorStatus, misskeyApi } from '@/utility/misskey-api.js';
import { confirmPayment } from '@/utility/payment-confirmation.js';
import { miLocalStorage } from '@/local-storage.js';

async function requestCircleAdmission(circle: entities.Channel, current: () => boolean, destination: string, beforePurchase: () => boolean | Promise<boolean>, token?: string): Promise<EntryDecision> {
	if (!current()) return false;
	if (circle.canRead) return true;
	const price = circle.admissionPrice;
	if (circle.listingType === 'exclusive' || price == null || circle.isArchived) {
		const text = circle.listingType === 'exclusive' ? i18n.ts._homeCircles.exclusiveAccess : circle.isArchived ? i18n.ts.thisChannelArchived : i18n.ts._homeCircles.priceUnavailable;
		await os.alert({ type: 'info', title: circle.name, text });
		return false;
	}
	if (!$i && !token) {
		const { canceled } = await os.confirm({
			type: 'info', title: circle.name, text: i18n.tsx._homeCircles.paidAccess({ price }), okText: i18n.ts._homeCircles.choosePaymentAccount,
		});
		if (canceled || !current()) return false;
		const account = await getAccountWithSigninDialog();
		if (!account || !current()) return false;
		// Recheck with the selected wallet: it may already own admission, or the price may have changed.
		const admitted = await checkCircleAdmission(circle.id, current, destination, beforePurchase, account.token);
		if (admitted !== true || !current()) return false;
		const url = new URL(getUrlWithLoginId(destination, account.id));
		return { documentPath: url.pathname + url.search + url.hash };
	}
	const session = $i ? { id: $i.id, token: $i.token } : null;
	let storedSession: string | null;
	try { storedSession = miLocalStorage.getItem('account'); } catch {
		await os.alert({ type: 'error', text: i18n.ts._wallet.loadFailed });
		return false;
	}
	const paymentCurrent = () => {
		try {
			return current() && ($i?.id ?? null) === (session?.id ?? null) && ($i?.token ?? null) === (session?.token ?? null) && miLocalStorage.getItem('account') === storedSession;
		} catch { return false; }
	};
	const paymentToken = token ?? $i!.token;
	const payer = $i?.token === paymentToken ? $i : await misskeyApi('i', {}, paymentToken);
	if (!paymentCurrent()) return false;
	const confirmed = await confirmPayment({
		title: circle.name,
		amount: price,
		account: { id: payer.id, username: payer.username, token: paymentToken },
		description: i18n.tsx._homeCircles.paidAccess({ price }),
		isCurrent: paymentCurrent,
	});
	if (!confirmed || !paymentCurrent() || !await beforePurchase() || !paymentCurrent()) return false;
	try {
		const result = await misskeyApi('channels/purchase', { channelId: circle.id, expectedPrice: price }, paymentToken);
		if (!paymentCurrent()) return false;
		os.success(result.purchased ? i18n.tsx._homeCircles.joinedPaid({ amount: result.amount }) : i18n.ts._homeCircles.joined);
		return paymentCurrent();
	} catch (err) {
		const code = (err as { code?: string })?.code;
		await os.alert({ type: 'error', text: code === 'CHANNEL_PRICE_CHANGED' ? i18n.ts._homeCircles.priceChanged : code === 'INSUFFICIENT_POINTS' ? i18n.ts._wallet.insufficientPoints : i18n.ts.somethingHappened });
		return false;
	}
}

function isChannelReadError(error: unknown): boolean {
	if (error === 404) return true;
	if (error == null || typeof error !== 'object' || getAccountSessionErrorReason(error)) return false;
	const code = 'code' in error && typeof error.code === 'string' ? error.code : '';
	if (['LOGIN_REQUIRED', 'CREDENTIAL_REQUIRED', 'CONTENT_RESTRICTED_BY_USER', 'CONTENT_RESTRICTED_BY_SERVER'].includes(code)) return false;
	const status = getApiErrorStatus(error);
	return code === 'NO_SUCH_CHANNEL' || (status != null && status >= 400 && status < 600);
}

export async function checkCircleAdmission(id: string, current: () => boolean, destination: string, beforePurchase: () => boolean | Promise<boolean> = () => true, token?: string): Promise<EntryDecision> {
	try {
		const circle = await misskeyApi('channels/show', { channelId: id, detail: false }, token).catch((error: unknown) => {
			// The destination owns primary read errors; a selected payment account does not.
			if (token == null && isChannelReadError(error)) return null;
			throw error;
		});
		return circle == null ? current() : await requestCircleAdmission(circle, current, destination, beforePurchase, token);
	} catch (err) {
		if (current()) await os.alert({ type: 'error', text: i18n.ts.somethingHappened });
		return false;
	}
}

export async function handleDirectCircleEntry(router: Router, circle: entities.Channel) {
	const destination = router.getCurrentFullPath();
	if (router.current.props.get('channelId') !== circle.id) return;
	router.replace('/channels');
	const directoryEntry = router.navigationRef.value.entryId;
	const current = () => router.getCurrentFullPath() === '/channels' && directoryEntry === router.navigationRef.value.entryId;
	const decision = await requestCircleAdmission(circle, current, destination, current);
	if (!decision || !current()) return;
	if (decision === true) router.pushByPath(destination);
	else router.emit('forcePush', { fullPath: decision.documentPath, onInit: false });
}

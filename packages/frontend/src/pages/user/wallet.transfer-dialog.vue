<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<MkModalWindow ref="dialogEl" :width="360" :height="420" autoHeight :closeOnBackdrop="false" :closeButtonRight="true" @close="dismiss" @closed="emit('closed')">
	<template #header>{{ i18n.ts._transfer.title }}</template>
	<form :class="$style.body" @submit.prevent="send">
		<MkButton full transparent :class="$style.recipient" :disabled="busy || closing || storageError || pending != null" aria-haspopup="dialog" @click="selectRecipient">
			<span :class="$style.recipientLabel">{{ i18n.ts._transfer.recipient }}</span>
			<span :class="$style.recipientChoice">{{ recipient ? `@${recipient.username}` : i18n.ts._transfer.selectRecipient }}</span>
		</MkButton>
		<MkInput v-model="amount" type="number" :class="$style.amountInput" min="0.01" max="2000000000" step="0.01" inputmode="decimal" :disabled="busy || closing || storageError || pending != null" required>
			<template #label>{{ i18n.ts._transfer.amount }}</template>
			<template #suffix><span :class="$style.coinUnit">{{ i18n.ts._transfer.coinUnit }}</span></template>
		</MkInput>
		<label :class="[$style.field, $style.message]"><span>{{ i18n.ts._transfer.message }}</span><input v-model="message" type="text" :aria-invalid="messageLength > CONTENT_LIMITS.transferMemo" :disabled="busy || closing || storageError || pending != null"><span v-if="messageLength > CONTENT_LIMITS.transferMemo" class="_inputCounter _inputCounterOver">{{ messageLength }}/{{ CONTENT_LIMITS.transferMemo }}</span></label>
		<p :class="$style.caption">{{ i18n.ts._transfer.description }}</p>
		<p v-if="pending" role="status" :class="$style.notice">{{ i18n.ts._transfer.pendingRequest }}</p>
		<div v-if="storageError" role="alert" class="_gaps_s" :class="$style.error"><p>{{ i18n.ts._wallet.loadFailed }}</p><MkButton small :disabled="busy || closing" @click="restorePending">{{ i18n.ts.retry }}</MkButton></div>
		<div :class="$style.actions">
			<MkButton :disabled="busy || closing" @click="dismiss">{{ i18n.ts.cancel }}</MkButton>
			<MkButton type="submit" primary :disabled="busy || closing || storageError || (!pending && !canSend)" :wait="busy || closing">{{ pending ? i18n.ts.retry : i18n.ts._transfer.send }}</MkButton>
		</div>
	</form>
</MkModalWindow>
</template>

<script lang="ts" setup>
import { computed, onBeforeUnmount, ref, useTemplateRef, watch } from 'vue';
import { CONTENT_LIMITS } from 'misskey-js';
import type { entities } from 'misskey-js';
import MkButton from '@/components/MkButton.vue';
import MkInput from '@/components/MkInput.vue';
import MkModalWindow from '@/components/MkModalWindow.vue';
import { $i, ensureSignin } from '@/i.js';
import { i18n } from '@/i18n.js';
import { miLocalStorage } from '@/local-storage.js';
import { isCoinAmount } from '@/utility/coins.js';
import { misskeyApi } from '@/utility/misskey-api.js';
import { transferError } from '@/utility/transfer.js';
import { createPendingRequestChannel } from '@/utility/wallet.js';
import { confirmPayment } from '@/utility/payment-confirmation.js';
import * as os from '@/os.js';

const props = defineProps<{ signal: AbortSignal }>();
const emit = defineEmits<{ (event: 'sent'): void; (event: 'closed'): void }>();
const dialogEl = useTemplateRef('dialogEl');
const { id, username, token } = ensureSignin();
const account = { id, username, token };

function storedSession(): string | null {
	try {
		const saved = miLocalStorage.getItemAsJson('account');
		return JSON.stringify([saved?.id ?? null, saved?.token ?? null]);
	} catch { return null; }
}

const openingSession = storedSession();
const currentAccount = () => $i?.id === account.id && $i.token === account.token
	&& openingSession === JSON.stringify([account.id, account.token]) && storedSession() === openingSession;
const storageKey = `wallet-transfer:${account.id}` as const;
const recipient = ref<{ id: string; username: string } | null>(null);
const amount = ref(1);
const message = ref('');
const messageLength = computed(() => Array.from(message.value).length);
const pending = ref<entities.TransfersCreateRequest | null>(null);
const busy = ref(false);
const closing = ref(false);
const storageError = ref(false);
const active = ref(!props.signal.aborted);
const lifecycleController = new AbortController();
const pendingChannel = createPendingRequestChannel(storageKey, () => {
	if (active.value && !busy.value && !closing.value) restorePending();
});
const canSend = computed(() => recipient.value != null && recipient.value.id !== account.id && isCoinAmount(amount.value) && amount.value > 0 && amount.value <= 2_000_000_000 && messageLength.value <= CONTENT_LIMITS.transferMemo);

function readPending(): entities.TransfersCreateRequest | null {
	const raw = miLocalStorage.getItem(storageKey);
	if (raw == null) return null;
	const saved = JSON.parse(raw) as entities.TransfersCreateRequest | null;
	if (!saved || typeof saved.recipientId !== 'string' || !saved.recipientId || saved.recipientId.length > 32
		|| typeof saved.requestId !== 'string' || !/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(saved.requestId)
		|| typeof saved.amount !== 'number' || !isCoinAmount(saved.amount) || saved.amount <= 0 || saved.amount > 2_000_000_000
		|| (saved.message != null && (typeof saved.message !== 'string' || Array.from(saved.message).length > CONTENT_LIMITS.transferMemo))) throw new Error('Invalid pending transfer');
	return { recipientId: saved.recipientId, amount: saved.amount, message: saved.message ?? '', requestId: saved.requestId };
}

function restorePending(): boolean {
	try {
		const saved = readPending();
		// 其他标签页已确认的请求不能留在表单中变成一次新转账。
		if (!saved && pending.value) { recipient.value = null; amount.value = 1; message.value = ''; }
		pending.value = saved;
		if (saved) {
			recipient.value = { id: saved.recipientId, username: saved.recipientId };
			amount.value = saved.amount;
			message.value = saved.message ?? '';
		}
		storageError.value = false;
		return true;
	} catch {
		// 无法读取的请求可能已扣款，不能覆盖。
		storageError.value = true;
		return false;
	}
}

function notifyPendingChanged() {
	pendingChannel.notify();
}

function closePendingChannel() {
	pendingChannel.close();
}

function clearPending(requestId: string) {
	try {
		if (readPending()?.requestId !== requestId) return;
		miLocalStorage.removeItem(storageKey);
		if (pending.value?.requestId === requestId) pending.value = null;
		notifyPendingChanged();
	} catch { storageError.value = true; }
}

restorePending();

async function selectRecipient() {
	if (!active.value || busy.value || closing.value || storageError.value || pending.value) return;
	try {
		const user = await os.selectUser({ includeSelf: false, localOnly: true, signal: lifecycleController.signal });
		if (user && active.value && !busy.value && !closing.value && !storageError.value && !pending.value) recipient.value = user;
	} catch { if (active.value) os.toast(i18n.ts._wallet.operationFailed, 'error'); }
}

async function send() {
	if (!active.value || !currentAccount() || busy.value || closing.value || storageError.value || (!pending.value && !canSend.value)) return;
	if (!navigator.locks || (!pending.value && !crypto.randomUUID)) { os.toast(i18n.ts._marketplace.securePurchaseUnavailable, 'error'); return; }
	const expectedRequestId = pending.value?.requestId;
	const draft = { recipientId: recipient.value!.id, amount: amount.value, message: message.value };
	const recipientName = `@${recipient.value!.username}`;
	const isCurrent = () => active.value && !closing.value && currentAccount();
	busy.value = true;
	try {
		if (expectedRequestId == null && !await confirmPayment({
			title: i18n.ts._transfer.title, amount: draft.amount, account, recipient: recipientName,
			...(draft.message ? { details: [{ label: i18n.ts._transfer.message, value: draft.message }] } : {}),
			isCurrent, signal: lifecycleController.signal,
		})) return;
		if (!isCurrent()) return;
		// 锁覆盖落盘、发送和按 ID 清理；广播只通知重读，不传请求或凭据。
		await navigator.locks.request(storageKey, { signal: lifecycleController.signal }, async () => {
			if (!isCurrent() || !restorePending()) return;
			if (expectedRequestId != null ? pending.value?.requestId !== expectedRequestId : pending.value != null) return;
			const retrying = pending.value != null;
			const request = pending.value ?? { ...draft, requestId: crypto.randomUUID() };
			if (!retrying) {
				try { miLocalStorage.setItem(storageKey, JSON.stringify(request)); } catch { storageError.value = true; return; }
				pending.value = request;
				notifyPendingChanged();
			}
			let result: entities.TransfersCreateResponse;
			try {
				// 离开页面只取消排队，不中止已发出的转账；结果未知时保留同一请求。
				result = await misskeyApi('transfers/create', { ...request }, account.token);
			} catch (cause) {
				if (!retrying && ['INVALID_PARAM', 'INVALID_TRANSFER', 'TRANSFER_ACCESS_DENIED', 'INSUFFICIENT_WALLET_BALANCE', 'WALLET_BALANCE_LIMIT'].includes((cause as { code?: string } | null)?.code ?? '')) clearPending(request.requestId);
				if (active.value) os.toast(transferError(cause), 'error');
				return;
			}
			// 清理存储失败不改报转账失败，保留记录供幂等确认。
			clearPending(request.requestId);
			if (!active.value) return;
			closing.value = true;
			os.toast(result.status === 'pending' ? i18n.ts._transfer.sentSuccess : i18n.ts._transfer._status[result.status]);
			emit('sent');
			dialogEl.value?.close();
		});
	} catch (cause) {
		if (active.value && !closing.value) os.toast(transferError(cause), 'error');
	} finally {
		busy.value = false;
		if (!active.value) closePendingChannel();
	}
}

function deactivate() {
	active.value = false;
	closing.value = true;
	lifecycleController.abort();
}

function dismiss() {
	if (busy.value || closing.value) return;
	deactivate();
	dialogEl.value?.close();
}

if (props.signal.aborted) deactivate();
else props.signal.addEventListener('abort', deactivate, { once: true });
watch(() => [$i?.id, $i?.token], () => { if (!currentAccount()) deactivate(); }, { flush: 'sync' });

function onAccountStorageChange(event: StorageEvent) {
	if ((event.key === 'account' || event.key == null) && !currentAccount()) deactivate();
}

window.addEventListener('storage', onAccountStorageChange);
onBeforeUnmount(() => {
	window.removeEventListener('storage', onAccountStorageChange);
	props.signal.removeEventListener('abort', deactivate);
	deactivate();
	// 已发送请求仍需广播真实结果，等串行任务结束后再释放频道。
	if (!busy.value) closePendingChannel();
});
</script>

<style lang="scss" module>
@use '../../styles/input.scss' as input;

.body { display: grid; gap: 14px; padding: var(--MI-cardPadding); }
.body p { margin: 0; overflow-wrap: anywhere; }
.recipient {
	min-height: 36px;
	padding: 0;
	font-size: 1em;

	&:not(:disabled):is(:hover, :active) { background: transparent; }
}
.recipientLabel { flex-shrink: 0; font-size: var(--MI-formLabelFontSize, .85em); }
.recipientChoice {
	flex: 1;
	min-width: 0;
	color: var(--MI_THEME-accent);
	font-size: .9em;
	line-height: 1.5;
	overflow-wrap: anywhere;
	text-align: end;
}
.amountInput :global(input) {
	font-variant-numeric: tabular-nums;
}
.coinUnit { color: var(--MI_THEME-fgTransparentWeak); font-size: .9em; }
.field { display: flex; flex-direction: column; gap: var(--MI-marginHalf); }
.field > span:first-child { font-size: var(--MI-formLabelFontSize, .85em); }
.message { position: relative; }
.field input {
	@include input.field;
	box-sizing: border-box;
	width: 100%;
	min-width: 0;
	height: var(--MI-controlHeight, 36px);
	padding: 0 12px;
	font: inherit;
	color: var(--MI_THEME-fg);
	border-radius: var(--MI-adminRadius, 6px);

	&[aria-invalid='true'] { padding-inline-end: 100px; }
}
.caption, .notice { font-size: .8em; line-height: 1.7; }
.caption { color: var(--MI_THEME-fgTransparentWeak); }
.notice { padding: 12px; color: var(--MI_THEME-infoFg); background: var(--MI_THEME-infoBg); border-radius: var(--MI-radius); }
.error { padding: 12px; background: color-mix(in srgb, var(--MI_THEME-error) 7%, var(--MI_THEME-panel)); border: 1px solid color-mix(in srgb, var(--MI_THEME-error) 16%, transparent); border-radius: var(--MI-radius); }
.actions { display: flex; justify-content: flex-end; gap: 8px; padding-top: 2px; }

@media (max-width: 400px) {
	.body { padding: var(--MI-cardPadding); }
}
</style>

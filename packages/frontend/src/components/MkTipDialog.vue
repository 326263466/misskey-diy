<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<MkModalWindow ref="dialogEl" :width="360" :height="440" autoHeight :closeOnBackdrop="false" :closeButtonRight="true" headerIcon="ti ti-heart-handshake" @close="dismiss" @closed="onClosed">
	<template #header>{{ i18n.ts._tip.title }}</template>
	<form class="_gaps_s" :class="$style.body" novalidate @submit.prevent="send">
		<div :class="$style.presets" role="group" :aria-label="i18n.ts._tip.quickAmounts">
			<MkButton v-for="preset in presetAmounts" :key="preset" type="button" :class="[$style.presetButton, { [$style.selected]: amount === preset }]" :aria-label="i18n.tsx._tip.presetAmount({ coins: preset })" :aria-pressed="amount === preset" :disabled="presetDisabled(preset)" @click="selectAmount(preset)">{{ preset }}</MkButton>
		</div>
		<div :class="$style.fields">
			<label :class="$style.field"><span>{{ i18n.ts._tip.amount }}</span><input v-model.number="amount" type="number" inputmode="decimal" min="1" max="1000" step="0.01" :title="i18n.ts._tip.amountRule" :disabled="confirming || closing || storageError || pending != null" required></label>
			<div :class="[$style.field, $style.messageField]">
				<label :for="messageInputId">{{ i18n.ts._tip.message }}</label>
				<input :id="messageInputId" v-model="message" type="text" :placeholder="i18n.ts._tip.messageHint" :disabled="confirming || closing || storageError || pending != null" :aria-describedby="messageHintId" :aria-invalid="!pending && messageLength > TIP_MESSAGE_LIMIT">
				<!-- 按字符计数，不用原生 maxlength（表情会按两个单位计）；只在超出时提示。 -->
				<span v-if="!pending && messageLength > TIP_MESSAGE_LIMIT" class="_inputCounter _inputCounterOver">{{ messageLength }}/{{ TIP_MESSAGE_LIMIT }}</span>
			</div>
			<span :id="messageHintId" hidden>{{ i18n.ts._tip.messageHint }}</span>
		</div>
		<p v-if="pending" :id="pendingHintId" :class="$style.srOnly">{{ i18n.ts._tip.pending }}</p>
		<div v-if="storageError" role="alert" class="_gaps_s"><p>{{ i18n.ts._wallet.loadFailed }}</p><MkButton type="button" small :disabled="closing" @click="restorePending">{{ i18n.ts.retry }}</MkButton></div>
		<MkButton type="submit" primary full :class="$style.submit" :disabled="confirming || closing || storageError || (!pending && !validAmount(amount))" :wait="confirming" :aria-describedby="pending ? pendingHintId : undefined" :title="pending ? i18n.ts._tip.pending : undefined">{{ pending ? i18n.ts.retry : i18n.ts._tip.send }}</MkButton>
	</form>
</MkModalWindow>
</template>

<script lang="ts" setup>
import { computed, onBeforeUnmount, ref, useId, useTemplateRef, watch } from 'vue';
import { CONTENT_LIMITS } from 'misskey-js';
import type { entities } from 'misskey-js';
import MkModalWindow from '@/components/MkModalWindow.vue';
import MkButton from '@/components/MkButton.vue';
import { $i, ensureSignin } from '@/i.js';
import { i18n } from '@/i18n.js';
import { miLocalStorage } from '@/local-storage.js';
import * as os from '@/os.js';
import { isCoinAmount } from '@/utility/coins.js';
import { misskeyApi } from '@/utility/misskey-api.js';
import { createPendingRequestChannel, walletRequestRejected } from '@/utility/wallet.js';
import { globalEvents } from '@/events.js';
import { confirmPayment } from '@/utility/payment-confirmation.js';

const props = defineProps<{ recipient: entities.UserLite; target?: { type: 'note' | 'page'; id: string } }>();
const emit = defineEmits<{ (event: 'closed'): void }>();
const dialogEl = useTemplateRef('dialogEl');
const messageHintId = useId();
const messageInputId = useId();
const pendingHintId = useId();
const { id: accountId, username: accountUsername, token: accountToken } = ensureSignin();
const account = { id: accountId, username: accountUsername, token: accountToken };
const confirmationController = new AbortController();

function storedSession(): string | null {
	try {
		const saved = miLocalStorage.getItemAsJson('account');
		return JSON.stringify([saved?.id ?? null, saved?.token ?? null]);
	} catch { return null; }
}

const openingSession = storedSession();
const currentAccount = () => $i?.id === accountId && $i.token === accountToken
	&& openingSession === JSON.stringify([accountId, accountToken]) && storedSession() === openingSession;
const storageKey = `wallet-tip:${accountId}:${props.recipient.id}${props.target ? `:${props.target.type}:${props.target.id}` : ''}` as const;
const presetAmounts = [5, 10, 20, 50, 100] as const;
const TIP_MESSAGE_LIMIT = 18;
const amount = ref<number | ''>('');
const message = ref('');
const messageLength = computed(() => Array.from(message.value).length);
const balance = ref<number | null>(null);
const pending = ref<entities.IWalletTipRequest | null>(null);
const storageError = ref(false);
const closing = ref(false);
const confirming = ref(false);
let active = true;
let processing = false;
const validAmount = (value: number | '') => typeof value === 'number' && isCoinAmount(value) && value >= 1 && value <= 1000;
const validationError = computed(() => {
	if (pending.value) return null;
	if (props.recipient.id === accountId || props.recipient.host != null) return i18n.ts._tip.notAllowed;
	if (!props.recipient.enableTipping) return i18n.ts._wallet.tippingDisabled;
	if (!validAmount(amount.value)) return i18n.ts._tip.invalidAmount;
	if (messageLength.value > TIP_MESSAGE_LIMIT) return i18n.tsx._dialog.charactersExceeded({ current: messageLength.value, max: TIP_MESSAGE_LIMIT });
	return null;
});

function readPending(): entities.IWalletTipRequest | null {
	const raw = miLocalStorage.getItem(storageKey);
	if (raw == null) return null;
	const saved = JSON.parse(raw) as entities.IWalletTipRequest | null;
	// 按 API 契约恢复已经发送的请求，不用新输入的短留言上限拒绝历史凭证。
	if (!saved || saved.userId !== props.recipient.id || saved.targetType !== props.target?.type || saved.targetId !== props.target?.id
		|| typeof saved.amount !== 'number' || !validAmount(saved.amount)
		|| (saved.message !== undefined && (typeof saved.message !== 'string' || Array.from(saved.message).length > CONTENT_LIMITS.tipMessage))
		|| typeof saved.requestId !== 'string' || !/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(saved.requestId)) throw new Error('Invalid pending tip');
	return { userId: saved.userId, amount: saved.amount, requestId: saved.requestId, ...(saved.message !== undefined ? { message: saved.message } : {}), ...(props.target ? { targetType: props.target.type, targetId: props.target.id } : {}) };
}

function restorePending(): boolean {
	try {
		const saved = readPending();
		// 其他标签页已确认的请求不能留在表单中变成一次新打赏。
		if (!saved && pending.value) { amount.value = ''; message.value = ''; }
		pending.value = saved;
		if (saved) { amount.value = saved.amount; message.value = saved.message ?? ''; }
		storageError.value = false;
		return true;
	} catch {
		// 无法核准的记录可能已经扣款，保留原值并阻止新请求覆盖。
		storageError.value = true;
		return false;
	}
}

const pendingChannel = createPendingRequestChannel(storageKey, () => {
	if (active && !confirming.value && !closing.value) restorePending();
});
let deferredRequest: { request: entities.IWalletTipRequest; retrying: boolean } | null = null;

function clearStoredPending(requestId: string) {
	try {
		if (readPending()?.requestId !== requestId) return;
		miLocalStorage.removeItem(storageKey);
		pendingChannel.notify();
	} catch { storageError.value = true; }
}

restorePending();

function presetDisabled(preset: number): boolean {
	return confirming.value || closing.value || storageError.value || pending.value != null || (balance.value != null && preset > balance.value);
}

function selectAmount(preset: typeof presetAmounts[number]) {
	if (!active || presetDisabled(preset)) return;
	amount.value = preset;
}

async function send() {
	if (confirming.value || closing.value || !active || !currentAccount() || storageError.value) return;
	if (validationError.value) {
		os.toast(validationError.value, 'error');
		return;
	}
	if (!navigator.locks || (!pending.value && !crypto.randomUUID)) { os.toast(i18n.ts._marketplace.securePurchaseUnavailable, 'error'); return; }
	const retrying = pending.value != null;
	const request = pending.value ? { ...pending.value } : {
		userId: props.recipient.id,
		amount: Number(amount.value),
		message: message.value.trim(),
		requestId: crypto.randomUUID(),
		...(props.target ? { targetType: props.target.type, targetId: props.target.id } : {}),
	};
	const isCurrent = () => active && !closing.value && currentAccount() && props.recipient.id === request.userId
		&& props.target?.type === request.targetType && props.target?.id === request.targetId;
	confirming.value = true;
	try {
		if (!retrying && !await confirmPayment({
			title: i18n.ts._tip.title, amount: request.amount, account, recipient: `@${props.recipient.username}`,
			...(request.message ? { details: [{ label: i18n.ts._tip.message, value: request.message }] } : {}),
			isCurrent, signal: confirmationController.signal,
		})) return;
		if (!isCurrent()) return;
		// 核准后关掉窗口；写入待处理请求和网络请求都在 closed 事件后执行。
		deferredRequest = { request, retrying };
		closing.value = true;
		dialogEl.value?.close();
	} finally { confirming.value = false; }
}

function onClosed() {
	const job = deferredRequest;
	deferredRequest = null;
	processing = job != null;
	emit('closed');
	if (job != null) queueMicrotask(() => {
		void processTipAfterClose(job.request, job.retrying).finally(() => { processing = false; pendingChannel.close(); });
	});
}

async function processTipAfterClose(request: entities.IWalletTipRequest, retrying: boolean): Promise<void> {
	const process = async () => {
		if (!currentAccount()) return;
		let existing: entities.IWalletTipRequest | null;
		try {
			existing = readPending();
		} catch {
			os.toast(i18n.ts._wallet.loadFailed, 'error');
			return;
		}
		// 原请求已被其他标签页确认或替换时，不重新落盘或换用另一笔请求。
		if (retrying ? existing?.requestId !== request.requestId : existing != null) return;
		if (!retrying) {
			try { miLocalStorage.setItem(storageKey, JSON.stringify(request)); } catch { os.toast(i18n.ts._tip.saveFailed, 'error'); return; }
			pendingChannel.notify();
		}
		try {
			await misskeyApi('i/wallet/tip', { ...request }, accountToken);
		} catch (cause) {
			// 重试被拒绝不能证明先前的未知请求未扣款，必须保留同一请求。
			const code = (cause as { code?: string } | null)?.code;
			if (!retrying && (walletRequestRejected(cause) || ['TIPPING_DISABLED', 'NO_SUCH_TIP_TARGET', 'RATE_LIMIT_EXCEEDED', 'CREDENTIAL_REQUIRED', 'AUTHENTICATION_FAILED', 'YOUR_ACCOUNT_SUSPENDED', 'USER_IS_DELETED', 'YOUR_ACCOUNT_MOVED', 'ACCESS_DENIED', 'PERMISSION_DENIED', 'ROLE_PERMISSION_DENIED'].includes(code ?? ''))) {
				clearStoredPending(request.requestId);
			}
			os.toast(tipError(cause), 'error');
			return;
		}
		// 清理失败不改报打赏失败，保留记录供幂等确认。
		clearStoredPending(request.requestId);
		if (request.targetType && request.targetId) {
			globalEvents.emit('contentTipSent', { targetType: request.targetType, targetId: request.targetId });
		}
	};

	try {
		await navigator.locks.request(storageKey, process);
	} catch (cause) {
		os.toast(tipError(cause), 'error');
	}
}

function tipError(cause: unknown): string {
	const code = (cause as { code?: string } | null)?.code;
	switch (code) {
		case 'INVALID_AMOUNT':
		case 'INVALID_PARAM': return i18n.ts._tip.invalidInput;
		case 'NO_SUCH_USER': return i18n.ts._tip.userUnavailable;
		case 'TIPPING_DISABLED': return i18n.ts._wallet.tippingDisabled;
		case 'REMOTE_USER':
		case 'WALLET_NOT_ALLOWED': return i18n.ts._tip.notAllowed;
		case 'NO_SUCH_TIP_TARGET': return i18n.ts._tip.targetUnavailable;
		case 'INSUFFICIENT_BALANCE': return i18n.ts._wallet.insufficientBalance;
		case 'BALANCE_LIMIT_EXCEEDED': return i18n.ts._tip.recipientBalanceLimit;
		case 'REQUEST_CONFLICT':
		case 'REQUEST_ID_CONFLICT': return i18n.ts._wallet.requestConflict;
		case 'RATE_LIMIT_EXCEEDED': return i18n.ts._tip.tooFrequent;
		case 'CREDENTIAL_REQUIRED':
		case 'AUTHENTICATION_FAILED': return i18n.ts._tip.signinRequired;
		case 'YOUR_ACCOUNT_SUSPENDED':
		case 'USER_IS_DELETED':
		case 'YOUR_ACCOUNT_MOVED':
		case 'ACCESS_DENIED':
		case 'PERMISSION_DENIED':
		case 'ROLE_PERMISSION_DENIED': return i18n.ts._tip.accountRestricted;
		case 'INTERNAL_ERROR': return i18n.ts._tip.serverError;
		default:
			if (code) return i18n.tsx._tip.unknownError({ code });
			if (cause instanceof TypeError) return i18n.ts._tip.networkError;
			return i18n.ts._tip.responseUnavailable;
	}
}

function dismiss() {
	if (closing.value) return;
	active = false;
	confirmationController.abort();
	dialogEl.value?.close();
}

watch(() => [$i?.id, $i?.token], () => { if (!currentAccount()) dismiss(); }, { flush: 'sync' });

function onAccountStorageChange(event: StorageEvent) {
	if ((event.key === 'account' || event.key == null) && !currentAccount()) dismiss();
}

window.addEventListener('storage', onAccountStorageChange);
void misskeyApi('i/wallet', {}, accountToken).then(wallet => { if (active && !closing.value) balance.value = wallet.balance; }).catch(() => { /* 余额由服务端在打赏时再次验证。 */ });
onBeforeUnmount(() => {
	window.removeEventListener('storage', onAccountStorageChange);
	active = false;
	confirmationController.abort();
	// 窗口先关闭，资金请求核准后再通知其他标签页。
	if (!processing) pendingChannel.close();
});
</script>

<style lang="scss" module>
@use '../styles/input.scss' as input;

.body { padding: var(--MI-cardPadding); }
.srOnly { position: absolute; width: 1px; height: 1px; padding: 0; margin: -1px; overflow: hidden; clip: rect(0, 0, 0, 0); white-space: nowrap; border: 0; }
.presets { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 6px; }
.presets > .presetButton { width: 100%; min-width: 0; min-height: 36px; padding: 4px; font-size: .95em; font-weight: 400; color: var(--MI_THEME-fg); background: var(--MI_THEME-panel); border: var(--MI-divider); border-radius: var(--MI-radius); }
.presets > .presetButton:hover:not(:disabled) { background: var(--MI_THEME-buttonHoverBg); border-color: var(--MI_THEME-accent); }
.presets > .selected { color: var(--MI_THEME-accent); background: var(--MI_THEME-accentedBg); border-color: var(--MI_THEME-accent); }
.fields { display: flex; flex-direction: column; gap: 8px; }
.field { display: grid; grid-template-columns: 5em minmax(0, 1fr); align-items: center; gap: var(--MI-marginHalf); }
.field > span, .field > label { color: var(--MI_THEME-fgTransparentWeak); font-size: .9em; white-space: nowrap; }
.field input { @include input.field; box-sizing: border-box; width: 100%; min-width: 0; min-height: 36px; padding: 6px 10px; font: inherit; color: var(--MI_THEME-fg); border-radius: var(--MI-radius); }
.messageField { align-items: center; }
.messageField input { font-size: .9em; }
.messageField { position: relative; }
.field input:disabled { opacity: .7; }
.body > .submit { min-height: 38px; border-radius: var(--MI-radius); font-weight: 700; }
</style>

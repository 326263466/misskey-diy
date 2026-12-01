<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<PageWithHeader contentCard>
	<div class="_pageBody _gaps_m">
		<section class="_gaps" :class="$style.section">
			<p :class="$style.caption">{{ i18n.ts._wallet.adjustDescription }}</p>
			<MkInfo v-if="pending">{{ i18n.ts._wallet.pending }}</MkInfo>
			<div v-if="storageError" role="alert" class="_gaps_s"><p>{{ i18n.ts._wallet.loadFailed }}</p><MkButton small :disabled="adjusting" @click="restorePending">{{ i18n.ts.retry }}</MkButton></div>
			<div class="_formField">
				<div>{{ i18n.ts.user }}</div>
				<div :class="$style.userSelection">
					<MkUserCardMini v-if="user" :user="user" :withChart="false" :class="$style.selectedUser"/>
					<p v-else-if="pending" class="_selectable">{{ pending.username }}</p>
					<MkButton small :disabled="adjusting || selecting || storageError || pending != null" @click="selectUser"><i class="ti ti-user-search" aria-hidden="true"></i> {{ i18n.ts.selectUser }}</MkButton>
				</div>
			</div>
			<MkInput v-model="amount" type="number" :min="-2000000000" :max="2000000000" :step="0.01" :disabled="adjusting || storageError || pending != null"><template #label>{{ i18n.ts._wallet.amount }}</template></MkInput>
			<MkTextarea v-model="reason" :counterMaxLength="500" :disabled="adjusting || storageError || pending != null"><template #label>{{ i18n.ts._wallet.reason }}</template></MkTextarea>
			<div class="_formActions _gaps_s">
				<div class="_buttons"><MkButton small primary :disabled="adjusting || selecting || storageError || (!user && !pending)" :wait="adjusting" @click="adjust">{{ pending ? i18n.ts.retry : adjustmentAction }}</MkButton></div>
				<p v-if="notice" role="status" :class="$style.success">{{ notice }}</p>
			</div>
		</section>
	</div>
</PageWithHeader>
</template>

<script lang="ts" setup>
import { computed, inject, onActivated, onBeforeUnmount, onDeactivated, ref, watch } from 'vue';
import type { entities } from 'misskey-js';
import MkButton from '@/components/MkButton.vue';
import MkInfo from '@/components/MkInfo.vue';
import MkInput from '@/components/MkInput.vue';
import MkTextarea from '@/components/MkTextarea.vue';
import MkUserCardMini from '@/components/MkUserCardMini.vue';
import { definePage } from '@/page.js';
import { i18n } from '@/i18n.js';
import { ensureSignin } from '@/i.js';
import { DI } from '@/di.js';
import { miLocalStorage } from '@/local-storage.js';
import { misskeyApi } from '@/utility/misskey-api.js';
import { createPendingRequestChannel, walletError, walletRequestRejected } from '@/utility/wallet.js';
import { isCoinAmount } from '@/utility/coins.js';
import * as os from '@/os.js';

const account = ensureSignin();
const user = ref<entities.UserLite | null>(null);
const selecting = ref(false);
const amount = ref(1);
const adjustmentAction = computed(() => amount.value < 0 ? i18n.ts._wallet.decrease : i18n.ts._wallet.increase);
const reason = ref('');
const adjusting = ref(false);
const notice = ref('');
type PendingAdjustment = { userId: string; username: string; amount: number; reason: string; requestId: string };
const pending = ref<PendingAdjustment | null>(null);
const storageError = ref(false);
const storageKey = `wallet-adjust:${account.id}` as const;
const pageActive = inject(DI.pageActive, ref(true));
const activated = ref(true);
const disposed = ref(false);
const active = computed(() => !disposed.value && activated.value && pageActive.value);
let lifecycleController = new AbortController();
let lifecycleVersion = 0;
const pendingChannel = createPendingRequestChannel(storageKey, () => {
	if (active.value && !adjusting.value) restorePending();
});

function readPending(): PendingAdjustment | null {
	const raw = miLocalStorage.getItem(storageKey);
	if (raw == null) return null;
	const saved = JSON.parse(raw) as PendingAdjustment | null;
	if (!saved || typeof saved.userId !== 'string' || !saved.userId || saved.userId.length > 32
		|| typeof saved.username !== 'string' || !saved.username
		|| typeof saved.requestId !== 'string' || !/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(saved.requestId)
		|| typeof saved.amount !== 'number' || !isCoinAmount(saved.amount) || saved.amount === 0 || Math.abs(saved.amount) > 2_000_000_000
		|| typeof saved.reason !== 'string' || Array.from(saved.reason).length > 500) throw new Error('Invalid pending adjustment');
	return { userId: saved.userId, username: saved.username, amount: saved.amount, reason: saved.reason, requestId: saved.requestId };
}

function restorePending(): boolean {
	try {
		const saved = readPending();
		// 别的标签页已确认时，旧表单不能变成一次新的调账。
		if (!saved && pending.value) { user.value = null; amount.value = 1; reason.value = ''; notice.value = ''; }
		if (saved && saved.requestId !== pending.value?.requestId) notice.value = '';
		pending.value = saved;
		if (saved) {
			if (user.value?.id !== saved.userId) user.value = null;
			amount.value = saved.amount;
			reason.value = saved.reason;
		}
		storageError.value = false;
		return true;
	} catch {
		// 损坏记录可能对应已执行的调账，保留原值并阻止覆盖。
		storageError.value = true;
		return false;
	}
}

function clearPending(requestId: string, updateLocal: boolean) {
	try {
		if (readPending()?.requestId !== requestId) return;
		miLocalStorage.removeItem(storageKey);
		if (updateLocal && pending.value?.requestId === requestId) pending.value = null;
		pendingChannel.notify();
	} catch { storageError.value = true; }
}

restorePending();
watch(active, value => {
	lifecycleVersion++;
	if (!value) lifecycleController.abort();
	else {
		lifecycleController = new AbortController();
		if (!adjusting.value) restorePending();
	}
}, { flush: 'sync' });

async function selectUser() {
	if (!active.value || selecting.value || adjusting.value || storageError.value || pending.value) return;
	const version = lifecycleVersion;
	selecting.value = true;
	try {
		const selected = await os.selectUser({ admin: true, localOnly: true, includeSelf: true, signal: lifecycleController.signal });
		if (!active.value || version !== lifecycleVersion || !selected || pending.value || storageError.value) return;
		if (selected.host) { os.toast(i18n.ts._wallet.localUserRequired, 'error'); return; }
		user.value = selected;
		notice.value = '';
	} catch { if (active.value && version === lifecycleVersion) os.toast(i18n.ts._wallet.operationFailed, 'error'); } finally { selecting.value = false; }
}

async function adjust() {
	if (!active.value || adjusting.value || selecting.value || storageError.value || (!user.value && !pending.value)) return;
	if (!pending.value && (!isCoinAmount(amount.value) || amount.value === 0 || Math.abs(amount.value) > 2000000000 || Array.from(reason.value.trim()).length > 500)) {
		os.toast(i18n.ts._wallet.invalidAdjustment, 'error');
		return;
	}
	if (!navigator.locks || (!pending.value && !crypto.randomUUID)) { os.toast(i18n.ts._marketplace.securePurchaseUnavailable, 'error'); return; }
	const expectedRequestId = pending.value?.requestId;
	const draft = user.value ? { userId: user.value.id, username: user.value.username, amount: amount.value, reason: reason.value.trim() } : null;
	const version = lifecycleVersion;
	const signal = lifecycleController.signal;
	const isCurrent = () => active.value && version === lifecycleVersion;
	adjusting.value = true;
	notice.value = '';
	try {
		if (expectedRequestId == null && draft) {
			const action = draft.amount < 0 ? i18n.ts._wallet.decrease : i18n.ts._wallet.increase;
			const { canceled } = await os.confirm({
				admin: true,
				type: 'warning',
				title: action,
				text: draft.amount < 0
					? i18n.tsx._wallet.decreaseConfirm({ amount: Math.abs(draft.amount).toLocaleString() })
					: i18n.tsx._wallet.increaseConfirm({ amount: draft.amount.toLocaleString() }),
				okText: action,
			});
			if (canceled || !isCurrent()) return;
		}
		// 锁覆盖重读、落盘、发送和按 ID 清理，等待期间不自动换用另一笔请求。
		await navigator.locks.request(storageKey, { signal }, async () => {
			if (!isCurrent() || !restorePending()) return;
			if (expectedRequestId != null ? pending.value?.requestId !== expectedRequestId : pending.value != null) return;
			const retrying = pending.value != null;
			const request = pending.value ?? { ...draft!, requestId: crypto.randomUUID() };
			if (!retrying) {
				try { miLocalStorage.setItem(storageKey, JSON.stringify(request)); } catch { storageError.value = true; return; }
				pending.value = request;
				pendingChannel.notify();
			}
			const { userId, amount: adjustment, reason: adjustmentReason, requestId } = request;
			let result: entities.AdminWalletAdjustResponse;
			try {
				// 离开只取消排队；已发出的调账仍需核账，未知结果保留原请求。
				result = await misskeyApi('admin/wallet/adjust', { userId, amount: adjustment, reason: adjustmentReason, requestId }, account.token);
			} catch (error) {
				if (!retrying && walletRequestRejected(error)) clearPending(requestId, isCurrent());
				if (isCurrent()) os.toast(walletError(error), 'error');
				return;
			}
			clearPending(requestId, isCurrent());
			if (isCurrent()) notice.value = i18n.tsx._wallet.adjusted({ balance: result.balance.toLocaleString() });
		});
	} catch (error) {
		if (isCurrent() && (error as DOMException | null)?.name !== 'AbortError') os.toast(walletError(error), 'error');
	} finally {
		adjusting.value = false;
		if (active.value && !storageError.value) restorePending();
		if (disposed.value) pendingChannel.close();
	}
}

onActivated(() => { activated.value = true; });
onDeactivated(() => { activated.value = false; });
onBeforeUnmount(() => {
	disposed.value = true;
	// 发送后的结果仍需通知其他标签页，等锁内任务结束再关闭频道。
	if (!adjusting.value) pendingChannel.close();
});
definePage(() => ({ title: i18n.ts._wallet.adminTitle, icon: 'ti ti-wallet' }));
</script>

<style lang="scss" module>
.section { min-width: 0; font-size: 1em; }
.section p { margin: 0; }
.caption { font-size: 1em; line-height: 1.7; color: var(--MI_THEME-fgTransparentWeak); }
.userSelection { display: flex; align-items: center; flex-wrap: wrap; gap: 12px; }
.selectedUser { flex: 1 1 220px; min-width: 0; padding: 0; background: transparent; border-radius: 0; }
.success { color: var(--MI_THEME-success); }
</style>

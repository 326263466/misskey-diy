<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<PageWithHeader contentCard>
	<template #header-actions>
		<MkSelect v-model="direction" small :class="$style.filter" :items="directions" :disabled="paginator.fetching.value || busy"><template #label>{{ i18n.ts._transfer.history }}</template></MkSelect>
		<MkButton small :disabled="paginator.fetching.value || busy" :wait="paginator.fetching.value" :minWait="400" @click="paginator.reload()"><i class="ti ti-refresh" aria-hidden="true"></i> {{ i18n.ts.reload }}</MkButton>
		<MkButton small :disabled="transferDialogOpen" aria-haspopup="dialog" @click="createTransfer"><i class="ti ti-arrows-exchange" aria-hidden="true"></i> {{ i18n.ts._transfer.title }}</MkButton>
	</template>
	<section class="_gaps" :class="$style.root">
		<p v-if="notice" role="status">{{ notice }}</p>
		<MkPagination :paginator="paginator" pageEmpty inPageFooter>
			<template #empty><MkResult type="empty" :text="i18n.ts._transfer.empty"/></template>
			<template #default="{ items }">
				<ul :class="$style.list">
					<li v-for="transfer in items" :key="transfer.id" class="_gaps_s" :class="$style.entry">
						<div :class="$style.heading"><strong>{{ transfer.amount.toLocaleString() }} {{ i18n.ts._transfer.coinUnit }}</strong><span>{{ i18n.ts._transfer._status[transfer.status] }}</span></div>
						<MkA :to="`/users/${transfer.senderId === account.id ? transfer.recipientId : transfer.senderId}`">{{ transfer.senderId === account.id ? i18n.ts._transfer.recipient : i18n.ts._transfer.sender }}: {{ names[transfer.senderId === account.id ? transfer.recipientId : transfer.senderId] ?? (transfer.senderId === account.id ? transfer.recipientId : transfer.senderId) }}</MkA>
						<p v-if="transfer.message" :class="$style.message">{{ transfer.message }}</p>
						<div :class="$style.dates"><span>{{ i18n.ts._transfer.createdAt }}: <MkTime :time="transfer.createdAt" mode="detail"/></span><span>{{ i18n.ts._transfer.expiresAt }}: <MkTime :time="transfer.expiresAt" mode="detail"/></span></div>
						<div v-if="transfer.recipientId === account.id && transfer.status === 'pending'" :class="$style.actions">
							<MkButton small primary :disabled="busy" @click="settle(transfer, 'accept')">{{ i18n.ts._transfer.accept }}</MkButton>
							<MkButton small :disabled="busy" @click="settle(transfer, 'refund')">{{ i18n.ts._transfer.refund }}</MkButton>
						</div>
					</li>
				</ul>
			</template>
		</MkPagination>
	</section>
</PageWithHeader>
</template>

<script lang="ts" setup>
import { computed, inject, markRaw, onActivated, onBeforeUnmount, onDeactivated, ref, watch } from 'vue';
import type { entities } from 'misskey-js';
import MkButton from '@/components/MkButton.vue';
import MkSelect from '@/components/MkSelect.vue';
import MkPagination from '@/components/MkPagination.vue';
import { ensureSignin } from '@/i.js';
import { i18n } from '@/i18n.js';
import { definePage } from '@/page.js';
import { misskeyApi } from '@/utility/misskey-api.js';
import { transferError } from '@/utility/transfer.js';
import * as os from '@/os.js';
import { DI } from '@/di.js';
import { PagedPaginator } from '@/utility/paged-paginator.js';

const account = ensureSignin();
const busy = ref(false);
const notice = ref('');
const transferDialogOpen = ref(false);
let disposeTransferDialog: (() => void) | undefined;
let transferDialogController: AbortController | undefined;
let transferDialogGeneration = 0;
const names = ref<Record<string, string>>({});
const direction = ref<'sent' | 'received'>('received');
const directions = [{ value: 'received', label: i18n.ts._transfer.received }, { value: 'sent', label: i18n.ts._transfer.sent }];
const paginator = markRaw(new PagedPaginator('transfers/list', {
	computedParams: computed(() => ({ direction: direction.value })),
}));
const pageActive = inject(DI.pageActive, ref(true));
let active = true;
let namesRequest = 0;

async function settle(transfer: entities.TransfersShowResponse, action: 'accept' | 'refund') {
	if (!active || !pageActive.value || busy.value || transfer.recipientId !== account.id || transfer.status !== 'pending') return;
	busy.value = true;
	try {
		if (action === 'refund') {
			const { canceled } = await os.confirm({ type: 'question', text: i18n.ts._transfer.refundConfirm });
			if (canceled || !active || !pageActive.value) return;
		}
		const result = await misskeyApi(action === 'accept' ? 'transfers/accept' : 'transfers/refund', { transferId: transfer.id });
		if (active && pageActive.value) notice.value = i18n.ts._transfer._status[result.status];
	} catch (cause) { if (active && pageActive.value) os.toast(transferError(cause), 'error'); } finally {
		busy.value = false;
		if (active && pageActive.value) await paginator.reload();
	}
}

watch(paginator.items, async rows => {
	const request = ++namesRequest;
	const userIds = [...new Set(rows.flatMap(row => [row.senderId, row.recipientId]))].filter(id => !names.value[id]);
	if (!userIds.length || !active || !pageActive.value) return;
	try {
		const users = await misskeyApi('users/show', { userIds });
		if (active && pageActive.value && request === namesRequest) for (const user of users) names.value[user.id] = `@${user.username}`;
	} catch { /* 已删除用户保留账号 ID。 */ }
});

function invalidateTransferDialog() {
	transferDialogGeneration++;
	transferDialogController?.abort();
	transferDialogController = undefined;
	disposeTransferDialog?.();
	disposeTransferDialog = undefined;
	transferDialogOpen.value = false;
}

function invalidate() { namesRequest++; invalidateTransferDialog(); }

function deactivate() { active = false; invalidate(); }

async function createTransfer() {
	if (!active || !pageActive.value || transferDialogOpen.value) return;
	const request = ++transferDialogGeneration;
	const controller = new AbortController();
	transferDialogController = controller;
	transferDialogOpen.value = true;
	try {
		const { default: TransferDialog } = await import('./wallet.transfer-dialog.vue');
		if (!active || !pageActive.value || controller.signal.aborted || request !== transferDialogGeneration) return;
		const { dispose } = os.popup(TransferDialog, { signal: controller.signal }, {
			sent: () => {
				if (!active || !pageActive.value || request !== transferDialogGeneration) return;
				if (direction.value === 'sent') void paginator.reset();
				else direction.value = 'sent';
			},
			closed: () => {
				if (request === transferDialogGeneration) {
					transferDialogGeneration++;
					controller.abort();
					transferDialogController = undefined;
					disposeTransferDialog = undefined;
					transferDialogOpen.value = false;
				}
				dispose();
			},
		});
		disposeTransferDialog = dispose;
	} catch {
		if (request === transferDialogGeneration) {
			invalidateTransferDialog();
			if (active && pageActive.value) os.toast(i18n.ts.somethingHappened, 'error');
		}
	}
}

watch(pageActive, value => { if (!value) invalidate(); }, { flush: 'sync' });
onActivated(() => { active = true; });
onDeactivated(deactivate);
onBeforeUnmount(deactivate);
definePage(() => ({ title: i18n.ts._transfer.history, icon: 'ti ti-arrows-exchange' }));
</script>

<style lang="scss" module>
.root { min-width: 0; }
.root p { margin: 0; }
.heading, .actions, .dates { display: flex; flex-wrap: wrap; gap: var(--MI-marginHalf); align-items: center; justify-content: space-between; }
.filter { min-width: 120px; max-width: 100%; font-size: 1rem; }
.filter :global([id$="-label"]) { position: absolute; width: 1px; height: 1px; padding: 0; margin: -1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
.dates { font-size: .85em; color: var(--MI_THEME-fgTransparentWeak); }
.list { list-style: none; padding: 0; margin: 0; }
.entry { padding: var(--MI-margin) 0; border-top: var(--MI-divider); overflow-wrap: anywhere; }
.entry:first-child { padding-top: 0; border-top: 0; }
.entry:last-child { padding-bottom: 0; }
.message { white-space: pre-wrap; }
</style>

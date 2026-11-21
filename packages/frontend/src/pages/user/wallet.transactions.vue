<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<PageWithHeader contentCard>
	<template #header-actions><MkButton small :disabled="paginator.fetching.value" :wait="paginator.fetching.value" @click="paginator.reload()">{{ i18n.ts.reload }}</MkButton></template>
	<template #header-after>
		<div :class="$style.headerFilters">
			<div class="_tabList" :class="$style.tabs" role="group" :aria-label="i18n.ts._wallet.transactions">
				<button v-for="item in categories" :key="item.value" type="button" class="_button _tabUnderline" :class="[$style.tab, { [$style.selected]: category === item.value, _tabUnderlineAnimated: prefer.s.animation }]" :aria-pressed="category === item.value" @click="category = item.value">{{ item.label }}</button>
			</div>
		</div>
	</template>
	<section class="_gaps" :class="$style.root">
		<MkPagination :paginator="paginator" pageEmpty inPageFooter>
			<template #empty>
				<div :class="$style.empty">
					<i class="ti ti-receipt" :class="$style.emptyIcon" aria-hidden="true"></i>
					<p>{{ i18n.ts._wallet.empty }}</p>
				</div>
			</template>
			<template #default="{ items }">
				<div :class="$style.tableScroller" tabindex="0" role="region" :aria-label="i18n.ts._wallet.history">
					<table :class="$style.table">
						<thead>
							<tr>
								<th scope="col" :class="$style.nameColumn">{{ i18n.ts._wallet.columnName }}</th>
								<th scope="col" :class="$style.pointsColumn">{{ i18n.ts._wallet.columnPoints }}</th>
								<th scope="col" :class="$style.flowColumn">{{ i18n.ts._wallet.columnFlow }}</th>
								<th scope="col">{{ i18n.ts._wallet.columnApp }}</th>
								<th scope="col" :class="$style.pointsColumn">{{ i18n.ts._wallet.columnBalance }}</th>
								<th scope="col" :class="$style.numberColumn">{{ i18n.ts._wallet.columnNumber }}</th>
								<th scope="col" :class="$style.numberColumn">{{ i18n.ts._marketplace.orderNumber }}</th>
								<th scope="col" :class="$style.dateColumn">{{ i18n.ts._wallet.columnTransactedAt }}</th>
								<th scope="col">{{ i18n.ts._wallet._receipt.remark }}</th>
								<th scope="col" :class="$style.operationColumn">{{ i18n.ts._wallet.columnOperation }}</th>
							</tr>
						</thead>
						<tbody>
							<tr v-for="entry in items" :key="entry.id">
								<td :class="$style.nameColumn">{{ transactionName(entry.type) }}</td>
								<td :class="$style.pointsColumn"><strong :class="{ [$style.income]: entry.amount > 0 }">{{ signedAmount(entry.amount) }}</strong></td>
								<td :class="$style.flowColumn">
									<span v-if="entry.flow" v-tooltip.top.mfm.noDelay="walletFlowDescription(entry.flow)" :class="$style.flow" tabindex="0" role="img" :aria-label="walletFlowDescription(entry.flow)">
										<span :class="$style.flowNode">
											<MkAvatar v-if="entry.flow.fromUser" :user="entry.flow.fromUser" :link="false" :preview="false" imageOnly :class="$style.flowAvatar" title=""/>
											<span v-else :class="[$style.flowBadge, $style[`flow_${entry.flow.from}`]]"><i :class="flowIcon(entry.flow.from)" aria-hidden="true"></i></span>
										</span>
										<i class="ti ti-arrow-narrow-right" :class="$style.flowArrow" aria-hidden="true"></i>
										<span :class="$style.flowNode">
											<MkAvatar v-if="entry.flow.toUser" :user="entry.flow.toUser" :link="false" :preview="false" imageOnly :class="$style.flowAvatar" title=""/>
											<span v-else :class="[$style.flowBadge, $style[`flow_${entry.flow.to}`]]"><i :class="flowIcon(entry.flow.to)" aria-hidden="true"></i></span>
										</span>
									</span>
									<span v-else :class="$style.unavailable">—</span>
								</td>
								<td :class="{ [$style.unavailable]: !entry.businessName }"><span :class="$style.businessName" :title="entry.businessName || undefined">{{ entry.businessName || '—' }}</span></td>
								<td :class="$style.pointsColumn">{{ formatAmount(entry.balance) }}</td>
								<td class="_selectable" :class="$style.numberColumn">{{ entry.number }}</td>
								<td class="_selectable" :class="[$style.numberColumn, { [$style.unavailable]: !entry.businessNumber }]">{{ entry.businessNumber || '—' }}</td>
								<td :class="$style.dateColumn"><MkTime :time="entry.createdAt" mode="absolute"/></td>
								<td><span :class="[$style.remark, { [$style.unavailable]: !entry.description }]" :title="entry.description || undefined">{{ entry.description || '—' }}</span></td>
								<td :class="$style.operationColumn"><button v-tooltip.top="i18n.ts._wallet.viewDetail" type="button" class="_button" :class="$style.detail" :disabled="receiptOpen" :aria-label="`${i18n.ts._wallet.viewDetail} · ${transactionName(entry.type)} · ${signedAmount(entry.amount)}`" aria-haspopup="dialog" @click="showReceipt(entry, $event)"><i class="ti ti-ticket" aria-hidden="true"></i></button></td>
							</tr>
						</tbody>
					</table>
				</div>
				</template>
		</MkPagination>
	</section>
</PageWithHeader>
</template>

<script lang="ts" setup>
import { computed, inject, markRaw, nextTick, onActivated, onBeforeUnmount, onDeactivated, ref, watch } from 'vue';
import type { entities } from 'misskey-js';
import MkPagination from '@/components/MkPagination.vue';
import MkButton from '@/components/MkButton.vue';
import MkAvatar from '@/components/global/MkAvatar.vue';
import { DI } from '@/di.js';
import { ensureSignin } from '@/i.js';
import { i18n } from '@/i18n.js';
import { navigationIcons } from '@/navigation-icons.js';
import { prefer } from '@/preferences.js';
import * as os from '@/os.js';
import { definePage } from '@/page.js';
import { PagedPaginator } from '@/utility/paged-paginator.js';
import { walletFlowDescription } from '@/utility/wallet.js';
import type { WalletTransaction, WalletFlow } from '@/utility/wallet.js';

ensureSignin();
type Category = NonNullable<entities.IWalletTransactionsRequest['category']>;

const category = ref<Category>('all');
const categories = (['income', 'expense', 'transfer', 'online', 'all'] as const).map(value => ({ value, label: i18n.ts._wallet._filters[value] }));
const paginator = markRaw(new PagedPaginator('i/wallet/transactions', {
	computedParams: computed(() => ({ category: category.value })),
}));
const pageActive = inject(DI.pageActive, ref(true));
const receiptOpen = ref(false);
let disposeReceipt: (() => void) | undefined;
let receiptGeneration = 0;
const active = ref(true);

function signedAmount(amount: number): string {
	const sign = amount > 0 ? '+' : amount < 0 ? '-' : '';
	return `${sign}${Math.abs(amount).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function formatAmount(amount: number): string {
	return amount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function transactionName(type: WalletTransaction['type']): string {
	const shortNames: Partial<Record<WalletTransaction['type'], string>> = i18n.ts._wallet._listTypes;
	return Object.hasOwn(shortNames, type) ? shortNames[type]! : i18n.ts._wallet._types[type];
}

function flowIcon(kind: WalletFlow['from']): string {
	if (kind === 'system') return 'ti ti-building-bank';
	if (kind === 'redPacket') return navigationIcons.redPacket;
	if (kind === 'reserved') return 'ti ti-hourglass';
	if (kind === 'user') return 'ti ti-coins';
	return 'ti ti-help-circle';
}

async function showReceipt(entry: WalletTransaction, event: MouseEvent) {
	if (!active.value || !pageActive.value || receiptOpen.value) return;
	const trigger = event.currentTarget;
	receiptOpen.value = true;
	const request = ++receiptGeneration;
	try {
		const { default: ReceiptDialog } = await import('./wallet.transaction-receipt.vue');
		if (!active.value || !pageActive.value || request !== receiptGeneration) return;
		const { dispose } = os.popup(ReceiptDialog, { entry }, {
			closed: () => {
				if (request === receiptGeneration) {
					receiptOpen.value = false;
					disposeReceipt = undefined;
					void nextTick(() => {
						if (active.value && pageActive.value && request === receiptGeneration && trigger instanceof HTMLElement && trigger.isConnected) trigger.focus({ preventScroll: true });
					});
				}
				dispose();
			},
		});
		disposeReceipt = dispose;
	} catch {
		if (request === receiptGeneration) {
			receiptOpen.value = false;
			if (active.value && pageActive.value) os.toast(i18n.ts.somethingHappened, 'error');
		}
	}
}

function dismissReceipt() {
	receiptGeneration++;
	disposeReceipt?.();
	disposeReceipt = undefined;
	receiptOpen.value = false;
}

function deactivate() { active.value = false; dismissReceipt(); }

watch(category, dismissReceipt);
watch(pageActive, value => { if (!value) dismissReceipt(); }, { flush: 'sync' });
onActivated(() => { active.value = true; });
onDeactivated(deactivate);
onBeforeUnmount(deactivate);
definePage(() => ({ title: i18n.ts._wallet.transactions, icon: 'ti ti-list-details' }));
</script>

<style lang="scss" module>
.headerFilters { padding: var(--MI-pageContentPadding, var(--MI-cardPadding)) var(--MI-pageContentPadding, var(--MI-cardPadding)) 0; background: var(--MI_THEME-panel); }
.tab { padding: 10px 0; font-size: .85em; color: var(--MI_THEME-fgTransparentWeak); }
.selected { --MI-tabUnderlineOpacity: 1; color: var(--MI_THEME-accent); }
.tabs { display: flex; flex-wrap: wrap; border-bottom: var(--MI-divider); }
.root { min-width: 0; container-type: inline-size; }
.root p { margin: 0; }
// 外层页面提供卡片和留白，表格只在窄屏横向滚动。
.tableScroller { max-width: 100%; overflow-x: auto; }
.table { width: 100%; border-collapse: separate; border-spacing: 0; text-align: left; font-size: 1rem; line-height: 1.6; white-space: nowrap; font-variant-numeric: tabular-nums; }
.table th, .table td { padding: 1rem; border-bottom: var(--MI-divider); vertical-align: middle; text-align: left; }
.table th:first-child, .table td:first-child { padding-inline-start: 0; }
.table th { padding-block: .85rem; background: var(--MI_THEME-panel); color: var(--MI_THEME-fgTransparent); font-weight: 400; }
.table .pointsColumn { text-align: right; }
.table .flowColumn { text-align: center; }
.table .dateColumn { text-align: center; }
.table tbody tr { --rowBackground: var(--MI_THEME-panel); }
.table tbody tr:hover { --rowBackground: color-mix(in srgb, var(--MI_THEME-panel) 98%, var(--MI_THEME-fg)); }
.table td { background: var(--rowBackground); }
.table tbody tr:last-child td { border-bottom: 0; }
.nameColumn, .pointsColumn, .flowColumn, .numberColumn, .dateColumn { width: 1%; }
.pointsColumn strong { font-weight: 500; }
.businessName { display: block; max-width: 18rem; overflow: hidden; text-overflow: ellipsis; }
.remark { display: block; max-width: 22rem; overflow: hidden; text-overflow: ellipsis; }
.unavailable { color: var(--MI_THEME-fgTransparentWeak); }
.dateColumn { color: var(--MI_THEME-fgTransparent); }
.flow { display: inline-flex; align-items: center; gap: .429rem; border-radius: var(--MI-radius); vertical-align: middle; cursor: help; }
.flowArrow { flex: 0 0 auto; font-size: 1rem; color: var(--MI_THEME-fgTransparentWeak); }
.flowAvatar { width: 1.429rem; height: 1.429rem; }
.flowNode { display: inline-flex; width: 1.429rem; height: 1.429rem; align-items: center; justify-content: center; pointer-events: none; }
.flowBadge { display: grid; width: 100%; height: 100%; place-items: center; border-radius: 50%; color: var(--MI_THEME-fgOnAccent); font-size: .85rem; background-image: linear-gradient(140deg, color-mix(in srgb, var(--flowColor) 70%, var(--MI_THEME-panel)), var(--flowColor)); }
.flow_system { --flowColor: var(--MI_THEME-link); }
.flow_redPacket { --flowColor: var(--MI_THEME-error); }
.flow_reserved { --flowColor: var(--MI_THEME-warn); }
.flow_user { --flowColor: var(--MI_THEME-success); }
.flow_unknown { --flowColor: var(--MI_THEME-fgTransparentWeak); }
.income { color: var(--MI_THEME-success); }
// 右侧操作列有独立边界，滚动时与当前行保持同一底色。
.table .operationColumn { position: sticky; right: 0; z-index: 1; box-sizing: border-box; width: 3.714rem; padding-inline: .85rem; border-left: var(--MI-divider); text-align: center; }
.detail { display: grid; width: 2rem; height: 1.6rem; margin-inline: auto; place-items: center; border-radius: var(--MI-radius); color: var(--MI_THEME-fgTransparentWeak); font-size: 1.143rem; }
.detail:not(:disabled):is(:hover, :focus-visible) { color: var(--MI_THEME-accent); }
.flow:focus-visible, .detail:focus-visible { outline: 2px solid var(--MI_THEME-accent); outline-offset: 2px; }
.tableScroller:focus-visible { outline: 2px solid var(--MI_THEME-accent); outline-offset: 2px; }
.empty { display: flex; min-height: 11.429rem; flex-direction: column; align-items: center; justify-content: center; gap: .85rem; color: var(--MI_THEME-fgTransparentWeak); font-size: 1rem; text-align: center; }
.emptyIcon { font-size: 2.286rem; }
.root :global(._pagination) { font-size: 1rem; }
</style>

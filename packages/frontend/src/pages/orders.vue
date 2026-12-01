<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<PageWithHeader contentCard>
	<div class="_pageBody" :class="$style.section">
		<MkPagination :paginator="paginator" pageEmpty inPageFooter>
			<template #empty><MkResult type="empty" :text="props.mode === 'sales' ? i18n.ts._marketplace.noSales : i18n.ts._marketplace.noOrders"/></template>
			<template #default="{ items }">
				<div :class="$style.records">
					<div class="_adminTableContainer" role="region" :aria-label="title" tabindex="0">
						<table class="_adminTable">
							<thead>
								<tr>
									<th scope="col">{{ i18n.ts._marketplace.productName }}</th>
									<th scope="col" class="_adminTableNumber">{{ i18n.ts._marketplace.quantity }}</th>
									<th scope="col" class="_adminTableNumber">{{ props.mode === 'sales' ? i18n.ts._payments.orderTotal : i18n.ts._marketplace.pointsRedemption }}</th>
									<th scope="col">{{ i18n.ts.dateAndTime }}</th>
									<th scope="col" class="_adminTableActions">{{ i18n.ts.operations }}</th>
								</tr>
							</thead>
							<tbody>
								<tr v-for="order in items" :key="order.id">
									<td class="_adminTableMain">
										<strong :class="$style.name">{{ order.name }}</strong>
										<div class="_adminTableSecondary _selectable">{{ i18n.ts._marketplace.orderNumber }} <span class="_monospace">{{ order.orderNumber }}</span></div>
									</td>
									<td class="_adminTableNumber">{{ order.quantity.toLocaleString() }}</td>
									<td class="_adminTableNumber" :class="$style.amount">{{ order.total.toLocaleString() }} <small>{{ i18n.ts._marketplace.pointUnit }}</small></td>
									<td :class="$style.date"><time :datetime="order.createdAt">{{ dateOnlyFormat.format(new Date(order.createdAt)) }}<span class="_adminTableSecondary">{{ timeOnlyFormat.format(new Date(order.createdAt)) }}</span></time></td>
									<td class="_adminTableActions"><button type="button" class="_button _textButton" :aria-label="`${i18n.ts.details}: ${order.name}`" aria-haspopup="dialog" @click="showOrder(order, $event)">{{ i18n.ts.details }}</button></td>
								</tr>
							</tbody>
						</table>
					</div>
				</div>
			</template>
		</MkPagination>
	</div>
</PageWithHeader>
</template>

<script lang="ts" setup>
import { computed, inject, markRaw, nextTick, onActivated, onBeforeUnmount, onDeactivated, onMounted, ref, watch } from 'vue';
import type { entities } from 'misskey-js';
import { dateOnlyFormat, timeOnlyFormat } from '@@/js/intl-const.js';
import XOrderDialog from './orders.detail-dialog.vue';
import MkPagination from '@/components/MkPagination.vue';
import * as os from '@/os.js';
import { ensureSignin } from '@/i.js';
import { i18n } from '@/i18n.js';
import { definePage } from '@/page.js';
import { DI } from '@/di.js';
import { PagedPaginator } from '@/utility/paged-paginator.js';
import '@/styles/table.scss';
ensureSignin();
const props = withDefaults(defineProps<{ mode?: 'purchases' | 'sales' }>(), { mode: 'purchases' });
const title = computed(() => props.mode === 'sales' ? i18n.ts._marketplace.sales : i18n.ts._myCenter.purchases);
const pageActive = inject(DI.pageActive, ref(true));
const paginator = markRaw(new PagedPaginator('orders/list', {
	computedParams: computed(() => ({ mode: props.mode })),
}));
let active = true;
let closeOrderDialog: (() => void) | undefined;

function showOrder(order: entities.OrdersListResponse['items'][number], event: MouseEvent) {
	if (!active || !pageActive.value || closeOrderDialog) return;
	const trigger = event.currentTarget;
	const closeRequested = ref(false);
	const close = () => { closeRequested.value = true; };
	const { dispose } = os.popup(XOrderDialog, { order, sales: props.mode === 'sales', closeRequested }, {
		closed: () => {
			if (closeOrderDialog === close) closeOrderDialog = undefined;
			dispose();
			void nextTick(() => {
				if (active && pageActive.value && trigger instanceof HTMLElement && trigger.isConnected) trigger.focus({ preventScroll: true });
			});
		},
	});
	closeOrderDialog = close;
}

function deactivate() { active = false; closeOrderDialog?.(); }

const refresh = () => { if (active && pageActive.value && !paginator.fetching.value) void paginator.reload(); };

onMounted(() => {
	window.addEventListener('focus', refresh);
	window.addEventListener('online', refresh);
});
onActivated(() => { active = true; });
onDeactivated(deactivate);
watch(pageActive, value => {
	if (!value) closeOrderDialog?.();
});
watch(() => props.mode, () => { closeOrderDialog?.(); });
onBeforeUnmount(() => {
	deactivate();
	window.removeEventListener('focus', refresh);
	window.removeEventListener('online', refresh);
});
definePage(() => ({ title: title.value, icon: 'ti ti-receipt' }));
</script>

<style lang="scss" module>
.section { min-width: 0; }
.section p { margin: 0; }

.records {
	min-width: 0;

	:global(._adminTableContainer):focus-visible { outline: 2px solid var(--MI_THEME-focus); outline-offset: -2px; }
	:global(._adminTable) { min-width: 600px; }
	:global(._adminTable) > tbody > tr:hover > td,
	:global(._adminTable) > tbody > tr:hover > :global(._adminTableActions) { background: var(--MI_THEME-panel); }
}

.name { font-weight: 600; }
.amount { color: var(--MI_THEME-accent); font-weight: 600; }
.amount small { font-size: .85em; font-weight: 400; }
.date { width: 120px; white-space: nowrap; font-variant-numeric: tabular-nums; }
.date time > span { display: block; }
</style>

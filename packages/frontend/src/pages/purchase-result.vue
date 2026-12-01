<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<PageWithHeader contentCard hideHeader>
	<div class="_pageBody _gaps_m" :class="$style.body" :aria-busy="loading">
		<MkLoading v-if="loading"/>
		<div v-else-if="loadError" role="alert" class="_gaps_s"><p>{{ i18n.ts._marketplace.orderLoadFailed }}</p><MkButton small @click="load">{{ i18n.ts.retry }}</MkButton></div>
		<template v-else-if="order">
			<header :class="$style.heading" role="status">
				<span :class="$style.successIcon" aria-hidden="true"><i class="ti ti-check"></i></span>
				<div>
					<h1>{{ i18n.ts._marketplace.redeemSuccess }}</h1>
					<p>{{ i18n.ts._marketplace.purchaseResultHint }}</p>
				</div>
			</header>
			<XOrder :order="order" receipt embedded :class="$style.details"/>
		</template>
		<nav :class="$style.actions" :aria-label="i18n.ts.navbar">
			<MkButton type="routerLink" to="/shop" primary small>{{ i18n.ts._marketplace.continueShopping }}</MkButton>
			<MkButton type="routerLink" to="/my/orders" small>{{ i18n.ts._myCenter.purchases }}</MkButton>
		</nav>
	</div>
</PageWithHeader>
</template>

<script lang="ts" setup>
import { onBeforeUnmount, ref } from 'vue';
import type { entities } from 'misskey-js';
import XOrder from './order.vue';
import MkButton from '@/components/MkButton.vue';
import { ensureSignin } from '@/i.js';
import { i18n } from '@/i18n.js';
import { definePage, usePageResourceError } from '@/page.js';
import { misskeyApi } from '@/utility/misskey-api.js';

const props = defineProps<{ orderId: string }>();
const account = ensureSignin();
const order = ref<entities.OrdersShowResponse | null>(null);
const loading = ref(false);
const loadError = ref<unknown>(null);
usePageResourceError(loadError, 'NO_SUCH_MARKETPLACE_ORDER');
let disposed = false;

async function load() {
	if (loading.value) return;
	loading.value = true;
	loadError.value = null;
	try {
		const result = await misskeyApi('orders/show', { orderId: props.orderId });
		if (disposed) return;
		if (result.buyerId === account.id) order.value = result;
		else loadError.value = true;
	} catch (error) {
		if (!disposed) loadError.value = error;
	} finally { loading.value = false; }
}

void load();
onBeforeUnmount(() => { disposed = true; });
definePage(() => ({ title: i18n.ts._marketplace.purchaseResult, icon: 'ti ti-circle-check' }));
</script>

<style lang="scss" module>
.body > .details { padding: 0; }

.heading {
	display: flex;
	align-items: center;
	gap: 12px;
	padding: var(--MI-cardPadding);
	border-radius: var(--MI-radius);
	background: color-mix(in srgb, var(--MI_THEME-success) 8%, transparent);

	> div { min-width: 0; }
	h1 { margin: 0; font-size: 1.2em; font-weight: 600; line-height: 1.4; }
	p { margin: 4px 0 0; color: var(--MI_THEME-fgTransparent); font-size: .9em; line-height: 1.6; }
}

.successIcon {
	display: grid;
	flex-shrink: 0;
	place-items: center;
	width: 44px;
	height: 44px;
	border-radius: 50%;
	color: var(--MI_THEME-success);
	background: color-mix(in srgb, var(--MI_THEME-success) 14%, transparent);
	font-size: 22px;
}

.actions {
	display: flex;
	justify-content: center;
	flex-wrap: wrap;
	gap: 10px;
	padding-top: 4px;
}
</style>

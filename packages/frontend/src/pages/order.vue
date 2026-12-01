<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<article :class="[$style.order, { [$style.embedded]: embedded, [$style.receipt]: receipt }]" :aria-labelledby="headingId">
	<header :class="$style.heading">
		<h2 :id="headingId">{{ order.name }}</h2>
		<MkTime v-if="order.createdAt" :time="order.createdAt" mode="absolute" :datetime="order.createdAt"/>
	</header>
	<dl :class="$style.facts">
		<div><dt>{{ i18n.ts._marketplace.quantity }}</dt><dd>{{ order.quantity.toLocaleString() }}</dd></div>
		<div :class="$style.total"><dt>{{ sales ? i18n.ts._payments.orderTotal : i18n.ts._marketplace.pointsRedemption }}</dt><dd>{{ order.total.toLocaleString() }} {{ i18n.ts._marketplace.pointUnit }}</dd></div>
		<div v-if="sales && order.platformFee != null"><dt>{{ i18n.ts._payments.platformFee }}<template v-if="order.feeRateBps != null"> ({{ (order.feeRateBps / 100).toLocaleString() }}%)</template></dt><dd>{{ order.platformFee.toLocaleString() }} {{ i18n.ts._marketplace.pointUnit }}</dd></div>
		<div v-if="sales && order.sellerAmount != null"><dt>{{ i18n.ts._payments.sellerAmount }}</dt><dd :class="$style.income">{{ order.sellerAmount.toLocaleString() }} {{ i18n.ts._marketplace.pointUnit }}</dd></div>
		<div><dt>{{ i18n.ts._marketplace.orderNumber }}</dt><dd class="_selectable" :class="$style.identifierRow"><MkCodeInline :class="$style.identifier" :code="order.orderNumber"/><MkCopyButton :text="order.orderNumber" :label="`${i18n.ts.copy} ${i18n.ts._marketplace.orderNumber}`" small iconOnly transparent/></dd></div>
		<div v-if="counterparty"><dt>{{ sales ? i18n.ts._marketplace.buyer : i18n.ts._marketplace.seller }}</dt><dd><MkA :to="userPage(counterparty)"><MkUserName :user="counterparty"/><span :class="$style.account">@{{ acct(counterparty) }}</span></MkA></dd></div>
	</dl>
	<section v-if="order.redemptionCode" :class="$style.codes">
		<h3>{{ i18n.ts._marketplace.redemptionCode }}</h3>
		<div :class="$style.code"><MkCodeInline class="_selectable" :class="$style.identifier" :code="order.redemptionCode"/><MkCopyButton :text="order.redemptionCode" :label="i18n.ts._marketplace.copyCode" small iconOnly transparent/></div>
		<p>{{ i18n.ts._marketplace.redemptionCodeHint }}</p>
	</section>
	<div :class="$style.delivery">
		<div :class="$style.heading">
			<h3>{{ order.type === 'virtual' ? i18n.ts._marketplace.deliveredContent : i18n.ts._marketplace.physicalDelivery }}</h3>
			<MkCopyButton v-if="order.deliveryText" :text="order.deliveryText" :label="i18n.ts.copyContent" small iconOnly transparent/>
		</div>
		<p v-if="order.deliveryText" class="_selectable" :class="$style.content">{{ order.deliveryText }}</p>
		<p v-else>{{ i18n.ts._marketplace.deliveryUnavailable }}</p>
	</div>
</article>
</template>

<script lang="ts" setup>
import { computed, useId } from 'vue';
import type { entities } from 'misskey-js';
import MkA from '@/components/global/MkA.vue';
import MkTime from '@/components/global/MkTime.vue';
import MkCopyButton from '@/components/MkCopyButton.vue';
import MkCodeInline from '@/components/MkCodeInline.vue';
import { i18n } from '@/i18n.js';
import { acct, userPage } from '@@/js/user.js';

type Order = entities.OrdersListResponse['items'][number];
const props = defineProps<{
	order: Pick<Order, 'id' | 'orderNumber' | 'name' | 'type' | 'quantity' | 'total' | 'deliveryText' | 'redemptionCode'> & Partial<Pick<Order, 'createdAt' | 'seller' | 'buyer' | 'feeRateBps' | 'platformFee' | 'sellerAmount'>>;
	embedded?: boolean;
	receipt?: boolean;
	sales?: boolean;
}>();
const headingId = useId();
const counterparty = computed(() => props.sales ? props.order.buyer : props.order.seller);
</script>

<style lang="scss" module>
.order {
	min-width: 0;
	padding: var(--MI-cardPadding);
	border: var(--MI-divider);
	border-radius: var(--MI-cardRadius);
	background: var(--MI_THEME-panel);
	line-height: 1.6;
	overflow-wrap: anywhere;
}

.embedded {
	padding: var(--MI-margin) 0;
	border: 0;
	border-top: var(--MI-divider);
	border-radius: 0;
	background: none;

	.content { padding: 0; border-radius: 0; background: none; }
}

.heading {
	display: flex;
	align-items: center;
	justify-content: space-between;
	flex-wrap: wrap;
	gap: 12px;

	h2, h3 { margin: 0; font-weight: 600; }
	h2 { font-size: 1.15em; }
	h3 { font-size: 1em; }
	time { color: var(--MI_THEME-fgTransparent); }
}

.facts {
	display: flex;
	flex-wrap: wrap;
	gap: 12px 24px;
	margin: 16px 0;

	dt { color: var(--MI_THEME-fgTransparent); }
	dd { margin: 2px 0 0; font-variant-numeric: tabular-nums; }
	dd > a { display: inline-flex; align-items: center; flex-wrap: wrap; gap: 6px; }
}

.account { color: var(--MI_THEME-fgTransparent); font-size: .85em; }
.income { color: var(--MI_THEME-success); font-weight: 600; }
.identifierRow { display: grid; grid-template-columns: minmax(0, 1fr) auto; align-items: center; gap: 8px; }
.codes { display: flex; flex-direction: column; gap: 12px; margin-bottom: 16px; padding-top: 16px; border-top: var(--MI-divider); }
.codes h3, .codes p { margin: 0; }
.codes h3 { font-size: 1em; }
.codes p { color: var(--MI_THEME-fgTransparent); font-size: .85em; }
.code { display: grid; grid-template-columns: minmax(0, max-content) auto; align-items: center; justify-content: start; gap: 8px; }
.code > code { font-size: 1.05em; letter-spacing: .05em; overflow-wrap: anywhere; }
.order .identifier { max-width: 100%; box-sizing: border-box; padding: .15em .45em; }

.delivery {
	display: flex;
	flex-direction: column;
	gap: 12px;
	padding-top: 16px;
	border-top: var(--MI-divider);

	p { margin: 0; }
}

.content {
	padding: 12px 16px;
	border-radius: var(--MI-radius);
	background: var(--MI_THEME-panelHighlight);
	white-space: pre-wrap;
}

.receipt {
	padding: var(--MI-cardPadding);
	border-top: 0;

	.heading time { font-size: .85em; }

	.facts {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: 10px;

		> div { padding: 10px 14px; border-radius: var(--MI-radius); background: var(--MI_THEME-panelHighlight); }
		dt { font-size: .85em; }
		dd { margin-top: 4px; }
		.total { background: var(--MI_THEME-accentedBg); }
		.total dd { color: var(--MI_THEME-accent); font-size: 1.2em; font-weight: 600; }
	}

	.codes, .delivery { padding: var(--MI-cardPadding); border-top: 0; border-radius: var(--MI-radius); }
	.codes { background: color-mix(in srgb, var(--MI_THEME-success) 8%, var(--MI_THEME-panel)); }
	.codes h3 { color: var(--MI_THEME-success); }
	.code > code { color: var(--MI_THEME-success); font-weight: 600; }
	.delivery { background: color-mix(in srgb, var(--MI_THEME-accent) 6%, var(--MI_THEME-panel)); }
	.delivery h3 { color: var(--MI_THEME-accent); }

	@container (max-width: 420px) {
		.facts > :nth-child(n + 3) { grid-column: 1 / -1; }
	}
}
</style>

<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<MkModal preferType="dialog" @opened="receiptEl?.focus({ preventScroll: true })" @closed="emit('closed')">
	<div ref="receiptEl" class="_panel _selectable _dialogSurface" :class="$style.receipt" role="dialog" aria-modal="true" :aria-label="i18n.ts._wallet._receipt.title" tabindex="-1">
		<div :class="$style.top">
			<strong :class="$style.bigName">{{ entry.businessName || i18n.ts._wallet._receipt.title }}</strong>
			<MkTime :time="entry.createdAt" mode="absolute" :class="$style.topDate"/>
		</div>
		<div :class="$style.divider"></div>
		<div :class="$style.total">
			<span :class="$style.totalLabel">{{ i18n.ts._wallet._receipt.totalCredits }}</span>
			<span :class="[$style.totalValue, { [$style.income]: entry.amount > 0, [$style.expense]: entry.amount < 0 }]">{{ amountDisplay }}</span>
		</div>
		<div :class="$style.divider"></div>
		<dl :class="$style.rows">
			<div><dt>{{ i18n.ts._wallet.columnNumber }}</dt><dd :class="$style.number">{{ entry.number }}</dd></div>
			<div v-if="entry.businessNumber && (entry.type === 'orderPayment' || entry.type === 'orderIncome')"><dt>{{ i18n.ts._marketplace.orderNumber }}</dt><dd :class="$style.number">{{ entry.businessNumber }}</dd></div>
			<div><dt>{{ i18n.ts._wallet._receipt.type }}</dt><dd>{{ i18n.ts._wallet._types[entry.type] }}</dd></div>
			<div v-if="walletFlowName(entry.flow?.from, entry.flow?.fromUser)"><dt>{{ i18n.ts._wallet._receipt.consumer }}</dt><dd>{{ walletFlowName(entry.flow?.from, entry.flow?.fromUser) }}</dd></div>
			<div v-if="walletFlowName(entry.flow?.to, entry.flow?.toUser)"><dt>{{ i18n.ts._wallet._receipt.provider }}</dt><dd>{{ walletFlowName(entry.flow?.to, entry.flow?.toUser) }}</dd></div>
			<div v-if="entry.description"><dt>{{ i18n.ts._wallet._receipt.remark }}</dt><dd>{{ entry.description }}</dd></div>
		</dl>
		<div :class="$style.divider"></div>
		<div :class="[$style.barcode, { [$style.animated]: prefer.s.animation }]" aria-hidden="true">
			<span v-for="(bar, index) in bars" :key="index" :style="{ height: `${bar.height}%`, '--low': bar.low, animationDuration: `${bar.duration}ms`, animationDelay: `-${bar.delay}ms` }"></span>
		</div>
		<div :class="$style.brand">{{ i18n.tsx._wallet._receipt.brand({ name: brandName }) }}</div>
	</div>
</MkModal>
</template>
<script lang="ts" setup>
import { computed, useTemplateRef } from 'vue';
import MkModal from '@/components/MkModal.vue';
import { i18n } from '@/i18n.js';
import { instance } from '@/instance.js';
import { host } from '@@/js/config.js';
import { prefer } from '@/preferences.js';
import { walletFlowName } from '@/utility/wallet.js';
import type { WalletTransaction } from '@/utility/wallet.js';

const props = defineProps<{ entry: WalletTransaction }>();
const emit = defineEmits<{ (event: 'closed'): void }>();
const receiptEl = useTemplateRef('receiptEl');

const amountDisplay = computed(() => `${props.entry.amount > 0 ? '+' : ''}${props.entry.amount.toFixed(2)}`);
const brandName = instance.name || host;
const bars = computed(() => {
	// 前19根逐位对应完整流水号，避免哈希碰撞；重复打开保持相同律动。
	const number = props.entry.number;
	return Array.from({ length: 30 }, (_, index) => {
		const digit = Number(number[index % number.length]);
		return {
			height: 25 + (digit * 7 + index * 11) % 76,
			low: (50 + (digit * 2 + index * 3) % 21) / 100,
			duration: 1000 + (digit * 97 + index * 137) % 1000,
			delay: (digit * 173 + index * 223) % 2000,
		};
	});
});
</script>

<style lang="scss" module>
@use '@/styles/dialog.scss' as dialog;

.receipt { @include dialog.surface; box-sizing: border-box; margin: auto; flex: 0 0 auto; width: min(27.857rem, calc(100vw - 2rem)); max-height: calc(100dvh - 4rem); overflow-y: auto; padding: 1.857rem 2rem 1.571rem; display: flex; flex-direction: column; gap: .85rem; font-size: 1rem; }
.top { text-align: center; display: flex; flex-direction: column; gap: 5px; }
.bigName { font-size: 1.65rem; font-weight: 700; line-height: 1.25; letter-spacing: .06em; overflow-wrap: anywhere; }
.topDate { color: var(--MI_THEME-fgTransparentWeak); font-size: .85rem; letter-spacing: .08em; font-variant-numeric: tabular-nums; }
.divider { flex-shrink: 0; border-top: var(--MI-dividerWidth) dashed var(--MI_THEME-divider); } // divider-exempt: receipt perforation line
.total { text-align: center; display: flex; flex-direction: column; gap: 5px; padding-block: 3px; }
.totalLabel { color: var(--MI_THEME-fgTransparentWeak); font-size: .85rem; letter-spacing: .18em; }
.totalValue { font-size: 2.1rem; font-weight: 700; line-height: 1.25; letter-spacing: -.01em; font-variant-numeric: tabular-nums; overflow-wrap: anywhere; }
.income { color: var(--MI_THEME-success); }
.expense { color: var(--MI_THEME-error); }
.rows { margin: 0; display: flex; flex-direction: column; }
.rows > div { display: flex; align-items: baseline; justify-content: space-between; gap: var(--MI-margin); padding-block: 6px; }
.rows > div + div { border-top: var(--MI-dividerWidth) dashed color-mix(in srgb, var(--MI_THEME-divider) 50%, transparent); } // divider-exempt: receipt row separator
.rows dt { margin: 0; color: var(--MI_THEME-fgTransparentWeak); font-size: .9rem; white-space: nowrap; }
.rows dd { min-width: 0; margin: 0; text-align: right; white-space: pre-wrap; overflow-wrap: anywhere; }
.number { font-variant-numeric: tabular-nums; font-size: .9rem; }
// 线条底端对齐，各自按不同节奏上下伸缩。
.barcode { display: flex; align-items: end; gap: 2.5%; width: 16.714rem; height: 2.571rem; flex: 0 0 2.571rem; max-width: 100%; align-self: center; margin-top: .6rem; opacity: .45; }
.barcode > span { flex: 1; min-width: 1px; background: var(--MI_THEME-fg); transform-origin: bottom; }
.animated > span { animation: receipt-bar ease-in-out infinite alternate; }
@media (prefers-reduced-motion: reduce) { .animated > span { animation: none; } }
@keyframes receipt-bar { from { transform: scaleY(1); } to { transform: scaleY(var(--low)); } }
.brand { text-align: center; color: var(--MI_THEME-fgTransparentWeak); font-size: .85rem; letter-spacing: .08em; }
</style>

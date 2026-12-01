<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<MkModalWindow ref="modal" :width="420" :height="640" autoHeight closeButtonRight :closeButtonDisabled="settled" zPriority="high" :returnFocusTo="returnFocusTo" :ariaDescribedby="amountId" @close="finish(false)" @opened="cancelButton?.focus()" @closed="closed">
	<template #header>{{ i18n.ts._paymentConfirm.title }}</template>
	<div :class="$style.content">
		<dl :class="$style.details">
			<div><dt>{{ i18n.ts._paymentConfirm.account }}</dt><dd>@{{ account.username }}</dd></div>
			<div><dt>{{ i18n.ts._paymentConfirm.purpose }}</dt><dd>{{ title }}</dd></div>
			<div v-if="recipient"><dt>{{ i18n.ts._paymentConfirm.recipient }}</dt><dd>{{ recipient }}</dd></div>
			<div v-for="(detail, index) in details" :key="index"><dt>{{ detail.label }}</dt><dd>{{ detail.value }}</dd></div>
		</dl>
		<p v-if="description" :class="$style.description">{{ description }}</p>
		<p :id="amountId" :class="$style.amount"><span>{{ i18n.ts._paymentConfirm.amount }}</span><strong>{{ format(amount) }} <small>{{ i18n.ts._wallet.currencyPoints }}</small></strong></p>
		<dl :class="[$style.details, $style.balances]">
			<div><dt>{{ i18n.ts._paymentConfirm.balance }}</dt><dd>{{ format(balance) }} {{ i18n.ts._wallet.currencyPoints }}</dd></div>
			<div v-if="canConfirm"><dt>{{ i18n.ts._paymentConfirm.balanceAfter }}</dt><dd>{{ format(balanceAfter) }} {{ i18n.ts._wallet.currencyPoints }}</dd></div>
		</dl>
		<p v-if="!canConfirm" :class="$style.error" role="alert">{{ i18n.ts._wallet.insufficientPoints }}</p>
	</div>
	<template #footer>
		<div :class="$style.actions">
			<button ref="cancelButton" type="button" class="_button" :class="$style.cancel" :disabled="settled" @click="finish(false)">{{ i18n.ts.cancel }}</button>
			<button type="button" class="_button" :class="$style.confirm" :disabled="settled || !canConfirm" @click="finish(true)">{{ i18n.ts._paymentConfirm.confirm }}</button>
		</div>
	</template>
</MkModalWindow>
</template>

<script lang="ts" setup>
import { computed, onBeforeUnmount, ref, useId, useTemplateRef } from 'vue';
import MkModalWindow from '@/components/MkModalWindow.vue';
import { i18n } from '@/i18n.js';
import { isCoinAmount, toCoinUnits } from '@/utility/coins.js';

const props = defineProps<{
	title: string;
	amount: number;
	balance: number;
	account: { id: string; username: string };
	recipient?: string;
	description?: string;
	details?: readonly { label: string; value: string }[];
	returnFocusTo?: HTMLElement;
}>();
const emit = defineEmits<{
	(event: 'done', confirmed: boolean): void;
	(event: 'closed'): void;
}>();
const modal = useTemplateRef('modal');
const cancelButton = useTemplateRef('cancelButton');
const amountId = useId();
const settled = ref(false);
const canConfirm = computed(() => isCoinAmount(props.amount) && props.amount >= 0 && isCoinAmount(props.balance) && toCoinUnits(props.balance) >= toCoinUnits(props.amount));
const balanceAfter = computed(() => (toCoinUnits(props.balance) - toCoinUnits(props.amount)) / 100);
const format = (value: number) => value.toLocaleString(undefined, { maximumFractionDigits: 2 });

function settle(confirmed: boolean): void {
	if (settled.value) return;
	settled.value = true;
	emit('done', confirmed);
}

function finish(confirmed: boolean): void {
	if (confirmed && !canConfirm.value) return;
	settle(confirmed);
	modal.value?.close();
}

function closed(): void {
	settle(false);
	emit('closed');
}

onBeforeUnmount(() => settle(false));
</script>

<style lang="scss" module>
@use '@/styles/dialog.scss' as dialog;

.content { padding: var(--MI-cardPadding); }
.details {
	display: grid;
	gap: 10px;
	margin: 0;
	font-size: .9em;
	line-height: 1.5;
	> div { display: flex; align-items: baseline; justify-content: space-between; gap: 16px; }
	dt { flex-shrink: 0; color: var(--MI_THEME-fgTransparentWeak); }
	dd { min-width: 0; margin: 0; overflow-wrap: anywhere; text-align: end; }
}
.description { margin: 16px 0 0; font-size: .85em; line-height: 1.6; color: var(--MI_THEME-fgTransparentWeak); white-space: pre-line; overflow-wrap: anywhere; }
.amount { display: flex; align-items: baseline; justify-content: space-between; gap: 12px; flex-wrap: wrap; margin: 20px 0 12px; padding-top: 16px; border-top: var(--MI-divider); font-variant-numeric: tabular-nums; }
.amount strong { font-size: 1.8em; }
.amount small { font-size: .5em; font-weight: normal; }
.balances { font-size: .8em; font-variant-numeric: tabular-nums; }
.error { color: var(--MI_THEME-error); font-size: .9em; }
.actions { @include dialog.actions; }
.cancel { @include dialog.button; }
.confirm { @include dialog.button; @include dialog.primaryButton; }
</style>

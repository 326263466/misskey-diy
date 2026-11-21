<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<MkModal ref="modal" preferType="dialog" zPriority="high" :returnFocusTo="returnFocusTo" @click="finish(false)" @esc="finish(false)" @closed="onClosed">
	<section class="_panel _dialogSurface" :class="$style.root" role="dialog" aria-modal="true" :aria-labelledby="titleId" :aria-describedby="totalId">
		<header :class="$style.header">
			<div :class="$style.cover">
				<img v-if="imageUrl && !imageFailed" :src="imageUrl" alt="" loading="lazy" referrerpolicy="no-referrer" @error="imageFailed = true">
				<i v-else :class="type === 'physical' ? 'ti ti-package' : 'ti ti-gift'" aria-hidden="true"></i>
			</div>
			<div :class="$style.productInfo">
				<h2 :id="titleId">{{ name }}</h2>
				<span :class="$style.delivery"><i :class="type === 'physical' ? 'ti ti-truck-delivery' : 'ti ti-bolt'" aria-hidden="true"></i>{{ type === 'physical' ? i18n.ts._marketplace.physicalDelivery : i18n.ts._marketplace.automaticDelivery }}</span>
			</div>
			<button type="button" class="_button" :class="$style.close" :aria-label="i18n.ts.close" @click="finish(false)"><i class="ti ti-x" aria-hidden="true"></i></button>
		</header>
		<div :class="$style.body" class="_selectable">
			<div :class="$style.summary">
				<dl :class="$style.details">
					<div><dt>{{ i18n.ts._marketplace.quantity }}</dt><dd>{{ quantity.toLocaleString() }}</dd></div>
					<div v-if="quantity > 1"><dt>{{ i18n.ts._marketplace.productPrice }}</dt><dd>{{ price.toLocaleString() }} {{ i18n.ts._marketplace.pointUnit }}</dd></div>
				</dl>
				<p :id="totalId" :class="$style.total"><span>{{ i18n.ts._marketplace.pointsRedemption }}</span><span :class="$style.amount"><strong>{{ total.toLocaleString() }}</strong><span>{{ i18n.ts._marketplace.pointUnit }}</span></span></p>
				<dl :class="$style.balance">
					<div><dt><i class="ti ti-wallet" aria-hidden="true"></i>{{ i18n.ts._marketplace.balance }}</dt><dd>{{ points.toLocaleString() }}</dd></div>
				</dl>
			</div>
			<p v-if="!canConfirm" :class="$style.insufficient" role="alert">{{ i18n.ts._marketplace.insufficientPoints }}</p>
			<footer :class="$style.actions">
				<MkButton small :class="$style.action" autofocus :disabled="settled" @click="finish(false)">{{ i18n.ts.cancel }}</MkButton>
				<MkButton small :class="$style.action" primary :disabled="settled || !canConfirm" @click="finish(true)">{{ i18n.ts._marketplace.confirmPurchase }}</MkButton>
			</footer>
		</div>
	</section>
</MkModal>
</template>

<script lang="ts" setup>
import { computed, ref, useId, useTemplateRef } from 'vue';
import MkModal from '@/components/MkModal.vue';
import MkButton from '@/components/MkButton.vue';
import { i18n } from '@/i18n.js';

const props = defineProps<{
	name: string;
	type: 'physical' | 'virtual';
	imageUrl?: string | null;
	quantity: number;
	price: number;
	points: number;
	returnFocusTo?: HTMLElement;
}>();

const emit = defineEmits<{
	(ev: 'done', confirmed: boolean): void;
	(ev: 'closed'): void;
}>();

const modal = useTemplateRef('modal');
const titleId = useId();
const totalId = useId();
const imageFailed = ref(false);
const settled = ref(false);
const total = computed(() => props.price * props.quantity);
const canConfirm = computed(() => props.points >= total.value);

function finish(confirmed: boolean) {
	if (settled.value || (confirmed && !canConfirm.value)) return;
	settled.value = true;
	emit('done', confirmed);
	modal.value?.close();
}

function onClosed() {
	if (!settled.value) {
		settled.value = true;
		emit('done', false);
	}
	emit('closed');
}
</script>

<style lang="scss" module>
@use '@/styles/dialog.scss' as dialog;

.root {
	@include dialog.surface;
	width: 440px;
	max-width: calc(100vw - 32px);
	max-height: calc(100dvh - 32px);
	margin: auto;
	box-sizing: border-box;
	overflow: auto;
}

.header {
	display: flex;
	align-items: center;
	gap: 16px;
	padding: var(--MI-cardPadding);
	background: radial-gradient(ellipse at top left, color-mix(in srgb, var(--MI-dialogTone) 12%, var(--MI_THEME-panel)), var(--MI_THEME-panel) 85%);
}

.cover {
	display: grid;
	place-items: center;
	flex-shrink: 0;
	width: 80px;
	height: 80px;
	overflow: clip;
	border-radius: var(--MI-radius);
	color: var(--MI-dialogInk);
	background: var(--MI_THEME-panel);
	font-size: 2em;
	box-shadow: 0 4px 12px color-mix(in srgb, var(--MI_THEME-fg) 8%, transparent);

	img { width: 100%; height: 100%; object-fit: cover; }
}

.productInfo {
	flex: 1;
	min-width: 0;

	h2 { margin: 0 0 8px; font-size: 1.1em; font-weight: 650; line-height: 1.5; overflow-wrap: anywhere; }
}

.close {
	display: grid;
	place-items: center;
	flex-shrink: 0;
	align-self: flex-start;
	width: 32px;
	height: 32px;
	border-radius: 50%;
	color: var(--MI_THEME-fgTransparent);

	&:hover { background: var(--MI_THEME-buttonHoverBg); }
	&:focus-visible { outline: 2px solid var(--MI_THEME-focus); outline-offset: 2px; }
}

.body {
	display: flex;
	flex-direction: column;
	gap: 16px;
	padding: 0 var(--MI-cardPadding) var(--MI-cardPadding);
}

.delivery {
	display: inline-flex;
	align-items: center;
	gap: 4px;
	color: var(--MI_THEME-fgTransparent);
	font-size: .78em;
}

.summary {
	padding: var(--MI-cardPadding);
	border-radius: var(--MI-radius);
	background: linear-gradient(130deg, color-mix(in srgb, var(--MI-dialogTone) 8%, var(--MI_THEME-panel)), color-mix(in srgb, var(--MI-dialogTone) 3%, var(--MI_THEME-panel)));
	font-variant-numeric: tabular-nums;
}

.details {
	display: flex;
	justify-content: space-between;
	flex-wrap: wrap;
	gap: 8px 16px;
	margin: 0;
	font-size: .9em;

	> div { display: flex; align-items: baseline; flex-wrap: wrap; gap: 4px 8px; }
	dt { color: var(--MI_THEME-fgTransparent); }
	dd { margin: 0; }
}

.total {
	display: flex;
	align-items: center;
	justify-content: space-between;
	flex-wrap: wrap;
	gap: 8px;
	margin: 16px 0 0;
	padding-top: 14px;
	border-top: var(--MI-dividerWidth) solid color-mix(in srgb, var(--MI-dialogTone) 12%, var(--MI-dividerColor));
	font-size: .9em;
}

.amount {
	display: inline-flex;
	align-items: baseline;
	gap: 6px;
	color: var(--MI-dialogInk);

	strong { font-size: 2.4em; font-weight: 650; letter-spacing: -.03em; }
}

.balance {
	display: flex;
	justify-content: flex-end;
	flex-wrap: wrap;
	gap: 10px;
	margin: 10px 0 0;
	font-size: .78em;
	font-variant-numeric: tabular-nums;

	> div { display: flex; align-items: center; gap: 6px; }
	dt { display: inline-flex; align-items: center; gap: 5px; color: var(--MI_THEME-fgTransparent); }
	dd { margin: 0; }
}

.insufficient { margin: 0; color: var(--MI_THEME-error); font-size: .9em; }
.actions { @include dialog.actions; }
.action { border-radius: var(--MI-radius); }

@media (max-width: 400px) {
	.header { gap: 10px; padding: var(--MI-cardPadding); }
	.cover { width: 56px; height: 56px; }
	.body { gap: 16px; padding: 0 var(--MI-cardPadding) var(--MI-cardPadding); }
}
</style>

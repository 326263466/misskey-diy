<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<MkModal ref="modal" preferType="dialog" zPriority="high" :returnFocusTo="returnFocusTo" @click="close" @esc="close" @opened="focusConfirm" @closed="emit('closed')">
	<section ref="dialogElement" class="_panel _dialogSurface" :class="$style.root" role="dialog" aria-modal="true" :aria-labelledby="titleId">
		<header :class="$style.header">
			<span :class="$style.symbol"><i class="ti" :class="kind === 'preview' ? 'ti-gift' : 'ti-check'" aria-hidden="true"></i></span>
			<div :class="$style.heading">
				<h2 :id="titleId">{{ title }}</h2>
				<time v-if="kind === 'makeup' && date" :datetime="date">{{ dateLabel }}</time>
			</div>
		</header>
		<div class="_selectable" :class="$style.body">
			<p v-if="kind === 'preview' && dateLabel" :class="$style.description">{{ i18n.tsx._checkin.rewardPreviewDescription({ date: dateLabel }) }}</p>
			<div v-if="cards > 0" :class="$style.reward">
				<span><i class="ti ti-ticket" aria-hidden="true"></i>{{ i18n.ts._checkin.makeupCards }}</span>
				<strong>{{ kind === 'preview' ? '' : '+' }}{{ cards }}</strong>
			</div>
			<p v-if="kind === 'makeup'" :class="$style.description">{{ i18n.ts._checkin.makeupCost }}</p>
			<p v-if="kind === 'makeup' && consecutiveDays !== undefined" :class="$style.hint">{{ i18n.tsx._checkin.successStreak({ n: consecutiveDays }) }}</p>
			<p v-if="kind === 'preview'" :class="$style.hint">{{ i18n.ts._checkin.rewardHoldingHint }}</p>
			<MkButton primary full :class="$style.confirm" @click="close">{{ i18n.ts.gotIt }}</MkButton>
		</div>
	</section>
</MkModal>
</template>

<script lang="ts" setup>
import { computed, useId, useTemplateRef } from 'vue';
import { versatileLang } from '@@/js/intl-const.js';
import MkModal from '@/components/MkModal.vue';
import MkButton from '@/components/MkButton.vue';
import { i18n } from '@/i18n.js';

const props = defineProps<{
	kind: 'makeup' | 'preview';
	cards: number;
	consecutiveDays?: number;
	date?: string;
	returnFocusTo?: HTMLElement;
}>();

const emit = defineEmits<{
	(ev: 'closed'): void;
}>();

const modal = useTemplateRef('modal');
const dialogElement = useTemplateRef<HTMLElement>('dialogElement');
const titleId = useId();
const title = computed(() => props.kind === 'makeup' ? i18n.ts._checkin.makeupSuccessTitle : i18n.ts._checkin.rewardPreview);
const dateLabel = computed(() => props.date ? new Intl.DateTimeFormat(versatileLang, { month: 'long', day: 'numeric', timeZone: 'UTC' }).format(new Date(`${props.date}T00:00:00Z`)) : '');

function focusConfirm(): void {
	dialogElement.value?.querySelector<HTMLButtonElement>('button')?.focus({ preventScroll: true });
}

function close(): void {
	modal.value?.close();
}
</script>

<style lang="scss" module>
@use "../styles/checkin-dialog.scss";
@use '@/styles/dialog.scss' as dialog;

.root {
	@include checkin-dialog.root;
	@include dialog.surface;
}

.header {
	@include checkin-dialog.header;
}

.symbol {
	@include checkin-dialog.symbol;
}

.heading {
	@include checkin-dialog.heading;
}

.body {
	@include checkin-dialog.body;
}

.reward {
	display: flex;
	align-items: center;
	justify-content: space-between;
	gap: 16px;
	min-width: 0;
	padding: 12px 14px;
	border-radius: var(--MI-radius);
	background: color-mix(in srgb, var(--checkin-dialog-color) 6%, var(--MI_THEME-panel));
}

.reward > span {
	display: inline-flex;
	align-items: center;
	gap: 8px;
	font-size: 14px;
}

.reward > span > i,
.reward > strong {
	color: color-mix(in srgb, var(--checkin-dialog-color) 78%, var(--MI_THEME-fg));
}

.reward > strong {
	font-size: 26px;
	font-weight: 650;
	font-variant-numeric: tabular-nums;
	line-height: 1;
}

.description {
	@include checkin-dialog.description;
}

.hint {
	@include checkin-dialog.hint;
}

.confirm {
	@include checkin-dialog.confirm;
}
</style>

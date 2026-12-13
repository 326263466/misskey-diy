<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<MkModal ref="modal" preferType="dialog" zPriority="high" :returnFocusTo="returnFocusTo" @click="close" @esc="close" @opened="focusConfirm" @closed="emit('closed')">
	<section ref="dialogElement" class="_panel _dialogSurface" :class="[$style.root, { [$style.preview]: kind === 'preview', [$style.makeup]: kind === 'makeup' }]" role="dialog" aria-modal="true" :aria-labelledby="titleId">
		<MkCloseButton :class="$style.close" @click="close"/>
		<header :class="$style.header">
			<span :class="$style.symbol"><i class="ti" :class="kind === 'preview' ? 'ti-gift' : 'ti-check'" aria-hidden="true"></i></span>
			<div :class="$style.heading">
				<h2 :id="titleId">{{ title }}</h2>
				<time v-if="kind === 'makeup' && date" :datetime="date">{{ dateLabel }}</time>
			</div>
		</header>
		<div class="_selectable" :class="$style.body">
			<div v-if="cards > 0" :class="$style.reward">
				<span><i class="ti ti-ticket" aria-hidden="true"></i>{{ i18n.ts._checkin.makeupCards }}</span>
				<strong>{{ kind === 'preview' ? `×${cards}` : `+${cards}` }}</strong>
			</div>
			<p v-if="kind === 'preview' && dateLabel" :class="$style.description">{{ i18n.tsx._checkin.rewardPreviewDescription({ date: dateLabel }) }}</p>
			<p v-if="kind === 'makeup' && consecutiveDays !== undefined" :class="$style.streakCard">
				<i class="ti ti-flame" aria-hidden="true"></i>
				<span>{{ i18n.tsx._checkin.successStreak({ n: consecutiveDays }) }}</span>
			</p>
			<p v-if="kind === 'makeup'" :class="$style.hint">{{ i18n.ts._checkin.makeupCost }}</p>
			<p v-if="kind === 'preview'" :class="$style.hint">{{ i18n.ts._checkin.rewardHoldingHint }}</p>
			<MkButton primary full data-confirm :class="$style.confirm" @click="close">{{ i18n.ts.gotIt }}</MkButton>
		</div>
	</section>
</MkModal>
</template>

<script lang="ts" setup>
import { computed, useId, useTemplateRef } from 'vue';
import { versatileLang } from '@@/js/intl-const.js';
import MkModal from '@/components/MkModal.vue';
import MkButton from '@/components/MkButton.vue';
import MkCloseButton from '@/components/MkCloseButton.vue';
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
	dialogElement.value?.querySelector<HTMLButtonElement>('[data-confirm]')?.focus({ preventScroll: true });
}

function close(): void {
	modal.value?.close();
}
</script>

<style lang="scss" module>
@use "../styles/checkin-dialog.scss";
@use '@/styles/dialog.scss' as dialog;

.root {
	@include dialog.surface;
	@include checkin-dialog.root;
}

.preview {
	--checkin-dialog-color: var(--MI-rankingGold);
}

.makeup {
	--checkin-dialog-color: var(--MI_THEME-success, var(--MI_THEME-accent));
}

.close {
	position: absolute;
	top: 14px;
	right: 14px;
	z-index: 1;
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
	padding: 11px 14px;
	border: 1px solid color-mix(in srgb, var(--checkin-dialog-color) 28%, transparent);
	border-radius: 10px;
	background: color-mix(in srgb, var(--checkin-dialog-color) 8%, var(--MI_THEME-panel));
}

.reward > span {
	display: inline-flex;
	align-items: center;
	gap: 8px;
	font-size: 13.5px;
	font-weight: 600;
}

.reward > span > i,
.reward > strong {
	color: color-mix(in srgb, var(--checkin-dialog-color) 82%, var(--MI_THEME-fg));
}

.reward > strong {
	font-size: 22px;
	font-weight: 750;
	font-variant-numeric: tabular-nums;
	line-height: 1;
}

.streakCard {
	display: flex;
	align-items: center;
	gap: 8px;
	margin: 0;
	padding: 10px 12px;
	border: var(--MI-divider);
	border-radius: 10px;
	background: color-mix(in srgb, var(--MI_THEME-fg) 2.5%, var(--MI_THEME-panel));
	color: var(--MI_THEME-fg);
	font-size: 13.5px;
	font-weight: 600;

	> i {
		color: var(--MI_THEME-warn);
		font-size: 16px;
	}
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

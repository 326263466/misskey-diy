<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<MkModal ref="modal" preferType="dialog" zPriority="high" :returnFocusTo="returnFocusTo" @click="close" @esc="close" @opened="focusConfirm" @closed="emit('closed')">
	<section ref="dialogElement" class="_panel _dialogSurface" :class="$style.root" role="dialog" aria-modal="true" :aria-labelledby="titleId">
		<MkCloseButton :class="$style.close" @click="close"/>
		<header :class="$style.header">
			<span :class="$style.symbol"><i class="ti ti-calendar-check" aria-hidden="true"></i></span>
			<div :class="$style.heading"><h2 :id="titleId">{{ i18n.ts._checkin.rules }}</h2></div>
		</header>
		<div :class="$style.body">
			<ul class="_selectable" :class="$style.entries">
				<li><i class="ti ti-clock" aria-hidden="true"></i><span>{{ i18n.tsx._checkin.rulesDescription({ timeZone }) }}</span></li>
				<li><i class="ti ti-history" aria-hidden="true"></i><span>{{ i18n.ts._checkin.makeupRule }}</span></li>
				<li><i class="ti ti-ticket" aria-hidden="true"></i><span>{{ i18n.tsx._checkin.cardRewardSummary({ target, limit }) }}</span></li>
			</ul>
			<MkButton primary full data-confirm :class="$style.confirm" @click="close">{{ i18n.ts.gotIt }}</MkButton>
		</div>
	</section>
</MkModal>
</template>

<script lang="ts" setup>
import { useId, useTemplateRef } from 'vue';
import MkModal from '@/components/MkModal.vue';
import MkButton from '@/components/MkButton.vue';
import MkCloseButton from '@/components/MkCloseButton.vue';
import { i18n } from '@/i18n.js';

defineProps<{
	timeZone: string;
	target: number;
	limit: number;
	returnFocusTo?: HTMLElement;
}>();

const emit = defineEmits<{
	(ev: 'closed'): void;
}>();

const modal = useTemplateRef('modal');
const dialogElement = useTemplateRef<HTMLElement>('dialogElement');
const titleId = useId();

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

.entries {
	display: flex;
	flex-direction: column;
	gap: 8px;
	margin: 0;
	padding: 0;
	list-style: none;
	text-align: left;
}

.entries > li {
	display: flex;
	align-items: flex-start;
	gap: 9px;
	padding: 10px 12px;
	border: var(--MI-divider);
	border-radius: 10px;
	background: color-mix(in srgb, var(--MI_THEME-fg) 2.5%, var(--MI_THEME-panel));
	color: var(--MI_THEME-fg);
	font-size: 13px;
	line-height: 1.55;
}

.entries > li > i {
	flex-shrink: 0;
	margin-top: 2px;
	color: var(--MI_THEME-accent);
	font-size: 15px;
}

.confirm {
	@include checkin-dialog.confirm;
}
</style>

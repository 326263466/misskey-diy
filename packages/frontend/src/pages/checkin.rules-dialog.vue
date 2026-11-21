<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<MkModal ref="modal" preferType="dialog" zPriority="high" :returnFocusTo="returnFocusTo" @click="close" @esc="close" @opened="focusConfirm" @closed="emit('closed')">
	<section ref="dialogElement" class="_panel _dialogSurface" :class="$style.root" role="dialog" aria-modal="true" :aria-labelledby="titleId">
		<header :class="$style.header">
			<span :class="$style.symbol"><i class="ti ti-info-circle" aria-hidden="true"></i></span>
			<div :class="$style.heading"><h2 :id="titleId">{{ i18n.ts._checkin.rules }}</h2></div>
		</header>
		<div :class="$style.body">
			<ol class="_selectable" :class="$style.entries">
				<li>{{ i18n.tsx._checkin.rulesDescription({ timeZone }) }}</li>
				<li>{{ i18n.ts._checkin.makeupRule }}</li>
				<li>{{ i18n.tsx._checkin.cardRewardSummary({ target, limit }) }}</li>
			</ol>
			<MkButton primary full :class="$style.confirm" @click="close">{{ i18n.ts.gotIt }}</MkButton>
		</div>
	</section>
</MkModal>
</template>

<script lang="ts" setup>
import { useId, useTemplateRef } from 'vue';
import MkModal from '@/components/MkModal.vue';
import MkButton from '@/components/MkButton.vue';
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

.entries {
	@include checkin-dialog.description;
	padding-inline-start: 20px;
	list-style: decimal;
	text-align: left;
}

.entries > li + li {
	margin-top: 12px;
}

.entries > li::marker {
	color: color-mix(in srgb, var(--checkin-dialog-color) 78%, var(--MI_THEME-fg));
	font-weight: 600;
}

.confirm {
	@include checkin-dialog.confirm;
}
</style>

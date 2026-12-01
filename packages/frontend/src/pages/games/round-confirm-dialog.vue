<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<MkModal ref="modal" preferType="dialog" @click="finish(false)" @esc="finish(false)" @opened="continueButton?.focus()" @closed="onClosed">
	<section class="_dialogSurface" :class="$style.root" role="alertdialog" aria-modal="true" :aria-labelledby="titleId" :aria-describedby="descriptionId">
		<div v-if="accent === 'bubble'" :class="$style.artwork" aria-hidden="true">
			<img src="/client-assets/drop-and-fusion/normal_monos/heart_suit.png" alt="" width="256" height="256"/>
			<img src="/client-assets/drop-and-fusion/normal_monos/pleading_face.png" alt="" width="256" height="256"/>
			<img src="/client-assets/drop-and-fusion/normal_monos/smiling_face_with_hearts.png" alt="" width="256" height="256"/>
		</div>
		<div v-else :class="[$style.artwork, $style.stones]" aria-hidden="true">
			<img src="/client-assets/reversi/stone_b.png" alt="" width="128" height="128"/>
			<img src="/client-assets/reversi/stone_w.png" alt="" width="128" height="128"/>
		</div>
		<h2 :id="titleId" :class="$style.title">{{ title }}</h2>
		<p :id="descriptionId" :class="$style.description">{{ description }}</p>
		<div :class="$style.actions">
			<button ref="continueButton" type="button" class="_button" :class="$style.continue" @click="finish(false)">{{ cancelText }}</button>
			<button type="button" class="_button" :class="$style.end" @click="finish(true)">{{ confirmText }}</button>
		</div>
	</section>
</MkModal>
</template>

<script lang="ts" setup>
import { onBeforeUnmount, useId, useTemplateRef } from 'vue';
import MkModal from '@/components/MkModal.vue';

defineProps<{
	title: string;
	description: string;
	confirmText: string;
	cancelText: string;
	accent: 'bubble' | 'reversi';
}>();

const emit = defineEmits<{
	(ev: 'done', confirmed: boolean): void;
	(ev: 'closed'): void;
}>();

const modal = useTemplateRef('modal');
const continueButton = useTemplateRef<HTMLButtonElement>('continueButton');
const titleId = useId();
const descriptionId = useId();
let settled = false;

function settle(confirmed: boolean) {
	if (settled) return;
	settled = true;
	emit('done', confirmed);
}

function finish(confirmed: boolean) {
	settle(confirmed);
	modal.value?.close();
}

function onClosed() {
	settle(false);
	emit('closed');
}

onBeforeUnmount(() => settle(false));
</script>

<style lang="scss" module>
@use '@/styles/dialog.scss' as dialog;

.root {
	@include dialog.surface($warm: true);
	margin: auto;
	width: min(400px, calc(100vw - 32px));
	max-height: calc(100dvh - 48px);
	box-sizing: border-box;
	overflow-y: auto;
	padding: 24px;
	text-align: center;
}

.artwork {
	display: flex;
	align-items: center;
	justify-content: center;
	gap: 6px;
	margin: -2px 0 14px;

	> img {
		width: 72px;
		height: 72px;
		filter: drop-shadow(0 5px 7px color-mix(in srgb, var(--MI_THEME-shadow) 35%, transparent));
	}

	> img:first-child { width: 36px; height: 36px; rotate: -18deg; }
	> img:last-child { width: 48px; height: 48px; rotate: 15deg; }
}

.stones {
	gap: 0;

	> img:first-child { width: 66px; height: 66px; rotate: -12deg; }
	> img:last-child { width: 66px; height: 66px; margin-left: -12px; rotate: 12deg; }
}

.title { margin: 0; font-size: 1.25em; line-height: 1.5; }
.description { margin: 10px 0 22px; font-size: .95em; line-height: 1.8; }

.actions {
	@include dialog.actions;
	grid-template-columns: repeat(2, minmax(0, 1fr));

	> button {
		@include dialog.button;
		&.continue { @include dialog.primaryButton; }
	}
}

.end { color: var(--MI-dialogInk); }

@media (max-width: 360px) {
	.root { padding: 20px; }
	.actions { grid-template-columns: 1fr; }
}
</style>

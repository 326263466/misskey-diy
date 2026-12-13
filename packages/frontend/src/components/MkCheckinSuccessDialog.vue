<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<MkModal ref="modal" preferType="dialog" zPriority="high" :returnFocusTo="returnFocusTo" @click="close" @esc="close" @closed="emit('closed')">
	<section :class="$style.root" class="_panel _dialogSurface" role="dialog" aria-modal="true" :aria-labelledby="titleId">
		<MkCloseButton :class="$style.close" @click="close"/>
		<header :class="$style.hero">
			<span :class="$style.badge" aria-hidden="true"><i class="ti ti-check"></i></span>
			<h2 :id="titleId" :class="$style.title">{{ i18n.ts._checkin.successTitle }}</h2>
		</header>
		<div :class="$style.body" class="_selectable">
			<div :class="$style.stats">
				<div v-if="points != null" :class="$style.stat">
					<span :class="$style.statLabel"><i class="ti ti-coins" aria-hidden="true"></i>{{ i18n.ts._checkin.points }}</span>
					<strong :class="$style.statNumber">+{{ points }}</strong>
				</div>
				<div :class="$style.stat">
					<span :class="$style.statLabel"><i class="ti ti-flame" aria-hidden="true"></i>{{ i18n.ts._checkin.consecutiveDays }}</span>
					<strong :class="$style.statNumber">{{ i18n.tsx._checkin.days({ n: consecutiveDays }) }}</strong>
				</div>
			</div>
			<p v-if="earnedMakeupCards > 0" :class="$style.cardReward">
				<i class="ti ti-ticket" aria-hidden="true"></i>
				<span>{{ i18n.tsx._checkin.cardRewardReceived({ n: earnedMakeupCards }) }}</span>
			</p>
			<MkButton :class="$style.confirm" primary full autofocus @click="close">{{ i18n.ts.gotIt }}</MkButton>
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

withDefaults(defineProps<{
	points: number | null;
	consecutiveDays: number;
	earnedMakeupCards?: number;
	returnFocusTo?: HTMLElement;
}>(), {
	earnedMakeupCards: 0,
});

const emit = defineEmits<{
	(ev: 'closed'): void;
}>();

const modal = useTemplateRef('modal');
const titleId = useId();

function close(): void {
	modal.value?.close();
}
</script>

<style lang="scss" module>
@use '@/styles/dialog.scss' as dialog;

.root {
	@include dialog.surface;
	--MI-dialogSurfaceTone: var(--MI_THEME-accent);
	--MI-dialogPrimaryFixedBg: var(--MI_THEME-accent);
	--MI-buttonPrimaryFg: var(--MI_THEME-fgOnAccent);
	--success-tone: var(--MI_THEME-success, var(--MI_THEME-accent));

	position: relative;
	box-sizing: border-box;
	width: 348px;
	max-width: calc(100vw - 32px);
	overflow: clip;
	padding: 0;
	background: var(--MI_THEME-panel);
}

.close {
	position: absolute;
	top: 14px;
	right: 14px;
	z-index: 1;
}

.hero {
	display: flex;
	align-items: center;
	gap: 12px;
	padding: 16px 48px 16px 20px;
	border-bottom: var(--MI-divider);
	color: var(--MI_THEME-fg);
}

.badge {
	display: grid;
	place-items: center;
	flex-shrink: 0;
	width: 40px;
	height: 40px;
	border-radius: 11px;
	background: color-mix(in srgb, var(--success-tone) 14%, var(--MI_THEME-panel));
	color: var(--success-tone);
	font-size: 20px;
}

.title {
	margin: 0;
	font-size: 17px;
	font-weight: 750;
	line-height: 1.35;
}

.body {
	display: flex;
	flex-direction: column;
	gap: 12px;
	padding: 18px 20px 20px;
	overflow-wrap: anywhere;
}

.stats {
	display: grid;
	grid-auto-flow: column;
	grid-auto-columns: minmax(0, 1fr);
	gap: 10px;
}

.stat {
	display: flex;
	flex-direction: column;
	gap: 4px;
	padding: 12px 14px;
	border: var(--MI-divider);
	border-radius: 10px;
	background: color-mix(in srgb, var(--MI_THEME-fg) 2.5%, var(--MI_THEME-panel));
}

.statLabel {
	display: inline-flex;
	align-items: center;
	gap: 5px;
	font-size: 12.5px;
	color: color-mix(in srgb, var(--MI_THEME-fg) 70%, var(--MI_THEME-panel));

	> i {
		color: var(--MI_THEME-accent);
		font-size: 14px;
	}
}

.statNumber {
	color: var(--MI_THEME-fg);
	font-size: 22px;
	font-weight: 750;
	font-variant-numeric: tabular-nums;
	line-height: 1.25;
}

.cardReward {
	display: flex;
	align-items: center;
	gap: 8px;
	margin: 0;
	padding: 9px 12px;
	border-radius: 9px;
	font-size: 12.5px;
	font-weight: 600;
	color: color-mix(in srgb, var(--MI-rankingGold) 82%, var(--MI_THEME-fg));
	background: color-mix(in srgb, var(--MI-rankingGold) 12%, var(--MI_THEME-panel));

	> i {
		flex-shrink: 0;
		font-size: 16px;
	}
}

.confirm {
	min-height: 40px;
	margin-top: 4px;
	font-size: 14px;
}
</style>

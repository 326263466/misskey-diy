<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<div
	class="_acrylic"
	:class="$style.root"
	@mouseenter="setHovered(true)"
	@mouseleave="setHovered(false)"
	@focusin="onFocusIn"
	@focusout="onFocusOut"
>
	<slot>
		<XNotification v-if="notification" :notification="notification" class="notification" :class="$style.content" :contentVisibilityAuto="false" :full="false" compact/>
	</slot>
	<MkCloseButton :class="$style.close" @click.stop="dismiss"/>
</div>
</template>

<script lang="ts" setup>
import { onBeforeUnmount, onMounted } from 'vue';
import * as Misskey from 'misskey-js';
import XNotification from '@/components/MkNotification.vue';
import MkCloseButton from '@/components/MkCloseButton.vue';

defineProps<{
	notification?: Misskey.entities.Notification;
}>();

const emit = defineEmits<{
	(ev: 'close'): void;
	(ev: 'pause'): void;
	(ev: 'resume'): void;
}>();

let remaining = 5000;
let startedAt = 0;
let timer: number | null = null;
let hovered = false;
let focused = false;
let paused = false;
let closed = false;

function clearTimer(): void {
	if (timer == null) return;
	window.clearTimeout(timer);
	timer = null;
}

function dismiss(): void {
	if (closed) return;
	closed = true;
	clearTimer();
	emit('close');
}

function startTimer(): void {
	if (closed || paused || timer != null) return;
	startedAt = performance.now();
	timer = window.setTimeout(dismiss, remaining);
}

function updatePauseState(): void {
	const nextPaused = hovered || focused;
	if (nextPaused === paused) return;
	paused = nextPaused;
	if (paused) {
		if (timer != null) remaining = Math.max(0, remaining - (performance.now() - startedAt));
		clearTimer();
		emit('pause');
	} else {
		emit('resume');
		startTimer();
	}
}

function onFocusOut(event: FocusEvent): void {
	focused = event.relatedTarget instanceof Node && event.currentTarget instanceof Node && event.currentTarget.contains(event.relatedTarget);
	updatePauseState();
}

function setHovered(value: boolean): void {
	hovered = value;
	updatePauseState();
}

function onFocusIn(): void {
	focused = true;
	updatePauseState();
}

onMounted(startTimer);
onBeforeUnmount(clearTimer);
</script>

<style lang="scss" module>
.root {
	--notificationPadding: 12px 14px;

	position: relative;
	box-sizing: border-box;
	width: var(--MI-notificationWidth, 320px);
	max-width: calc(100dvw - 2 * var(--MI-margin));
	height: 88px;
	box-shadow: 0 4px 16px var(--MI_THEME-shadow);
	border-radius: var(--MI-cardRadius);
	overflow: clip;
	contain: content;
	pointer-events: auto;

	> .content {
		height: 100%;
		padding: var(--notificationPadding);
	}
}

.close {
	position: absolute;
	top: 8px;
	right: 8px;
	z-index: 3;
	width: 24px;
	height: 24px;
	font-size: 0.8em;
	line-height: 1;
	pointer-events: auto;
}
</style>

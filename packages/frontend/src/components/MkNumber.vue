<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<span>{{ number(Math.floor(tweened.number)) }}</span>
</template>

<script lang="ts" setup>
import { onBeforeUnmount, reactive, watch } from 'vue';
import number from '@/filters/number.js';

const props = withDefaults(defineProps<{
	value: number;
	duration?: number;
}>(), {
	duration: 500,
});

const tweened = reactive({
	number: 0,
});

let frame: number | undefined;

function stopAnimation() {
	if (frame !== undefined) window.cancelAnimationFrame(frame);
	frame = undefined;
}

watch([() => props.value, () => props.duration], ([to, duration]) => {
	stopAnimation();
	if (!Number.isFinite(duration) || duration <= 0) {
		tweened.number = to;
		return;
	}
	const from = tweened.number;
	let start: number | null = null;

	function step(timestamp: number) {
		if (start === null) {
			start = timestamp;
		}
		const elapsed = timestamp - start;
		const progress = Math.min(elapsed / duration, 1);
		tweened.number = from + (to - from) * progress;
		if (progress < 1) {
			frame = window.requestAnimationFrame(step);
		} else {
			frame = undefined;
			tweened.number = to;
		}
	}

	frame = window.requestAnimationFrame(step);
}, {
	immediate: true,
});

onBeforeUnmount(stopAnimation);
</script>

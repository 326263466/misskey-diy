<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<span :class="[$style.root, { [$style.noAnimation]: !animated }]" :aria-label="formatted">
	<span aria-hidden="true" :class="$style.track">
		<template v-for="(token, index) in tokens" :key="token.key">
			<span v-if="token.digit != null" :class="$style.slot">
				<span
					:class="$style.reel"
					:style="{
						transform: `translate3d(0, -${(ready ? token.digit : 0) * 10}%, 0)`,
						transitionDelay: animated ? `${index * 35}ms` : '0ms',
					}"
				>
					<span v-for="digit in digits" :key="digit" :class="$style.digit">{{ digit }}</span>
				</span>
			</span>
			<span v-else :class="$style.staticChar">{{ token.char }}</span>
		</template>
	</span>
</span>
</template>

<script lang="ts" setup>
import { computed, onActivated, onBeforeUnmount, onMounted, ref } from 'vue';
import number from '@/filters/number.js';
import { prefer } from '@/preferences.js';

const digits = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9] as const;

const props = withDefaults(defineProps<{
	value: number;
	duration?: number;
	prefix?: string;
}>(), {
	duration: 1000,
	prefix: '',
});

const animated = computed(() => prefer.s.animation && !window.matchMedia('(prefers-reduced-motion: reduce)').matches);
const ready = ref(!animated.value);
let frameA: number | null = null;
let frameB: number | null = null;

const formatted = computed(() => `${props.prefix}${number(Math.round(props.value))}`);
const tokens = computed(() => {
	const chars = Array.from(formatted.value);
	const total = chars.length;
	return chars.map((char, index) => {
		const code = char.charCodeAt(0);
		const isDigit = code >= 48 && code <= 57;
		return {
			key: isDigit ? `d-${total - index}` : `s-${total - index}-${char}`,
			char,
			digit: isDigit ? code - 48 : null,
		};
	});
});

function startRoll() {
	if (!animated.value) {
		ready.value = true;
		return;
	}
	ready.value = false;
	frameA = window.requestAnimationFrame(() => {
		frameB = window.requestAnimationFrame(() => {
			ready.value = true;
		});
	});
}

onMounted(startRoll);
onActivated(startRoll);
onBeforeUnmount(() => {
	if (frameA != null) window.cancelAnimationFrame(frameA);
	if (frameB != null) window.cancelAnimationFrame(frameB);
});
</script>

<style lang="scss" module>
.root {
	display: inline-flex;
	align-items: baseline;
	font-variant-numeric: tabular-nums;
}

.track {
	display: inline-flex;
	align-items: baseline;
}

.slot {
	display: inline-block;
	height: 1.15em;
	line-height: 1.15em;
	overflow: hidden;
	vertical-align: bottom;
}

.reel {
	display: flex;
	flex-direction: column;
	will-change: transform;
	transition: transform v-bind("props.duration + 'ms'") cubic-bezier(0.22, 1, 0.36, 1);
}

.digit {
	display: block;
	height: 1.15em;
	line-height: 1.15em;
	text-align: center;
}

.staticChar {
	display: inline-block;
	line-height: 1.15em;
}

.noAnimation .reel {
	transition: none;
}
</style>

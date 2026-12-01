<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<Transition :css="motionDuration > 0" :duration="{ enter: motionDuration, leave: 0 }" enterActiveClass="_modalMotion-enter-active" enterFromClass="_modalMotion-enter-from" appear>
<div v-if="items.length > 0" :class="$style.root">
	<button type="button" class="_button _modalMotionContent" :class="$style.button" @click="emit('click')">
		<i class="ti ti-arrow-up" aria-hidden="true"></i>
		<span aria-live="polite" aria-atomic="true">{{ formatLabel({ n: items.length }) }}</span>
		<span :class="$style.avatars" aria-hidden="true">
			<MkAvatar v-for="(item, index) in latestItems" :key="item.id" :user="item.user" imageOnly :class="$style.avatar" :style="{ zIndex: 3 - index }"/>
		</span>
	</button>
</div>
</Transition>
</template>

<script lang="ts" setup>
import { computed } from 'vue';
import type { entities } from 'misskey-js';
import { useModalMotion } from '@/composables/use-modal-motion.js';

const props = defineProps<{
	items: readonly { id: string; user: entities.UserLite }[];
	formatLabel: (params: { n: number }) => string;
}>();
const emit = defineEmits<{ (ev: 'click'): void }>();
const motionDuration = useModalMotion();
const latestItems = computed(() => props.items.toSorted((left, right) => left.id < right.id ? 1 : left.id > right.id ? -1 : 0).slice(0, 3));
</script>

<style lang="scss" module>
.root {
	--gapFill: 0.5px;
	position: sticky;
	top: calc(var(--MI-stickyTop, 0px) - var(--gapFill));
	z-index: 1000;
	height: 0;
	pointer-events: none;
}

.button {
	position: relative;
	top: calc(10px + var(--gapFill));
	pointer-events: auto;
	display: flex;
	align-items: center;
	justify-content: center;
	gap: 8px;
	padding: 6px 12px;
	border-radius: 999px;
	width: max-content;
	margin: auto;
	background: var(--MI_THEME-accent);
	color: var(--MI_THEME-fgOnAccent);
	font-size: 90%;

	&:hover {
		background: hsl(from var(--MI_THEME-accent) h s calc(l + 5));
	}

	&:active {
		background: hsl(from var(--MI_THEME-accent) h s calc(l - 5));
	}
}

.root:global(._modalMotion-enter-from) > .button {
	transform: scale(1.02);
}

.avatars {
	display: flex;
	align-items: center;
	flex: none;
	pointer-events: none;
}

.avatar {
	width: 22px;
	height: 22px;
	overflow: hidden;

	& + & {
		margin-inline-start: -7px;
	}
}

</style>

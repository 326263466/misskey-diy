<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<Teleport :to="fullscreenTarget ?? 'body'">
<Transition
	:enterActiveClass="prefer.s.animation ? $style.enterActive : ''"
	:enterFromClass="prefer.s.animation ? $style.enterFrom : ''"
	:leaveActiveClass="prefer.s.animation ? $style.leaveActive : ''"
	:leaveToClass="prefer.s.animation ? $style.leaveTo : ''"
	:css="prefer.s.animation"
	appear
	@afterLeave="emit('closed')"
>
	<div
		v-show="showing"
		ref="container"
		data-toast-host
		:data-admin-presentation="adminPresentation || undefined"
		:class="[$style.root, $style[status], { _adminTheme: adminPresentation }]"
		:style="{ zIndex: toastZIndex }"
		:role="status === 'error' ? 'alert' : 'status'"
		aria-atomic="true"
		@mouseenter="clearTimer"
		@mouseleave="startTimer"
	>
		<span :class="$style.icon" aria-hidden="true">
			<MkSystemIcon :type="systemIconType" :class="$style.iconInner"/>
		</span>
		<div class="_selectable" :class="$style.message">{{ message }}</div>
	</div>
</Transition>
</Teleport>
</template>

<script lang="ts" setup>
import { useAdminPresentation } from '@/admin/context.js';
import { computed, nextTick, onBeforeUnmount, onMounted, ref, useTemplateRef } from 'vue';
import MkSystemIcon from '@/components/global/MkSystemIcon.vue';
import { toastZIndex } from '@/os.js';
import { prefer } from '@/preferences.js';

const props = withDefaults(defineProps<{
	message: string;
	status?: 'info' | 'success' | 'warning' | 'error';
}>(), {
	status: 'info',
});

const adminPresentation = useAdminPresentation();
const emit = defineEmits<{
	(ev: 'closed'): void;
}>();

const systemIconType = computed(() => {
	switch (props.status) {
		case 'success': return 'success' as const;
		case 'warning': return 'warn' as const;
		case 'error': return 'error' as const;
		default: return 'info' as const;
	}
});

const fullscreenTarget = ref(window.document.fullscreenElement);
const container = useTemplateRef('container');
const showing = ref(true);
let timeout: number | undefined;

function clearTimer(): void {
	window.clearTimeout(timeout);
	timeout = undefined;
}

function startTimer(): void {
	clearTimer();
	if (!showing.value || !container.value || container.value.matches(':hover')) return;
	timeout = window.setTimeout(() => {
		showing.value = false;
		clearTimer();
	}, 2000);
}

function onFullscreenChange(): void {
	fullscreenTarget.value = window.document.fullscreenElement;
	nextTick(startTimer);
}

onMounted(() => {
	window.document.addEventListener('fullscreenchange', onFullscreenChange);
	startTimer();
});

onBeforeUnmount(() => {
	clearTimer();
	window.document.removeEventListener('fullscreenchange', onFullscreenChange);
});
</script>

<style lang="scss" module>
.enterActive,
.leaveActive {
	transition: opacity 150ms ease;
}

.enterFrom,
.leaveTo {
	opacity: 0;
}

@media (prefers-reduced-motion: reduce) {
	.enterActive,
	.leaveActive {
		transition: none;
	}
}

.root {
	position: fixed;
	top: calc(16px + env(safe-area-inset-top, 0px));
	left: 50%;
	transform: translateX(-50%);
	display: flex;
	align-items: center;
	justify-content: center;
	gap: 8px;
	padding: 10px 16px;
	width: max-content;
	max-width: calc(100% - 32px - env(safe-area-inset-left) - env(safe-area-inset-right));
	box-sizing: border-box;
	text-align: center;
	color: var(--MI_THEME-fg);
	background: var(--MI_THEME-panel);
	border-radius: var(--MI-radius);
	box-shadow: 0 4px 16px var(--MI_THEME-shadow);
	pointer-events: auto;
}

.info {
	background: color-mix(in srgb, var(--MI_THEME-link) 12%, var(--MI_THEME-panel));
}

.success {
	background: color-mix(in srgb, var(--MI_THEME-success) 14%, var(--MI_THEME-panel));
}

.warning {
	background: color-mix(in srgb, var(--MI_THEME-warn) 16%, var(--MI_THEME-panel));
}

.error {
	background: color-mix(in srgb, var(--MI_THEME-error) 14%, var(--MI_THEME-panel));
}

.icon {
	display: block;
	flex-shrink: 0;
	width: 24px;
}

.iconInner {
	display: block;
	width: 100%;
}

.message {
	flex: 0 1 auto;
	min-width: 0;
	font-weight: 500;
	line-height: 1.5;
	white-space: normal;
}
</style>

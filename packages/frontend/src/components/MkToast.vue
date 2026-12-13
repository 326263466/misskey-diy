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
		:title="displayMessage"
		:role="status === 'error' ? 'alert' : 'status'"
		aria-atomic="true"
		@mouseenter="pauseTimer"
		@mouseleave="resumeTimer"
	>
		<span :class="$style.icon" aria-hidden="true">
			<i :class="['ti', iconClass]"></i>
		</span>
		<div class="_selectable" :class="$style.message">{{ displayMessage }}</div>
	</div>
</Transition>
</Teleport>
</template>

<script lang="ts" setup>
import { useAdminPresentation } from '@/admin/context.js';
import { computed, nextTick, onBeforeUnmount, onMounted, ref, useTemplateRef } from 'vue';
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

const iconClass = computed(() => {
	switch (props.status) {
		case 'success': return 'ti-check' as const;
		case 'warning': return 'ti-alert-triangle' as const;
		case 'error': return 'ti-x' as const;
		default: return 'ti-info-circle' as const;
	}
});
const displayMessage = computed(() => props.message.replace(/\s*\r?\n+\s*/g, ' · ').trim());

const fullscreenTarget = ref(window.document.fullscreenElement);
const container = useTemplateRef('container');
const showing = ref(true);
let timeout: number | undefined;
let remaining = props.status === 'error' || props.status === 'warning' ? 3200 : 2200;
let startedAt = 0;

function clearTimer(): void {
	window.clearTimeout(timeout);
	timeout = undefined;
}

function pauseTimer(): void {
	if (timeout == null) return;
	remaining = Math.max(400, remaining - (performance.now() - startedAt));
	clearTimer();
}

function resumeTimer(): void {
	if (!showing.value || timeout != null || !container.value || container.value.matches(':hover')) return;
	startedAt = performance.now();
	timeout = window.setTimeout(() => {
		showing.value = false;
		clearTimer();
	}, remaining);
}

function onFullscreenChange(): void {
	fullscreenTarget.value = window.document.fullscreenElement;
	nextTick(resumeTimer);
}

onMounted(() => {
	window.document.addEventListener('fullscreenchange', onFullscreenChange);
	resumeTimer();
});

onBeforeUnmount(() => {
	clearTimer();
	window.document.removeEventListener('fullscreenchange', onFullscreenChange);
});
</script>

<style lang="scss" module>
.enterActive {
	transition: opacity 220ms cubic-bezier(0.16, 1, 0.3, 1), transform 220ms cubic-bezier(0.16, 1, 0.3, 1);
}

.leaveActive {
	transition: opacity 150ms ease, transform 150ms ease;
}

.enterFrom {
	opacity: 0;
	transform: translate3d(-50%, -14px, 0) scale(.95);
}

.leaveTo {
	opacity: 0;
	transform: translate3d(-50%, -6px, 0) scale(.97);
}

@media (prefers-reduced-motion: reduce) {
	.enterActive,
	.leaveActive {
		transition: none;
	}
}

.root {
	--toast-tone: var(--MI_THEME-link, var(--MI_THEME-accent));

	position: fixed;
	top: calc(20px + env(safe-area-inset-top, 0px));
	left: 50%;
	transform: translate3d(-50%, 0, 0);
	display: inline-flex;
	align-items: center;
	flex-wrap: nowrap;
	gap: 9px;
	height: 40px;
	padding: 0 16px 0 9px;
	width: max-content;
	max-width: min(560px, calc(100vw - 28px - env(safe-area-inset-left, 0px) - env(safe-area-inset-right, 0px)));
	box-sizing: border-box;
	color: var(--MI_THEME-fg);
	background: color-mix(in srgb, var(--MI_THEME-panel) 92%, transparent);
	backdrop-filter: blur(18px) saturate(1.35);
	border: 1px solid color-mix(in srgb, var(--toast-tone) 20%, color-mix(in srgb, var(--MI_THEME-fg) 9%, transparent));
	border-radius: 999px;
	box-shadow:
		0 14px 34px -10px color-mix(in srgb, var(--MI_THEME-shadow) 42%, transparent),
		0 4px 12px -3px color-mix(in srgb, var(--MI_THEME-shadow) 20%, transparent),
		inset 0 1px 0 color-mix(in srgb, var(--MI_THEME-panel) 65%, transparent);
	pointer-events: auto;
}

.info {
	--toast-tone: var(--MI_THEME-link, var(--MI_THEME-accent));
}

.success {
	--toast-tone: var(--MI_THEME-success, var(--MI_THEME-accent));
}

.warning {
	--toast-tone: var(--MI_THEME-warn);
}

.error {
	--toast-tone: var(--MI_THEME-error);
}

.icon {
	display: grid;
	place-items: center;
	flex-shrink: 0;
	width: 22px;
	height: 22px;
	border-radius: 50%;
	background: var(--toast-tone);
	box-shadow: 0 2px 6px color-mix(in srgb, var(--toast-tone) 36%, transparent);
	color: var(--MI_THEME-fgOnAccent);
	font-size: 13px;
	line-height: 1;
}

.message {
	flex: 1 1 auto;
	min-width: 0;
	font-size: 13.5px;
	font-weight: 550;
	line-height: 22px;
	white-space: nowrap;
	overflow: hidden;
	text-overflow: ellipsis;
}
</style>

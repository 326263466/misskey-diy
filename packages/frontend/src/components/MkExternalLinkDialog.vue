<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<MkModal ref="modal" preferType="dialog" zPriority="high" :instant="skipCloseMotion" :class="[$style.modal, { [$style.blur]: prefer.r.useBlurEffectForModal.value }]" :returnFocusTo="returnFocusTo" @click="cancel" @esc="cancel" @closed="emit('closed')">
	<div class="_dialogSurface" :class="$style.root" role="dialog" aria-modal="true" :aria-labelledby="titleId" :aria-describedby="descriptionId">
		<h2 :id="titleId" :class="$style.title">{{ i18n.ts._externalLink.title }}</h2>
		<section :class="$style.destination" class="_selectable" dir="ltr">
			<div :class="$style.destinationHead">
				<i class="ti ti-world" :class="$style.destinationIcon" aria-hidden="true"></i>
				<strong :class="$style.linkTitle" :title="displayTitle">{{ displayTitle }}</strong>
			</div>
			<p :class="$style.url" :title="url">{{ url }}</p>
		</section>
		<p :id="descriptionId" :class="$style.description">{{ i18n.ts._externalLink.description }}</p>
		<div :class="$style.actions">
			<MkButton type="a" :href="url" target="_blank" rel="nofollow noopener noreferrer" :class="$style.action" @click="scheduleCloseAfterNavigation" @auxclick.middle="scheduleCloseAfterNavigation">{{ i18n.ts._externalLink.continue }}<i class="ti ti-external-link" :class="$style.newTab" aria-hidden="true"></i></MkButton>
			<MkButton primary autofocus :class="$style.action" @click="cancel">{{ i18n.ts._externalLink.stay }}</MkButton>
		</div>
	</div>
</MkModal>
</template>

<script lang="ts" setup>
import { computed, onBeforeUnmount, ref, useId, useTemplateRef } from 'vue';
import { i18n } from '@/i18n.js';
import { prefer } from '@/preferences.js';
import MkModal from '@/components/MkModal.vue';
import MkButton from '@/components/MkButton.vue';

const props = defineProps<{
	url: string;
	linkTitle?: string;
	returnFocusTo?: HTMLElement;
}>();

const emit = defineEmits<{
	(ev: 'closed'): void;
}>();

const modal = useTemplateRef('modal');
const skipCloseMotion = ref(false);
let closeTimer: number | undefined;
const titleId = useId();
const descriptionId = useId();
const host = computed(() => new URL(props.url).host);
const displayTitle = computed(() => props.linkTitle?.trim() || host.value);

function cancel(): void {
	modal.value?.close();
}

function clearPendingClose(): void {
	window.clearTimeout(closeTimer);
	closeTimer = undefined;
	window.document.removeEventListener('visibilitychange', closeAfterNavigation);
}

function closeAfterNavigation(): void {
	clearPendingClose();
	skipCloseMotion.value = true;
	modal.value?.close();
}

function scheduleCloseAfterNavigation(event: MouseEvent): void {
	if (event.defaultPrevented || closeTimer != null) return;
	window.document.addEventListener('visibilitychange', closeAfterNavigation);
	closeTimer = window.setTimeout(closeAfterNavigation, 0);
}

onBeforeUnmount(clearPendingClose);
</script>

<style lang="scss" module>
@use '@/styles/dialog.scss' as dialog;

.modal {
	--MI-modalBg: var(--MI_THEME-modalBg);
	--MI-modalBgFilter: none;

	&.blur { --MI-modalBgFilter: blur(4px); }
}

.root {
	@include dialog.surface;
	position: relative;
	width: 440px;
	max-width: calc(100vw - 32px);
	box-sizing: border-box;
	padding: 20px;
	color: var(--MI_THEME-fg);
	overflow: hidden;
}

.title {
	margin: 0;
	color: var(--MI_THEME-fg);
	font-size: 1.12em;
	font-weight: 700;
	line-height: 1.4;
}

// 标题最多显示一行，地址最多显示两行；悬停仍可核对完整内容。
.destination {
	margin-top: 14px;
	padding: 12px 14px;
	overflow-wrap: anywhere;
	unicode-bidi: isolate;
	background: color-mix(in srgb, var(--MI_THEME-fg) 3.5%, transparent);
	border-radius: 10px;
}

.destinationHead {
	display: flex;
	align-items: center;
	gap: 6px;
	min-width: 0;
}

.destinationIcon {
	flex: none;
	color: var(--MI_THEME-fgTransparentWeak);
	font-size: 15px;
	line-height: 1;
}

.linkTitle {
	display: block;
	min-width: 0;
	overflow: hidden;
	text-overflow: ellipsis;
	white-space: nowrap;
	color: var(--MI_THEME-fg);
	font-size: 0.95em;
	font-weight: 600;
	line-height: 1.45;
}

.url {
	display: -webkit-box;
	-webkit-box-orient: vertical;
	-webkit-line-clamp: 2;
	margin: 5px 0 0;
	overflow: hidden;
	text-overflow: ellipsis;
	color: var(--MI_THEME-fgTransparentWeak);
	font-size: 0.82em;
	line-height: 1.5;
}

.description {
	margin: 12px 0 0;
	color: var(--MI_THEME-fgTransparentWeak);
	font-size: 0.88em;
	line-height: 1.55;
}

// 主按钮放在最右侧，默认焦点仍在“留在本站”。
.actions {
	@include dialog.actions;
	margin-top: 18px;

	> .action {
		min-height: 40px;
	}
}

.newTab {
	margin-left: 4px;
}

@media (max-width: 480px) {
	.root {
		padding: 16px;
	}
}
</style>

<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<MkModal ref="modal" :admin="adminSurface" preferType="dialog" :instant="instant" :zPriority="zPriority" :returnFocusTo="returnFocusTo" :closeOnBackdrop="closeOnBackdrop" :useHistory="useHistory" @click="onBgClick" @opening="emit('opening')" @opened="emit('opened')" @closed="emit('closed')" @esc="onEsc">
	<div data-popup-boundary role="dialog" aria-modal="true" :aria-labelledby="titleId" :aria-describedby="ariaDescribedby" :aria-busy="loading || undefined" :class="[adminSurface ? '_adminDialogSurface' : '_dialogSurface', $style.root, { [$style.plainCanvas]: plainCanvas }]" :style="{ width: `${resolvedWidth}px` }">
		<div :class="$style.header">
			<span :id="titleId" :class="$style.title" data-testid="modal-window-title">
				<i v-if="headerIcon" :class="[$style.titleIcon, headerIcon]" aria-hidden="true"></i>
				<span :class="$style.titleLabel"><slot name="header"></slot></span>
			</span>
			<div v-if="withOkButton || $slots.headerActions" :class="$style.headerActions">
				<slot name="headerActions"></slot>
				<MkButton v-if="withOkButton" :class="$style.okButton" primary gradate small :disabled="okButtonDisabled" @click="emit('ok')">{{ okText ?? i18n.ts.apply }}</MkButton>
			</div>
			<MkCloseButton v-if="withCloseButton" :class="$style.headerButton" :disabled="closeButtonDisabled" data-testid="modal-window-close" @click="requestClose"/>
		</div>
		<div :class="$style.body">
			<slot></slot>
		</div>
		<div v-if="$slots.footer" :class="$style.footer">
			<slot name="footer"></slot>
		</div>
	</div>
</MkModal>
</template>

<script lang="ts" setup>
import { computed, ref, useId, useTemplateRef, getCurrentInstance, inject, provide } from 'vue';
import { useAdminPresentation } from '@/admin/context.js';
import MkModal from '@/components/MkModal.vue';
import MkButton from '@/components/MkButton.vue';
import MkCloseButton from '@/components/MkCloseButton.vue';
import { i18n } from '@/i18n';
import { DI } from '@/di.js';

const props = withDefaults(defineProps<{
	admin?: boolean;
	headerIcon?: string;
	instant?: boolean;
	withOkButton?: boolean;
	okText?: string;
	withCloseButton?: boolean;
	closeButtonDisabled?: boolean;
	zPriority?: 'veryLow' | 'low' | 'middle' | 'high';
	returnFocusTo?: HTMLElement | null;
	ariaDescribedby?: string;
	loading?: boolean;
	okButtonDisabled?: boolean;
	width?: number;

	/** 是否允许点击空白关闭，不影响 Esc 和关闭按钮。 */
	closeOnBackdrop?: boolean;
	useHistory?: boolean;
}>(), {
	admin: undefined,
	withOkButton: false,
	withCloseButton: true,
	closeButtonDisabled: false,
	zPriority: 'low',
	returnFocusTo: null,
	loading: false,
	okButtonDisabled: false,
	width: undefined,
	closeOnBackdrop: true,
	useHistory: true,
});

const emit = defineEmits<{
	(event: 'opening'): void;
	(event: 'opened'): void;
	(event: 'click'): void;
	(event: 'close'): void;
	(event: 'closed'): void;
	(event: 'ok'): void;
	(event: 'esc'): void;
}>();

const modal = useTemplateRef('modal');
const titleId = useId();
const closing = ref(false);
// 弹窗内的列表不复用页面分页底栏。
provide(DI.pagePaginationFooter, computed(() => null));
const instance = getCurrentInstance()!;
const plainCanvas = inject('pagePlainCanvas', false);

const adminSurface = useAdminPresentation(() => props.admin);
const resolvedWidth = computed(() => props.width ?? (adminSurface.value ? 520 : 400));

function close() {
	if (closing.value) return;
	closing.value = true;
	modal.value?.close();
}

function onBgClick() {
	if (instance.vnode.props?.onClick) emit('click');
	else requestClose();
}

function requestClose() {
	if (closing.value || props.closeButtonDisabled) return;
	if (instance.vnode.props?.onClose) emit('close');
	else close();
}

function onEsc() {
	if (instance.vnode.props?.onEsc) emit('esc');
	else requestClose();
}

defineExpose({
	close,
});
</script>

<style lang="scss" module>
@use '@/styles/window-header.scss' as window-header;
@use '@/styles/dialog.scss' as dialog;
@use '@/admin/styles/dialog.scss' as adminDialog;

.root {
	@include dialog.surface;
	position: relative;
	box-sizing: border-box;
	max-width: 100%;
	max-height: min(640px, 100%);
	display: grid;
	grid-template-columns: minmax(0, 1fr);
	grid-template-rows: auto minmax(0, 1fr) auto;
	flex-shrink: 0;
	overflow-wrap: break-word;
	overflow: clip;

	--MI_THEME-headerHeight: 46px;
	--MI_THEME-headerHeightNarrow: 40px;

	&.plainCanvas {
		--MI-formLabelFontSize: 1em;
		--MI-formCaptionFontSize: 0.9em;
	}
}

.header {
	position: relative;
	display: flex;
	align-items: center;
	min-height: var(--MI_THEME-headerHeight);
	border-bottom: var(--MI-divider);
	background: transparent;
	color: var(--MI_THEME-fg);
	-webkit-backdrop-filter: var(--MI-blur, blur(15px));
	backdrop-filter: var(--MI-blur, blur(15px));

	@media (max-width: 500px) {
		min-height: var(--MI_THEME-headerHeightNarrow);
	}
}

.headerButton {
	@include window-header.control;
	height: var(--MI_THEME-headerHeight);
	width: var(--MI_THEME-headerHeight);

	@media (max-width: 500px) {
		height: var(--MI_THEME-headerHeightNarrow);
		width: var(--MI_THEME-headerHeightNarrow);
	}
}

.title {
	@include window-header.title;
	flex: 1;
	padding-left: var(--MI-cardPadding);
	font-weight: bold;
	overflow: hidden;
	pointer-events: none;
}

.titleIcon {
	@include window-header.icon;
}

.titleLabel {
	@include window-header.label;
}

.headerActions {
	display: flex;
	align-items: center;
	gap: 4px;
	flex-shrink: 0;
	padding: 0 8px;
}

.okButton {
	min-width: 0 !important;
	padding-inline: 1.25em !important;
}

.body {
	min-height: 0;
	overflow: auto;
	overscroll-behavior: contain;
	background: transparent;
	container-type: inline-size;
}

// 横屏或大幅放大时，标题和按钮可能占满窗口，此时让整个弹窗一起滚动。
@media (max-height: 24em) {
	.root { display: block; overflow: auto; overscroll-behavior: contain; }
	.body { overflow: visible; }
}

.footer {
	padding: var(--MI-cardPadding, 18px);
	overflow: clip;
	background: color-mix(in srgb, var(--MI_THEME-panel) 45%, transparent);
	border-top: 0;
}
.root:global(._adminDialogSurface) {
	@include adminDialog.surface;
	--MI_THEME-headerHeight: 44px;
	--MI_THEME-headerHeightNarrow: 40px;
	--MI-cardPadding: 16px;
	min-width: 0;
	max-height: min(82vh, 720px);
	box-sizing: border-box;

	.header {
		@include adminDialog.header;
	}
	.title {
		@include adminDialog.title;
	}
	.titleIcon { display: none; }
	.headerButton {
		@include adminDialog.closeButton;
	}
	.body {
		@include adminDialog.body;
	}
	.footer {
		@include adminDialog.footer;
	}
}
</style>

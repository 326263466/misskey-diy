<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<MkModal ref="modal" v-slot="{ type }" :admin="adminSurface" :preferType="asDrawer ? 'drawer' : 'dialog'" :zPriority="zPriority" :returnFocusTo="returnFocusTo" :closeOnBackdrop="closeOnBackdrop" @click="onBgClick" @opening="emit('opening')" @opened="emit('opened')" @closed="emit('closed')" @esc="onEsc">
	<div data-popup-boundary role="dialog" aria-modal="true" :aria-labelledby="titleId" :aria-describedby="ariaDescribedby" :aria-busy="loading || undefined" :class="[adminSurface ? '_adminDialogSurface' : '_dialogSurface', $style.root, { [$style.plainCanvas]: plainCanvas }, type === 'drawer' ? $style.asDrawer : null, autoHeight ? $style.autoHeight : null]" :style="type === 'drawer' ? undefined : rootStyle">
		<div :class="[$style.header, { [$style.closeButtonRight]: closeButtonRight || adminSurface }]">
			<MkCloseButton v-if="withCloseButton" :class="$style.headerButton" :disabled="closeButtonDisabled" data-testid="modal-window-close" @click="requestClose"/>
			<span :id="titleId" :class="$style.title" data-testid="modal-window-title">
				<i v-if="headerIcon" :class="[$style.titleIcon, headerIcon]" aria-hidden="true"></i>
				<span :class="$style.titleLabel"><slot name="header"></slot></span>
			</span>
			<div v-if="withOkButton || $slots.headerActions" :class="[$style.headerActions, { [$style.customHeaderActions]: $slots.headerActions != null }]">
				<slot name="headerActions"></slot>
				<MkButton v-if="withOkButton" :class="$style.okButton" primary gradate small :disabled="okButtonDisabled" @click="emit('ok')">{{ okText ?? i18n.ts.apply }}</MkButton>
			</div>
		</div>
		<div v-if="loading" :class="$style.loading"><MkLoading/></div>
		<div :class="[$style.body, { [$style.loadingContent]: loading }]" :inert="loading" :aria-hidden="loading || undefined">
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
import { deviceKind } from '@/utility/device-kind.js';
import { DI } from '@/di.js';

const props = withDefaults(defineProps<{
	admin?: boolean;
	headerIcon?: string;
	withOkButton?: boolean;
	okText?: string;
	withCloseButton?: boolean;
	closeButtonRight?: boolean;
	closeButtonDisabled?: boolean;
	zPriority?: 'veryLow' | 'low' | 'middle' | 'high';
	returnFocusTo?: HTMLElement | null;
	ariaDescribedby?: string;
	loading?: boolean;
	okButtonDisabled?: boolean;
	width?: number;
	height?: number;

	/** 高さを内容に合わせ、`height` を上限としてのみ使う */
	autoHeight?: boolean;

	/** 是否允许点击空白关闭，不影响 Esc 和关闭按钮。 */
	closeOnBackdrop?: boolean;
}>(), {
	admin: undefined,
	withOkButton: false,
	withCloseButton: true,
	closeButtonRight: false,
	closeButtonDisabled: false,
	zPriority: 'low',
	returnFocusTo: null,
	loading: false,
	okButtonDisabled: false,
	width: 400,
	height: 500,
	autoHeight: false,
	closeOnBackdrop: true,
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
const asDrawer = computed(() => !adminSurface.value && deviceKind === 'smartphone');

const rootStyle = computed(() => ({
	width: `${props.width}px`,
	...(props.autoHeight ? { maxHeight: `min(${props.height}px, 100%)` } : { height: `min(${props.height}px, 100%)` }),
}));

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
	flex-shrink: 0;
	margin: auto;
	overflow: hidden;
	display: flex;
	flex-direction: column;
	contain: content;

	--MI_THEME-headerHeight: 46px;
	--MI_THEME-headerHeightNarrow: 40px;

	&.plainCanvas {
		--MI-formLabelFontSize: 1em;
		--MI-formCaptionFontSize: 0.9em;
	}

	&.asDrawer {
		width: 100%;
		height: calc(100dvh - 30px);
		border-bottom-left-radius: 0;
		border-bottom-right-radius: 0;

		&.autoHeight {
			height: auto;
			max-height: calc(100dvh - 30px);
		}

		.body {
			padding-bottom: env(safe-area-inset-bottom, 0px);
		}

		&:has(> .footer) {
			> .body { padding-bottom: 0; }
		}

		.footer {
			padding-bottom: max(var(--MI-cardPadding, 18px), env(safe-area-inset-bottom, 0px));
		}
	}
}

.loading {
	position: absolute;
	inset: 0;
	display: flex;
	align-items: center;
	justify-content: center;
	padding-top: var(--MI_THEME-headerHeight);
	pointer-events: none;
}

.loadingContent { visibility: hidden; }

.header {
	position: relative;
	display: flex;
	align-items: center;
	flex-shrink: 0;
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

.customHeaderActions {
	@media (max-width: 500px) {
		padding: 0 8px;
	}

	@media (max-width: 360px) {
		padding: 0 4px;
	}
}

.headerButton + .title {
	padding-left: 0;
}

.closeButtonRight {
	.headerButton {
		order: 1;
	}

	.title {
		padding-left: var(--MI-cardPadding);
	}
}

.body {
	flex: 1;
	overflow: auto;
	background: transparent;
	container-type: size;
}

// 内容に合わせて縮むモード。flex-basis: 0 と size containment はどちらも
// 高さを内容から切り離してしまうため、この2つだけ打ち消す
.autoHeight .body {
	flex: 0 1 auto;
	container-type: inline-size;
}

.footer {
	flex-shrink: 0;
	padding: var(--MI-cardPadding, 18px);
	overflow: clip;
	background: color-mix(in srgb, var(--MI_THEME-panel) 45%, transparent);
	border-top: 0;
}
.root:global(._adminDialogSurface) {
	@include adminDialog.surface;
	max-width: 100%;
	min-width: 0;
	box-sizing: border-box;

	.header {
		padding: 8px 12px 8px 20px;
		border-bottom: var(--MI-divider);
		-webkit-backdrop-filter: none;
		backdrop-filter: none;
	}
	.title { padding: 0; font-size: 1.125rem; font-weight: 600; }
	.headerButton { height: 32px; width: 32px; }
	.body { min-height: 0; }
	.footer {
		padding: 12px 20px;
		border-top: var(--MI-divider);
		background: var(--MI_THEME-panel);
	}
}
</style>

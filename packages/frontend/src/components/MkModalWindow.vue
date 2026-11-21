<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<MkModal ref="modal" v-slot="{ type }" :preferType="deviceKind === 'smartphone' ? 'drawer' : 'dialog'" :closeOnBackdrop="closeOnBackdrop" @click="onBgClick" @closed="emit('closed')" @esc="onEsc">
	<div ref="rootEl" data-popup-boundary class="_dialogSurface" :class="[$style.root, { [$style.plainCanvas]: plainCanvas }, type === 'drawer' ? $style.asDrawer : null, autoHeight ? $style.autoHeight : null]" :style="type === 'drawer' ? undefined : rootStyle">
		<div :class="[$style.header, { [$style.closeButtonRight]: closeButtonRight }]">
			<button v-if="withCloseButton" :class="$style.headerButton" class="_button" :aria-label="i18n.ts.close" data-testid="modal-window-close" @click="requestClose"><i class="ti ti-x" aria-hidden="true"></i></button>
			<span :class="$style.title" data-testid="modal-window-title">
				<i v-if="headerIcon" :class="[$style.titleIcon, headerIcon]" aria-hidden="true"></i>
				<span :class="$style.titleLabel"><slot name="header"></slot></span>
			</span>
			<div v-if="withOkButton || $slots.headerActions" :class="[$style.headerActions, { [$style.customHeaderActions]: $slots.headerActions != null }]">
				<slot name="headerActions"></slot>
				<MkButton v-if="withOkButton" :class="$style.okButton" primary gradate small :disabled="okButtonDisabled" @click="emit('ok')">{{ i18n.ts.done }}</MkButton>
			</div>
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
import { computed, useTemplateRef, getCurrentInstance, inject, provide } from 'vue';
import MkModal from '@/components/MkModal.vue';
import MkButton from '@/components/MkButton.vue';
import { i18n } from '@/i18n';
import { deviceKind } from '@/utility/device-kind.js';
import { DI } from '@/di.js';

const props = withDefaults(defineProps<{
	headerIcon?: string;
	withOkButton?: boolean;
	withCloseButton?: boolean;
	closeButtonRight?: boolean;
	okButtonDisabled?: boolean;
	width?: number;
	height?: number;

	/** 高さを内容に合わせ、`height` を上限としてのみ使う */
	autoHeight?: boolean;

	/** 是否允许点击空白关闭，不影响 Esc 和关闭按钮。 */
	closeOnBackdrop?: boolean;
}>(), {
	withOkButton: false,
	withCloseButton: true,
	closeButtonRight: false,
	okButtonDisabled: false,
	width: 400,
	height: 500,
	autoHeight: false,
	closeOnBackdrop: true,
});

const emit = defineEmits<{
	(event: 'click'): void;
	(event: 'close'): void;
	(event: 'closed'): void;
	(event: 'ok'): void;
	(event: 'esc'): void;
}>();

const modal = useTemplateRef('modal');
// 弹窗内的列表不复用页面分页底栏。
provide(DI.pagePaginationFooter, computed(() => null));
const instance = getCurrentInstance()!;
const plainCanvas = inject('pagePlainCanvas', false);

const rootStyle = computed(() => ({
	width: `${props.width}px`,
	...(props.autoHeight ? { maxHeight: `min(${props.height}px, 100%)` } : { height: `min(${props.height}px, 100%)` }),
}));

function close() {
	modal.value?.close();
}

function onBgClick() {
	if (instance.vnode.props?.onClick) emit('click');
	else requestClose();
}

function requestClose() {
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

.root {
	@include dialog.surface;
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
		height: calc(100dvh - 30px);
		border-radius: 0;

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

.header {
	position: relative;
	display: flex;
	align-items: center;
	flex-shrink: 0;
	min-height: var(--MI_THEME-headerHeight);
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
</style>

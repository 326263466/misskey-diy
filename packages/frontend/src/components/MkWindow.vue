<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<Transition
	name="_modalMotion" :css="motionDuration > 0" :duration="motionDuration"
	appear
	@afterLeave="emit('closed')"
>
	<div v-if="showing" ref="rootEl" :data-admin-presentation="adminPresentation || undefined" :class="[$style.root, { _adminTheme: adminPresentation, [$style.maximized]: maximized, [$style.modal]: modal }]" :role="modal ? 'dialog' : undefined" :aria-modal="modal ? true : undefined" :aria-labelledby="modal ? titleId : undefined" :tabindex="modal ? -1 : undefined">
		<div v-show="modal" class="_modalBg" :class="$style.backdrop" data-testid="window-backdrop" @click="onBackdropClick" @contextmenu.prevent.stop></div>
		<div :class="[$style.body, { _dialogSurface: modal }]" class="_shadow _modalMotionContent" data-popup-boundary @pointerdown="onBodyPointerDown">
			<div ref="headerEl" :class="[$style.header, { [$style.mini]: mini }]" @contextmenu.prevent.stop="onContextmenu">
				<span :class="$style.headerLeft">
					<template v-if="!minimized">
						<button v-for="button in buttonsLeft" v-tooltip="button.title" class="_button" :class="[$style.headerButton, { [$style.highlighted]: button.highlighted }]" :aria-label="button.title" @click="button.onClick"><i :class="button.icon"></i></button>
					</template>
				</span>
				<span :id="titleId" :class="$style.headerTitle" data-testid="window-title" @pointerdown.prevent="onHeaderPointerdown">
					<i v-if="headerIcon" :class="[$style.titleIcon, headerIcon]" aria-hidden="true"></i>
					<span :class="$style.titleLabel"><slot name="header"></slot></span>
				</span>
				<span :class="$style.headerRight">
					<template v-if="!minimized">
						<button v-for="button in buttonsRight" v-tooltip="button.title" class="_button" :class="[$style.headerButton, { [$style.highlighted]: button.highlighted }]" :aria-label="button.title" @click="button.onClick"><i :class="button.icon"></i></button>
					</template>
					<button v-if="canResize && !modal && minimized" v-tooltip="i18n.ts.windowRestore" class="_button" :class="$style.headerButton" :aria-label="i18n.ts.windowRestore" @click="unMinimize()"><i class="ti ti-maximize"></i></button>
					<button v-else-if="canResize && !modal && !maximized" v-tooltip="i18n.ts.windowMinimize" class="_button" :class="$style.headerButton" :aria-label="i18n.ts.windowMinimize" @click="minimize()"><i class="ti ti-minimize"></i></button>
					<button v-if="canResize && !modal && maximized" v-tooltip="i18n.ts.windowRestore" class="_button" :class="$style.headerButton" :aria-label="i18n.ts.windowRestore" @click="unMaximize()"><i class="ti ti-picture-in-picture"></i></button>
					<button v-else-if="canResize && !modal && !maximized && !minimized" v-tooltip="i18n.ts.windowMaximize" class="_button" :class="$style.headerButton" :aria-label="i18n.ts.windowMaximize" @click="maximize()"><i class="ti ti-rectangle"></i></button>
					<MkCloseButton v-if="closeButton" v-tooltip="i18n.ts.close" :class="$style.headerButton" @click="close()"/>
				</span>
			</div>
			<div :class="$style.content">
				<slot></slot>
			</div>
		</div>
		<template v-if="canResize && !modal && !minimized">
			<div :class="$style.handleTop" @pointerdown.prevent="onTopHandlePointerdown"></div>
			<div :class="$style.handleRight" @pointerdown.prevent="onRightHandlePointerdown"></div>
			<div :class="$style.handleBottom" @pointerdown.prevent="onBottomHandlePointerdown"></div>
			<div :class="$style.handleLeft" @pointerdown.prevent="onLeftHandlePointerdown"></div>
			<div :class="$style.handleTopLeft" @pointerdown.prevent="onTopLeftHandlePointerdown"></div>
			<div :class="$style.handleTopRight" @pointerdown.prevent="onTopRightHandlePointerdown"></div>
			<div :class="$style.handleBottomRight" @pointerdown.prevent="onBottomRightHandlePointerdown"></div>
			<div :class="$style.handleBottomLeft" @pointerdown.prevent="onBottomLeftHandlePointerdown"></div>
		</template>
	</div>
</Transition>
</template>

<script lang="ts" setup>
import { useAdminPresentation } from '@/admin/context.js';
import MkCloseButton from '@/components/MkCloseButton.vue';
import { onBeforeUnmount, onMounted, provide, useId, useTemplateRef, ref, watch } from 'vue';
import { useModalMotion } from '@/composables/use-modal-motion.js';
import { usePopupDismissal } from '@/composables/use-popup-dismissal.js';
import type { MenuItem } from '@/types/menu.js';
import { elementContains } from '@/utility/element-contains.js';
import { focusTrap } from '@/utility/focus-trap.js';
import * as os from '@/os.js';
import { i18n } from '@/i18n.js';

type WindowButton = {
	title: string;
	icon: string;
	onClick: () => void;
	highlighted?: boolean;
};

const motionDuration = useModalMotion();
const minHeight = 50;
const minWidth = 250;

function dragListen(fn: (ev: PointerEvent) => void) {
	window.addEventListener('pointermove', fn);
	const clear = () => {
		dragClear(fn);
	};
	window.addEventListener('pointerup', clear, { once: true });
	window.addEventListener('pointercancel', clear, { once: true });
	window.addEventListener('blur', clear, { once: true });
}

function dragClear(fn: (ev: PointerEvent) => void) {
	window.removeEventListener('pointermove', fn);
}

function capturePointer(evt: PointerEvent) {
	const target = evt.currentTarget;
	if (!(target instanceof HTMLElement)) return;
	if (!target.setPointerCapture) return;

	try {
		target.setPointerCapture(evt.pointerId);
	} catch {
		return;
	}

	const release = () => {
		if (target.hasPointerCapture(evt.pointerId)) {
			target.releasePointerCapture(evt.pointerId);
		}
	};

	window.addEventListener('pointerup', release, { once: true });
	window.addEventListener('pointercancel', release, { once: true });
}

const props = withDefaults(defineProps<{
	headerIcon?: string;
	initialWidth?: number | null;
	initialHeight?: number | null;
	/** 视口变化时，按内容比例缩放窗口，并为标题栏保留高度。 */
	contentAspectRatio?: number;
	/** 保留内容实例，以带遮罩的居中弹窗呈现。 */
	modal?: boolean;
	canResize?: boolean;
	closeButton?: boolean;
	/** 是否允许点击空白关闭，不影响 Esc 和关闭按钮。 */
	closeOnBackdrop?: boolean;
	mini?: boolean;
	front?: boolean;
	contextmenu?: MenuItem[] | null;
	buttonsLeft?: WindowButton[];
	buttonsRight?: WindowButton[];
}>(), {
	initialWidth: null,
	initialHeight: null,
	modal: false,
	canResize: false,
	closeButton: true,
	closeOnBackdrop: true,
	mini: false,
	front: false,
	contextmenu: null,
	buttonsLeft: () => [],
	buttonsRight: () => [],
});

const adminPresentation = useAdminPresentation();
const emit = defineEmits<{
	(ev: 'closed'): void;
}>();

const INITIAL_WINDOW_WIDTH_RATIO = 0.5;
const INITIAL_WINDOW_HEIGHT_RATIO = 0.75;
const INITIAL_WINDOW_WIDTH_MIN = 400; // スクリーンの最小幅に合わせるのはapplyTransormWidthの担当
const INITIAL_WINDOW_WIDTH_MAX = 1000; // 画面幅いっぱいに広がるのを防止するための最大幅
const INITIAL_WINDOW_HEIGHT_MIN = 500; // スクリーンの最小幅に合わせるのはapplyTransormHeightの担当

provide('inWindow', true);

const rootEl = useTemplateRef('rootEl');
const headerEl = useTemplateRef('headerEl');
const titleId = useId();
const showing = ref(true);
const focusTrapOptions = { zIndex: 0 };
let releaseFocusTrap: (() => void) | null = null;
let focusBeforeModal: HTMLElement | null = null;
let hasBeenDragged = false;
let beforeClickedAt = 0;
const maximized = ref(false);
const minimized = ref(false);
let unResizedTop = '';
let unResizedLeft = '';
let unResizedWidth = '';
let unResizedHeight = '';

function releaseModalFocus(restoreFocus = false) {
	if (!releaseFocusTrap) return;
	releaseFocusTrap();
	releaseFocusTrap = null;
	if (restoreFocus && focusBeforeModal?.isConnected) focusBeforeModal.focus({ preventScroll: true });
	focusBeforeModal = null;
}

function close() {
	releaseModalFocus(true);
	showing.value = false;
}

const { isTopmost } = usePopupDismissal({
	element: () => rootEl.value,
	isShowing: () => showing.value,
	onEscape: close,
	onClickOutside: () => {
		if (props.closeOnBackdrop) close();
	},
});

function onBackdropClick() {
	if (props.closeOnBackdrop && isTopmost()) close();
}

function onContextmenu(ev: PointerEvent) {
	if (props.contextmenu) {
		os.contextMenu(props.contextmenu, ev);
	}
}

// 最前面へ移動
function top() {
	if (rootEl.value) {
		focusTrapOptions.zIndex = os.claimZIndex(props.front ? 'middle' : 'low');
		rootEl.value.style.zIndex = String(focusTrapOptions.zIndex);
	}
}

function maximize() {
	if (rootEl.value == null) return;
	maximized.value = true;
	unResizedTop = rootEl.value.style.top;
	unResizedLeft = rootEl.value.style.left;
	unResizedWidth = rootEl.value.style.width;
	unResizedHeight = rootEl.value.style.height;
	rootEl.value.style.top = '0';
	rootEl.value.style.left = '0';
	rootEl.value.style.width = '100%';
	rootEl.value.style.height = '100%';
}

function unMaximize() {
	if (rootEl.value == null) return;
	maximized.value = false;
	rootEl.value.style.top = unResizedTop;
	rootEl.value.style.left = unResizedLeft;
	rootEl.value.style.width = unResizedWidth;
	rootEl.value.style.height = unResizedHeight;
	onBrowserResize();
}

function minimize() {
	if (rootEl.value == null) return;
	minimized.value = true;
	unResizedWidth = rootEl.value.style.width;
	unResizedHeight = rootEl.value.style.height;
	rootEl.value.style.width = minWidth + 'px';
	rootEl.value.style.height = props.mini ? '32px' : '39px';
}

function unMinimize() {
	if (rootEl.value == null) return;

	minimized.value = false;
	rootEl.value.style.width = unResizedWidth;
	rootEl.value.style.height = unResizedHeight;
	onBrowserResize();
}

function onBodyPointerDown() {
	top();
}

function onDblClick() {
	if (minimized.value) {
		unMinimize();
	} else {
		maximize();
	}
}

function getPositionX(event: PointerEvent) {
	return event.clientX;
}

function getPositionY(event: PointerEvent) {
	return event.clientY;
}

function onHeaderPointerdown(evt: PointerEvent) {
	capturePointer(evt);

	// 右クリックはコンテキストメニューを開こうとした可能性が高いため無視
	if ('button' in evt && evt.button === 2) return;

	let beforeMaximized = false;

	if (maximized.value) {
		beforeMaximized = true;
		unMaximize();
	}

	// ダブルクリック判定
	if (!props.modal && Date.now() - beforeClickedAt < 300) {
		beforeClickedAt = Date.now();
		onDblClick();
		return;
	}

	beforeClickedAt = props.modal ? 0 : Date.now();

	const main = rootEl.value;
	if (main == null) return;

	if (!elementContains(main, window.document.activeElement)) main.focus();

	const position = main.getBoundingClientRect();

	const clickX = getPositionX(evt);
	const clickY = getPositionY(evt);
	const moveBaseX = beforeMaximized ? parseInt(unResizedWidth, 10) / 2 : clickX - position.left; // TODO: parseIntやめる
	const moveBaseY = beforeMaximized ? 20 : clickY - position.top;
	const browserWidth = window.innerWidth;
	const browserHeight = window.innerHeight;
	const windowWidth = main.offsetWidth;
	const windowHeight = main.offsetHeight;

	function move(x: number, y: number) {
		let moveLeft = x - moveBaseX;
		let moveTop = y - moveBaseY;

		// 下はみ出し
		if (moveTop + windowHeight > browserHeight) moveTop = browserHeight - windowHeight;

		// 左はみ出し
		if (moveLeft < 0) moveLeft = 0;

		// 上はみ出し
		if (moveTop < 0) moveTop = 0;

		// 右はみ出し
		if (moveLeft + windowWidth > browserWidth) moveLeft = browserWidth - windowWidth;

		if (rootEl.value) {
			hasBeenDragged = true;
			rootEl.value.style.left = moveLeft + 'px';
			rootEl.value.style.top = moveTop + 'px';
		}
	}

	if (beforeMaximized) {
		move(clickX, clickY);
	}

	// 動かした時
	dragListen(me => {
		const x = getPositionX(me);
		const y = getPositionY(me);

		move(x, y);
	});
}

// 上ハンドル掴み時
function onTopHandlePointerdown(evt: PointerEvent) {
	capturePointer(evt);

	const main = rootEl.value;
	// どういうわけかnullになることがある
	if (main == null) return;

	const base = getPositionY(evt);
	const computedStyle = getComputedStyle(main, '');
	const height = parseInt(computedStyle.height, 10);
	const top = parseInt(computedStyle.top, 10);

	// 動かした時
	dragListen(me => {
		const move = getPositionY(me) - base;
		if (top + move > 0) {
			if (height + -move > minHeight) {
				applyTransformHeight(height + -move);
				applyTransformTop(top + move);
			} else { // 最小の高さより小さくなろうとした時
				applyTransformHeight(minHeight);
				applyTransformTop(top + (height - minHeight));
			}
		} else { // 上のはみ出し時
			applyTransformHeight(top + height);
			applyTransformTop(0);
		}
	});
}

// 右ハンドル掴み時
function onRightHandlePointerdown(evt: PointerEvent) {
	capturePointer(evt);

	const main = rootEl.value;
	if (main == null) return;

	const base = getPositionX(evt);
	const computedStyle = getComputedStyle(main, '');
	const width = parseInt(computedStyle.width, 10);
	const left = parseInt(computedStyle.left, 10);
	const browserWidth = window.innerWidth;

	// 動かした時
	dragListen(me => {
		const move = getPositionX(me) - base;
		if (left + width + move < browserWidth) {
			if (width + move > minWidth) {
				applyTransformWidth(width + move);
			} else { // 最小の幅より小さくなろうとした時
				applyTransformWidth(minWidth);
			}
		} else { // 右のはみ出し時
			applyTransformWidth(browserWidth - left);
		}
	});
}

// 下ハンドル掴み時
function onBottomHandlePointerdown(evt: PointerEvent) {
	capturePointer(evt);

	const main = rootEl.value;
	if (main == null) return;

	const base = getPositionY(evt);
	const computedStyle = getComputedStyle(main, '');
	const height = parseInt(computedStyle.height, 10);
	const top = parseInt(computedStyle.top, 10);
	const browserHeight = window.innerHeight;

	// 動かした時
	dragListen(me => {
		const move = getPositionY(me) - base;
		if (top + height + move < browserHeight) {
			if (height + move > minHeight) {
				applyTransformHeight(height + move);
			} else { // 最小の高さより小さくなろうとした時
				applyTransformHeight(minHeight);
			}
		} else { // 下のはみ出し時
			applyTransformHeight(browserHeight - top);
		}
	});
}

// 左ハンドル掴み時
function onLeftHandlePointerdown(evt: PointerEvent) {
	capturePointer(evt);

	const main = rootEl.value;
	if (main == null) return;

	const base = getPositionX(evt);
	const computedStyle = getComputedStyle(main, '');
	const width = parseInt(computedStyle.width, 10);
	const left = parseInt(computedStyle.left, 10);

	// 動かした時
	dragListen(me => {
		const move = getPositionX(me) - base;
		if (left + move > 0) {
			if (width + -move > minWidth) {
				applyTransformWidth(width + -move);
				applyTransformLeft(left + move);
			} else { // 最小の幅より小さくなろうとした時
				applyTransformWidth(minWidth);
				applyTransformLeft(left + (width - minWidth));
			}
		} else { // 左のはみ出し時
			applyTransformWidth(left + width);
			applyTransformLeft(0);
		}
	});
}

// 左上ハンドル掴み時
function onTopLeftHandlePointerdown(evt: PointerEvent) {
	onTopHandlePointerdown(evt);
	onLeftHandlePointerdown(evt);
}

// 右上ハンドル掴み時
function onTopRightHandlePointerdown(evt: PointerEvent) {
	onTopHandlePointerdown(evt);
	onRightHandlePointerdown(evt);
}

// 右下ハンドル掴み時
function onBottomRightHandlePointerdown(evt: PointerEvent) {
	onBottomHandlePointerdown(evt);
	onRightHandlePointerdown(evt);
}

// 左下ハンドル掴み時
function onBottomLeftHandlePointerdown(evt: PointerEvent) {
	onBottomHandlePointerdown(evt);
	onLeftHandlePointerdown(evt);
}

// 高さを適用
function applyTransformHeight(height: number) {
	if (height > window.innerHeight) height = window.innerHeight;
	if (rootEl.value) rootEl.value.style.height = height + 'px';
}

// 幅を適用
function applyTransformWidth(width: number) {
	if (width > window.innerWidth) width = window.innerWidth;
	if (rootEl.value) rootEl.value.style.width = width + 'px';
}

// Y座標を適用
function applyTransformTop(top: number) {
	if (rootEl.value) rootEl.value.style.top = top + 'px';
}

// X座標を適用
function applyTransformLeft(left: number) {
	if (rootEl.value) rootEl.value.style.left = left + 'px';
}

function onBrowserResize() {
	const main = rootEl.value;
	if (main == null || maximized.value) return;

	const ratio = props.contentAspectRatio;
	if (props.modal) {
		const margin = window.innerWidth <= 500 ? 16 : 32;
		const headerHeight = headerEl.value?.offsetHeight || (props.mini ? 32 : 39);
		const availableWidth = Math.max(1, window.innerWidth - margin * 2);
		const availableHeight = Math.max(1, window.innerHeight - margin * 2 - headerHeight);
		let width = Math.min(props.initialWidth ?? main.offsetWidth, availableWidth);
		if (ratio != null && Number.isFinite(ratio) && ratio > 0) {
			width = Math.min(width, availableHeight * ratio);
			applyTransformWidth(width);
			applyTransformHeight(width / ratio + headerHeight);
		} else {
			applyTransformWidth(width);
			applyTransformHeight(Math.min(props.initialHeight ?? main.offsetHeight, availableHeight + headerHeight));
		}
		if (!hasBeenDragged) {
			applyTransformLeft((window.innerWidth - main.offsetWidth) / 2);
			applyTransformTop((window.innerHeight - main.offsetHeight) / 2);
		}
	} else if (ratio != null && Number.isFinite(ratio) && ratio > 0 && !minimized.value) {
		const headerHeight = headerEl.value?.offsetHeight || (props.mini ? 32 : 39);
		applyTransformWidth(Math.min(main.offsetWidth, Math.max(1, window.innerHeight - headerHeight) * ratio));
		applyTransformHeight(main.offsetWidth / ratio + headerHeight);
	} else {
		applyTransformWidth(main.offsetWidth);
		applyTransformHeight(main.offsetHeight);
	}

	const position = window.getComputedStyle(main);
	const browserWidth = window.innerWidth;
	const browserHeight = window.innerHeight;
	const windowWidth = main.offsetWidth;
	const windowHeight = main.offsetHeight;
	main.style.left = Math.max(0, Math.min(Number.parseFloat(position.left), browserWidth - windowWidth)) + 'px';
	main.style.top = Math.max(0, Math.min(Number.parseFloat(position.top), browserHeight - windowHeight)) + 'px';
}

watch(() => props.contentAspectRatio, onBrowserResize, { flush: 'post' });
watch(() => props.modal, modal => {
	if (modal) {
		if (minimized.value) unMinimize();
		if (maximized.value) unMaximize();
	}
	onBrowserResize();
}, { flush: 'post' });

onMounted(() => {
	let initialWidth = props.initialWidth;
	let initialHeight = props.initialHeight;

	if (initialWidth == null) initialWidth = Math.min(Math.max(Math.round(window.innerWidth * INITIAL_WINDOW_WIDTH_RATIO), INITIAL_WINDOW_WIDTH_MIN), INITIAL_WINDOW_WIDTH_MAX);
	if (initialHeight == null) initialHeight = Math.max(Math.round(window.innerHeight * INITIAL_WINDOW_HEIGHT_RATIO), INITIAL_WINDOW_HEIGHT_MIN);

	applyTransformWidth(initialWidth);
	applyTransformHeight(initialHeight);
	if (props.contentAspectRatio != null || props.modal) onBrowserResize();

	if (rootEl.value) {
		applyTransformTop((window.innerHeight / 2) - (rootEl.value.offsetHeight / 2));
		applyTransformLeft((window.innerWidth / 2) - (rootEl.value.offsetWidth / 2));
	}

	// 他のウィンドウ内のボタンなどを押してこのウィンドウが開かれた場合、親が最前面になろうとするのでそれに隠されないようにする
	top();
	watch(() => props.modal, modal => {
		if (modal && showing.value && rootEl.value != null) {
			if (releaseFocusTrap != null) return;
			focusBeforeModal = window.document.activeElement instanceof HTMLElement ? window.document.activeElement : null;
			releaseFocusTrap = focusTrap(rootEl.value, focusTrapOptions).release;
			if (!rootEl.value.contains(window.document.activeElement)) rootEl.value.focus({ preventScroll: true });
		} else {
			releaseModalFocus();
		}
	}, { immediate: true, flush: 'post' });

	window.addEventListener('resize', onBrowserResize);
});

onBeforeUnmount(() => {
	releaseModalFocus(true);
	window.removeEventListener('resize', onBrowserResize);
});

defineExpose({
	close,
});
</script>

<style lang="scss" module>
@use '@/styles/window-header.scss' as window-header;
@use '@/styles/dialog.scss' as dialog;

.root {
	// universal.vueとかで直接--MI-stickyBottomが定義されていたりするのでリセット
	--MI-stickyTop: 0;
	--MI-stickyBottom: 0;

	position: fixed;
	top: 0;
	left: 0;

	&.maximized {
		> .body {
			border-radius: 0;
		}
	}

	&.modal {
		> .body {
			@include dialog.surface;
			position: relative;
			z-index: 1;
		}

		.header, .content { background: transparent; }

	}
}

.backdrop {
	z-index: 0;
}

.body {
	overflow: clip;
	display: flex;
	flex-direction: column;
	contain: content;
	width: 100%;
	height: 100%;
	border-radius: var(--MI-radius);
}

.header {
	--height: 39px;

	display: flex;
	position: relative;
	z-index: 1;
	flex-shrink: 0;
	user-select: none;
	height: var(--height);
	background: var(--MI_THEME-windowHeader);
	-webkit-backdrop-filter: var(--MI-blur, blur(15px));
	backdrop-filter: var(--MI-blur, blur(15px));
	//border-bottom: var(--MI-divider);
	font-size: 90%;
	font-weight: bold;

	&.mini {
		--height: 32px;
	}
}

.headerButton {
	@include window-header.control;
	height: var(--height);
	width: var(--height);

	&:not(:global(._popupClose)):hover {
		color: var(--MI_THEME-fgHighlighted);
	}

	&.highlighted {
		color: var(--MI_THEME-accent);
	}
}

.headerLeft {
	display: flex;
	align-items: center;
	flex-shrink: 0;
	margin-right: 16px;
}

.headerRight {
	display: flex;
	align-items: center;
	flex-shrink: 0;
	min-width: 16px;
}

.headerTitle {
	@include window-header.title;
	flex: 1;
	position: relative;
	overflow: hidden;
	cursor: move;
	touch-action: none;
}

.titleIcon {
	@include window-header.icon;
}

.titleLabel {
	@include window-header.label;
}

.content {
	flex: 1;
	overflow: auto;
	background: var(--MI_THEME-panel);
	container-type: size;
}

$handleSize: 8px;

.handle {
	position: absolute;
	touch-action: none;
}

.handleTop {
	composes: handle;
	top: -($handleSize);
	left: 0;
	width: 100%;
	height: $handleSize;
	cursor: ns-resize;
}

.handleRight {
	composes: handle;
	top: 0;
	right: -($handleSize);
	width: $handleSize;
	height: 100%;
	cursor: ew-resize;
}

.handleBottom {
	composes: handle;
	bottom: -($handleSize);
	left: 0;
	width: 100%;
	height: $handleSize;
	cursor: ns-resize;
}

.handleLeft {
	composes: handle;
	top: 0;
	left: -($handleSize);
	width: $handleSize;
	height: 100%;
	cursor: ew-resize;
}

.handleTopLeft {
	composes: handle;
	top: -($handleSize);
	left: -($handleSize);
	width: $handleSize * 2;
	height: $handleSize * 2;
	cursor: nwse-resize;
}

.handleTopRight {
	composes: handle;
	top: -($handleSize);
	right: -($handleSize);
	width: $handleSize * 2;
	height: $handleSize * 2;
	cursor: nesw-resize;
}

.handleBottomRight {
	composes: handle;
	bottom: -($handleSize);
	right: -($handleSize);
	width: $handleSize * 2;
	height: $handleSize * 2;
	cursor: nwse-resize;
}

.handleBottomLeft {
	composes: handle;
	bottom: -($handleSize);
	left: -($handleSize);
	width: $handleSize * 2;
	height: $handleSize * 2;
	cursor: nesw-resize;
}
</style>

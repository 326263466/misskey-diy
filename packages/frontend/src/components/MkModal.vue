<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<Teleport :to="fullscreenTarget ?? 'body'" :disabled="fullscreenTarget == null">
<Transition
	:name="transitionName"
	:css="transitionName !== ''"
	:enterActiveClass="normalizeClass({
		[$style.transition_modalDrawer_enterActive]: transitionName === 'modal-drawer',
		[$style.transition_modalPopup_enterActive]: transitionName === 'modal-popup',
		[$style.transition_modal_enterActive]: transitionName === 'modal',
		[$style.transition_send_enterActive]: transitionName === 'send',
	})"
	:leaveActiveClass="normalizeClass({
		[$style.transition_modalDrawer_leaveActive]: transitionName === 'modal-drawer',
		[$style.transition_modalPopup_leaveActive]: transitionName === 'modal-popup',
		[$style.transition_modal_leaveActive]: transitionName === 'modal',
		[$style.transition_send_leaveActive]: transitionName === 'send',
	})"
	:enterFromClass="normalizeClass({
		[$style.transition_modalDrawer_enterFrom]: transitionName === 'modal-drawer',
		[$style.transition_modalPopup_enterFrom]: transitionName === 'modal-popup',
		[$style.transition_modal_enterFrom]: transitionName === 'modal',
		[$style.transition_send_enterFrom]: transitionName === 'send',
	})"
	:leaveToClass="normalizeClass({
		[$style.transition_modalDrawer_leaveTo]: transitionName === 'modal-drawer',
		[$style.transition_modalPopup_leaveTo]: transitionName === 'modal-popup',
		[$style.transition_modal_leaveTo]: transitionName === 'modal',
		[$style.transition_send_leaveTo]: transitionName === 'send',
	})"
	:duration="transitionDuration" appear @afterLeave="onClosed" @enter="emit('opening')" @afterEnter="onOpened"
>
	<div v-show="manualShowing != null ? manualShowing : showing" ref="modalRootEl" tabindex="-1" v-bind="$attrs" :class="[$style.root, { [$style.drawer]: type === 'drawer', [$style.dialog]: type === 'dialog', [$style.popup]: type === 'popup', [$style.menu]: menu, [$style.fullScreen]: fullScreen }]" :style="{ zIndex, pointerEvents: nonModal || !(manualShowing ?? showing) ? 'none' : 'auto', '--transformOrigin': transformOrigin, '--popupEnterDuration': popupAnimation ? `${popupAnimation.enter}ms` : undefined, '--popupLeaveDuration': popupAnimation ? `${popupAnimation.leave}ms` : undefined, '--popupScale': popupAnimation?.scale, '--popupEasing': popupAnimation ? 'cubic-bezier(.16, 1, .3, 1)' : undefined }">
		<div data-testid="bg" :data-test-is-transparent="isEnableBgTransparent" class="_modalBg" :class="[$style.bg, { [$style.bgTransparent]: isEnableBgTransparent }]" :style="{ zIndex }" @click="onBgClick" @contextmenu.prevent.stop="() => {}"></div>
		<div ref="content" :class="[$style.content, { [$style.fixed]: fixed }]" :style="{ zIndex, visibility: awaitingPosition ? 'hidden' : undefined, pointerEvents: nonModal ? (manualShowing ?? showing) ? 'auto' : 'none' : undefined }" @click.self="onBgClick" @mousedown="onContentMouseDown">
			<slot :max-height="maxHeight" :type="type" :guardInitialPointer="menuOverlapsAnchor" :anchorWidth="anchorWidth" :ready="!awaitingPosition && (manualShowing ?? showing)"></slot>
		</div>
	</div>
</Transition>
</Teleport>
</template>

<script lang="ts" setup>
import { nextTick, normalizeClass, onMounted, onBeforeUnmount, provide, watch, ref, useTemplateRef, computed, getCurrentInstance } from 'vue';
import { usePopupDismissal } from '@/composables/use-popup-dismissal.js';
import * as os from '@/os.js';
import { isTouchUsing } from '@/utility/touch.js';
import { deviceKind } from '@/utility/device-kind.js';
import { focusTrap } from '@/utility/focus-trap.js';
import { focusParent } from '@/utility/focus.js';
import { prefer } from '@/preferences.js';
import { DI } from '@/di.js';
import { calcDropdownPosition } from '@/utility/menu-position.js';
import type { MenuAlign, MenuSide } from '@/utility/menu-position.js';

defineOptions({ inheritAttrs: false });

function getFixedContainer(el: Element | null): Element | null {
	if (el == null || el.tagName === 'BODY') return null;
	const position = window.getComputedStyle(el).getPropertyValue('position');
	if (position === 'fixed') {
		return el;
	} else {
		return getFixedContainer(el.parentElement);
	}
}

type ModalTypes = 'popup' | 'dialog' | 'drawer';

// Menus opened in a fullscreen player must remain in the fullscreen subtree.
const fullscreenTarget = window.document.fullscreenElement;

const props = withDefaults(defineProps<{
	manualShowing?: boolean | null;
	anchor?: { x: string; y: string; };
	anchorElement?: HTMLElement | null;
	/** 优先在此容器内定位；放不下的方向退回窗口边界。 */
	boundaryElement?: HTMLElement | null;
	align?: 'left' | 'center' | 'right';
	preferType?: ModalTypes | 'auto';
	zPriority?: 'veryLow' | 'low' | 'middle' | 'high';
	noOverlap?: boolean;
	/** Keep wide field pickers above or below their trigger instead of beside it. */
	allowSideFlip?: boolean;
	menu?: boolean;
	menuPlacement?: MenuSide;
	menuAlign?: MenuAlign;
	menuMatchAnchorWidth?: boolean;
	getContentHeight?: () => number | undefined;
	transparentBg?: boolean;
	fullScreen?: boolean;
	hasInteractionWithOtherFocusTrappedEls?: boolean;
	returnFocusTo?: HTMLElement | null;
	/** 是否允许点击空白关闭，不影响 Esc。 */
	closeOnBackdrop?: boolean;
	waitForPosition?: boolean;
	useHistory?: boolean;
	/** 悬停面板不锁定页面焦点，背景允许继续操作。 */
	nonModal?: boolean;
	popupAnimation?: { enter: number; leave: number; scale: number; };
}>(), {
	manualShowing: null,
	anchorElement: null,
	boundaryElement: null,
	align: 'center',
	anchor: () => ({ x: 'center', y: 'bottom' }),
	preferType: 'auto',
	zPriority: 'low',
	noOverlap: true,
	allowSideFlip: true,
	menu: false,
	menuMatchAnchorWidth: false,
	transparentBg: false,
	fullScreen: false,
	hasInteractionWithOtherFocusTrappedEls: false,
	returnFocusTo: null,
	closeOnBackdrop: true,
	waitForPosition: true,
	useHistory: true,
	nonModal: false,
});

const emit = defineEmits<{
	(ev: 'opening'): void;
	(ev: 'opened'): void;
	(ev: 'click', event?: MouseEvent): void;
	(ev: 'esc'): void;
	(ev: 'close'): void; // TODO: (refactor) closing に改名する
	(ev: 'closed'): void;
}>();

provide(DI.inModal, true);

const maxHeight = ref<number>();
const anchorWidth = ref<number>();
const menuOverlapsAnchor = ref(false);
const fixed = ref(false);
const contentPositioned = ref(false);
const transformOrigin = ref('center');
const showing = ref(true);
const modalRootEl = useTemplateRef('modalRootEl');
provide(DI.popupHost, modalRootEl);
const content = useTemplateRef('content');
const zIndex = os.claimZIndex(props.zPriority);
const useSendAnime = ref(false);
const type = computed<ModalTypes>(() => {
	if (props.preferType === 'auto') {
		if ((prefer.s.menuStyle === 'drawer') || (prefer.s.menuStyle === 'auto' && isTouchUsing && deviceKind === 'smartphone')) {
			return 'drawer';
		} else {
			return props.anchorElement != null ? 'popup' : 'dialog';
		}
	} else {
		return props.preferType!;
	}
});
const awaitingPosition = computed(() => props.waitForPosition && type.value === 'popup' && props.anchorElement != null && !contentPositioned.value);
const isEnableBgTransparent = computed(() => props.transparentBg && (type.value === 'popup'));
const boundaryElement = computed(() => props.boundaryElement ?? props.anchorElement?.closest<HTMLElement>('[data-popup-boundary], [data-emoji-picker-boundary], ._pageContent') ?? null);
const reducedMotionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
const reducedMotion = ref(reducedMotionQuery.matches);
const visualViewport = window.visualViewport;
const transitionName = computed((() =>
	prefer.s.animation && !reducedMotion.value && !(props.popupAnimation?.enter === 0 && props.popupAnimation.leave === 0)
		? useSendAnime.value
			? 'send'
			: type.value === 'drawer'
				? 'modal-drawer'
				: type.value === 'popup'
					? 'modal-popup'
					: 'modal'
		: ''
));
const transitionDuration = computed((() =>
	transitionName.value === 'send'
		? 400
		: transitionName.value === 'modal-popup'
			? props.popupAnimation ? { enter: props.popupAnimation.enter, leave: props.popupAnimation.leave } : { enter: 160, leave: 120 }
			: transitionName.value === 'modal'
				? { enter: 180, leave: 120 }
				: transitionName.value === 'modal-drawer'
					? { enter: 220, leave: 180 }
					: 0
));

let releaseFocusTrap: (() => void) | null = null;
let blockedAnchor: { element: HTMLElement; pointerEvents: string; } | null = null;
let contentClicking = false;
let contentClickTimer: number | undefined;
const instance = getCurrentInstance()!;

const { isTopmost } = usePopupDismissal({
	useHistory: () => props.useHistory,
	element: () => modalRootEl.value,
	isShowing: () => props.manualShowing ?? showing.value,
	onEscape: () => {
		if (instance.vnode.props?.onEsc) emit('esc');
		else close();
	},
	onClickOutside: event => {
		if (!props.nonModal || (event.target instanceof Node && props.anchorElement?.contains(event.target))) return;
		onBgClick(event);
	},
});

function restoreAnchorPointerEvents() {
	if (blockedAnchor?.element.style.pointerEvents === 'none') blockedAnchor.element.style.pointerEvents = blockedAnchor.pointerEvents;
	blockedAnchor = null;
}

function close(opts: { useSendAnimation?: boolean } = {}) {
	if (opts.useSendAnimation) {
		useSendAnime.value = true;
	}

	restoreAnchorPointerEvents();
	showing.value = false;
	emit('close');
}

function open() {
	showing.value = true;
	void nextTick(align);
}

function onBgClick(event: MouseEvent) {
	if (contentClicking || !props.closeOnBackdrop || !isTopmost()) return;
	// 自定义取消逻辑可能需要确认未保存内容，不能直接隐藏弹窗。
	if (instance.vnode.props?.onClick) emit('click', event);
	else close();
}

function onContentMouseDown(event: MouseEvent) {
	if (event.target === content.value) return;
	contentClicking = true;
	window.clearTimeout(contentClickTimer);
	window.addEventListener('mouseup', onContentMouseUp, { passive: true, once: true });
}

function onContentMouseUp() {
	// 保持到随后 click 结束，避免内容内开始的拖动被误判为空白点击。
	contentClickTimer = window.setTimeout(() => {
		contentClicking = false;
		contentClickTimer = undefined;
	}, 100);
}

if (type.value === 'drawer') {
	maxHeight.value = window.innerHeight / 1.5;
}

const MARGIN = 16;
const POPUP_GAP = 8;
let measuredPanel: Element | null = null;
let heightBeforeLimit = 0;

const align = () => {
	if (!(props.manualShowing ?? showing.value)) return;
	if (props.anchorElement == null) return;
	if (!props.anchorElement.isConnected || props.anchorElement.getClientRects().length === 0) return;
	if (type.value === 'drawer') return;
	if (type.value === 'dialog') return;

	if (content.value == null) return;

	const anchorRect = props.anchorElement.getBoundingClientRect();
	const viewport = {
		width: visualViewport?.width ?? window.innerWidth,
		height: visualViewport?.height ?? window.innerHeight,
		offsetLeft: visualViewport?.offsetLeft ?? 0,
		offsetTop: visualViewport?.offsetTop ?? 0,
	};

	const width = content.value.offsetWidth;
	// 尊重调用方自身的 CSS 限高；菜单等需要自然高度的内容通过 getter 明确提供。
	const renderedHeight = content.value.offsetHeight;
	const panel = content.value.firstElementChild;
	const atOwnLimit = panel === measuredPanel && maxHeight.value != null && renderedHeight + 1 >= maxHeight.value;
	if (!atOwnLimit) {
		measuredPanel = panel;
		heightBeforeLimit = renderedHeight;
	}
	// 仅在本层限高仍生效时保留限高前的实际盒高，避免观察器反复施加和撤销限高。
	const height = props.getContentHeight?.() ?? (atOwnLimit ? Math.max(renderedHeight, heightBeforeLimit) : renderedHeight);

	// 按钮菜单锚定触发元素本身：默认挂在下方并与其起始边对齐，放不下就整体换方位。
	// 光标锚点的四角展开是右键菜单的语义，由 MkContextMenu 负责，不能混用。
	if (props.menu) {
		if (props.menuMatchAnchorWidth) anchorWidth.value = anchorRect.width;
		const position = calcDropdownPosition(
			// 传自然高度而非 offsetHeight，否则上一次施加的 maxHeight 会让菜单显得“放得下”
			{ width, height },
			anchorRect,
			viewport,
			{
				boundary: boundaryElement.value?.isConnected ? boundaryElement.value.getBoundingClientRect() : undefined,
				initialSide: props.menuPlacement,
				initialAlign: props.menuAlign,
				// 宽度跟随锚点的下拉（select）不应该甩到侧面
				allowSideFlip: props.allowSideFlip && !props.menuMatchAnchorWidth,
				rtl: window.getComputedStyle(props.anchorElement).direction === 'rtl',
			},
		);
		maxHeight.value = position.maxHeight ?? undefined;
		transformOrigin.value = position.transformOrigin;
		menuOverlapsAnchor.value = position.overlapsAnchor;
		content.value.style.left = `${position.left + (fixed.value ? 0 : window.scrollX)}px`;
		content.value.style.top = `${position.top + (fixed.value ? 0 : window.scrollY)}px`;
		contentPositioned.value = true;
		return;
	}

	if (props.noOverlap && (props.anchor.x !== 'center' || props.anchor.y !== 'center')) {
		const initialSide: MenuSide = props.anchor.x === 'left' ? 'left' : props.anchor.x === 'right' ? 'right'
			: props.anchor.y === 'top' ? 'top' : 'bottom';
		const position = calcDropdownPosition(
			{ width, height },
			anchorRect,
			viewport,
			{
				boundary: boundaryElement.value?.isConnected ? boundaryElement.value.getBoundingClientRect() : undefined,
				initialSide,
				allowSideFlip: props.allowSideFlip,
				initialAlign: props.anchor.x !== 'center' ? 'center' : props.align === 'left' ? 'start' : props.align === 'right' ? 'end' : 'center',
			},
		);
		maxHeight.value = position.maxHeight ?? undefined;
		transformOrigin.value = position.transformOrigin;
		content.value.style.left = `${position.left + (fixed.value ? 0 : window.scrollX)}px`;
		content.value.style.top = `${position.top + (fixed.value ? 0 : window.scrollY)}px`;
		contentPositioned.value = true;
		return;
	}

	let left = 0;
	let top = 0;

	const x = anchorRect.left + (fixed.value ? 0 : window.scrollX);
	const y = anchorRect.top + (fixed.value ? 0 : window.scrollY);

	if (props.anchor.x === 'center') {
		left = props.align === 'left' ? x : props.align === 'right' ? x + anchorRect.width - width : x + (anchorRect.width / 2) - (width / 2);
	} else if (props.anchor.x === 'left') {
		left = x - width - POPUP_GAP;
	} else if (props.anchor.x === 'right') {
		left = x + anchorRect.width + POPUP_GAP;
	}

	if (props.anchor.y === 'center') {
		top = y + (anchorRect.height / 2) - (height / 2);
	} else if (props.anchor.y === 'top') {
		top = y - height - POPUP_GAP;
	} else if (props.anchor.y === 'bottom') {
		top = y + anchorRect.height + POPUP_GAP;
	}

	const scrollX = fixed.value ? 0 : window.scrollX;
	const scrollY = fixed.value ? 0 : window.scrollY;
	let viewportLeft = scrollX + viewport.offsetLeft + MARGIN;
	let viewportTop = scrollY + viewport.offsetTop + MARGIN;
	let viewportRight = scrollX + viewport.offsetLeft + viewport.width - MARGIN;
	let viewportBottom = scrollY + viewport.offsetTop + viewport.height - MARGIN;
	if (boundaryElement.value?.isConnected) {
		const boundary = boundaryElement.value.getBoundingClientRect();
		const leftEdge = Math.max(viewportLeft, boundary.left + scrollX + POPUP_GAP);
		const rightEdge = Math.min(viewportRight, boundary.right + scrollX - POPUP_GAP);
		const topEdge = Math.max(viewportTop, boundary.top + scrollY + POPUP_GAP);
		const bottomEdge = Math.min(viewportBottom, boundary.bottom + scrollY - POPUP_GAP);
		if (rightEdge - leftEdge >= width) {
			viewportLeft = leftEdge;
			viewportRight = rightEdge;
		}
		if (bottomEdge - topEdge >= height) {
			viewportTop = topEdge;
			viewportBottom = bottomEdge;
		}
	}
	const availableHeight = Math.max(0, viewportBottom - viewportTop);

	maxHeight.value = height > availableHeight ? availableHeight : undefined;
	const visibleHeight = Math.min(height, availableHeight);
	left = Math.max(viewportLeft, Math.min(left, viewportRight - width));
	top = Math.max(viewportTop, Math.min(top, viewportBottom - visibleHeight));

	let transformOriginX: string = props.anchor.x === 'center' ? props.align : 'center';
	let transformOriginY = 'center';

	if (top >= y + anchorRect.height) {
		transformOriginY = 'top';
	} else if ((top + visibleHeight) <= y) {
		transformOriginY = 'bottom';
	}

	if (left >= x + anchorRect.width) {
		transformOriginX = 'left';
	} else if ((left + width) <= x) {
		transformOriginX = 'right';
	}

	transformOrigin.value = `${transformOriginX} ${transformOriginY}`;

	content.value.style.left = left + 'px';
	content.value.style.top = top + 'px';
	contentPositioned.value = true;
};

const onOpened = () => {
	emit('opened');
};

const onClosed = () => {
	emit('closed');
};

const alignObserver = new ResizeObserver((entries, observer) => {
	align();
});

function onViewportChange(event: Event) {
	if (event.type === 'scroll' && event.target instanceof Node && content.value?.contains(event.target)) return;
	align();
}

function onFullscreenChange() {
	if (window.document.fullscreenElement !== fullscreenTarget) emit('click');
}

function onReducedMotionChange(event: MediaQueryListEvent) {
	reducedMotion.value = event.matches;
}

onMounted(() => {
	reducedMotionQuery.addEventListener('change', onReducedMotionChange);
	if (fullscreenTarget != null) window.document.addEventListener('fullscreenchange', onFullscreenChange);
	window.addEventListener('resize', onViewportChange, { passive: true });
	window.document.addEventListener('scroll', onViewportChange, { capture: true, passive: true });
	visualViewport?.addEventListener('resize', onViewportChange, { passive: true });
	visualViewport?.addEventListener('scroll', onViewportChange, { passive: true });

	watch([() => props.anchorElement, () => props.nonModal], async ([anchor, nonModal], [previousAnchor]) => {
		// 先完成定位与高度限制，避免首帧在页面底部闪现。
		if (props.waitForPosition) contentPositioned.value = false;
		restoreAnchorPointerEvents();
		if (previousAnchor) alignObserver.unobserve(previousAnchor);
		if (anchor) {
			if (!nonModal && (props.manualShowing ?? showing.value)) {
				blockedAnchor = { element: anchor, pointerEvents: anchor.style.pointerEvents };
				anchor.style.pointerEvents = 'none';
			}
			alignObserver.observe(anchor);
		}
		fixed.value = (type.value === 'drawer') || (getFixedContainer(anchor) != null);

		await nextTick();

		align();
	}, { immediate: true });

	watch(boundaryElement, async (boundary, previousBoundary) => {
		if (previousBoundary) alignObserver.unobserve(previousBoundary);
		if (boundary) alignObserver.observe(boundary);
		await nextTick();
		align();
	}, { immediate: true });

	watch([showing, () => props.manualShowing, () => props.nonModal], ([showing, manualShowing, nonModal]) => {
		if (manualShowing === true || (manualShowing == null && showing === true)) {
			if (nonModal) {
				releaseFocusTrap?.();
				releaseFocusTrap = null;
			} else if (modalRootEl.value != null && releaseFocusTrap == null) {
				const { release } = focusTrap(modalRootEl.value, props.hasInteractionWithOtherFocusTrappedEls);

				releaseFocusTrap = release;
				modalRootEl.value.focus({ preventScroll: true });
			}
		} else {
			const focusWasInside = modalRootEl.value?.contains(window.document.activeElement);
			releaseFocusTrap?.();
			releaseFocusTrap = null;
			if (!nonModal || focusWasInside) focusParent(props.returnFocusTo ?? props.anchorElement, true, false);
		}
	}, { immediate: true });

	nextTick(() => {
		alignObserver.observe(content.value!);
	});
});

onBeforeUnmount(() => {
	// 焦点锁沿父节点恢复页面交互，必须在弹窗 DOM 移除前释放。
	restoreAnchorPointerEvents();
	releaseFocusTrap?.();
	releaseFocusTrap = null;
	reducedMotionQuery.removeEventListener('change', onReducedMotionChange);
	window.clearTimeout(contentClickTimer);
	window.removeEventListener('mouseup', onContentMouseUp);
	window.document.removeEventListener('fullscreenchange', onFullscreenChange);
	alignObserver.disconnect();
	window.removeEventListener('resize', onViewportChange);
	window.document.removeEventListener('scroll', onViewportChange, true);
	visualViewport?.removeEventListener('resize', onViewportChange);
	visualViewport?.removeEventListener('scroll', onViewportChange);
});

defineExpose({
	close,
	open,
});
</script>

<style lang="scss" module>
.transition_send_enterActive,
.transition_send_leaveActive {
	> .bg {
		transition: opacity 0.3s !important;
	}

	> .content {
    transform: translateY(0px);
		transition: opacity 0.3s ease-in, transform 0.3s cubic-bezier(.5,-0.5,1,.5) !important;
	}
}
.transition_send_enterFrom,
.transition_send_leaveTo {
	> .bg {
		opacity: 0;
	}

	> .content {
		pointer-events: none;
		opacity: 0;
		transform: translateY(-300px);
	}
}

.transition_modal_enterActive {
	--modalDuration: 180ms;
}
.transition_modal_leaveActive {
	--modalDuration: 120ms;
}
.transition_modal_enterActive,
.transition_modal_leaveActive {
	> .bg {
		transition: opacity var(--modalDuration) ease !important;
	}

	> .content {
		transform-origin: var(--transformOrigin);
		transition: opacity var(--modalDuration) ease, transform var(--modalDuration) cubic-bezier(.2, 0, 0, 1) !important;
	}
}
.transition_modal_enterFrom,
.transition_modal_leaveTo {
	> .bg {
		opacity: 0;
	}

	> .content {
		pointer-events: none;
		opacity: 0;
		transform-origin: var(--transformOrigin);
		transform: scale(0.98);
	}
}

.transition_modalPopup_enterActive {
	> .bg {
		transition: opacity var(--popupEnterDuration, 0.16s) !important;
	}

	> .content {
		transform-origin: var(--transformOrigin);
		transition: opacity var(--popupEnterDuration, 0.16s) var(--popupEasing, cubic-bezier(.2, 0, 0, 1)), transform var(--popupEnterDuration, 0.16s) var(--popupEasing, cubic-bezier(.2, 0, 0, 1)) !important;
	}
}
.transition_modalPopup_leaveActive {
	> .bg {
		transition: opacity var(--popupLeaveDuration, 0.12s) !important;
	}

	> .content {
		transform-origin: var(--transformOrigin);
		transition: opacity var(--popupLeaveDuration, 0.12s) var(--popupEasing, ease), transform var(--popupLeaveDuration, 0.12s) var(--popupEasing, ease) !important;
	}
}
.transition_modalPopup_enterFrom,
.transition_modalPopup_leaveTo {
	> .bg {
		opacity: 0;
	}

	> .content {
		pointer-events: none;
		opacity: 0;
		transform-origin: var(--transformOrigin);
		transform: scale(var(--popupScale, 0.98));
	}
}

.transition_modalDrawer_enterActive {
	> .bg {
		transition: opacity 0.22s !important;
	}

	> .content {
		transition: transform 0.22s cubic-bezier(.2, 0, 0, 1) !important;
	}
}
.transition_modalDrawer_leaveActive {
	> .bg {
		transition: opacity 0.18s !important;
	}

	> .content {
		transition: transform 0.18s ease !important;
	}
}
.transition_modalDrawer_enterFrom,
.transition_modalDrawer_leaveTo {
	> .bg {
		opacity: 0;
	}

	> .content {
		pointer-events: none;
		transform: translateY(100%);
	}
}

.root {
	&.dialog {
		> .content {
			position: fixed;
			top: 0;
			bottom: 0;
			left: 0;
			right: 0;
			margin: auto;
			padding: 32px;
			display: flex;
			overflow: auto;

			@media (max-width: 500px) {
				padding: 16px;
			}
		}

		&.fullScreen > .content {
			bottom: auto;
			height: 100%;
			height: 100dvh;
			padding: 0;
			overflow: clip;
		}
	}

	&.popup {
		&.menu > .content {
			transform: none !important;
		}

		> .content {
			position: absolute;

			&.fixed {
				position: fixed;
			}
		}
	}

	&.drawer {
		position: fixed;
		top: 0;
		left: 0;
		width: 100%;
		height: 100%;
		overflow: clip;

		> .content {
			position: fixed;
			bottom: 0;
			left: 0;
			right: 0;
			margin: auto;
		}
	}

}

.bg {
	&.bgTransparent {
		background: transparent;
		-webkit-backdrop-filter: none;
		backdrop-filter: none;
	}
}
</style>

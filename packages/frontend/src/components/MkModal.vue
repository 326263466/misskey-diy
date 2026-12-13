<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<Teleport :to="fullscreenTarget ?? 'body'" :disabled="fullscreenTarget == null">
<Transition
	:name="type === 'dialog' ? '_modalMotion' : '_popupLayer'" :css="motionDuration > 0" :duration="motionDuration" appear @afterLeave="emit('closed')" @enter="emit('opening')" @afterEnter="emit('opened')"
>
	<div v-show="visible" ref="modalRootEl" tabindex="-1" v-bind="$attrs" :data-admin-presentation="adminSurface || undefined" :class="[$style.root, { _adminTheme: adminSurface, [$style.drawer]: type === 'drawer', [$style.dialog]: type === 'dialog', [$style.popup]: type === 'popup', [$style.fullScreen]: fullScreen }]" :style="{ zIndex, pointerEvents: nonModal || !visible ? 'none' : 'auto', '--transformOrigin': transformOrigin, '--MI-popupMotionDuration': `${motionDuration}ms` }">
		<div data-testid="bg" :data-test-is-transparent="isEnableBgTransparent" class="_modalBg" :class="[$style.bg, { [$style.bgTransparent]: isEnableBgTransparent }]" :style="{ zIndex }" @click="onBgClick" @contextmenu.prevent.stop="() => {}"></div>
		<div ref="content" class="_modalMotionContent" :class="[$style.content, { [$style.fixed]: fixed }]" :style="{ zIndex, visibility: awaitingPosition ? 'hidden' : undefined, pointerEvents: nonModal ? visible ? 'auto' : 'none' : undefined }" @click.self="onBgClick" @mousedown.passive="onContentMouseDown">
			<slot :max-height="maxHeight" :type="type" :guardInitialPointer="menuOverlapsAnchor" :anchorWidth="anchorWidth" :ready="!awaitingPosition && visible"></slot>
		</div>
	</div>
</Transition>
</Teleport>
</template>

<script lang="ts" setup>
import { provideAdminPresentation, useAdminPresentation } from '@/admin/context.js';
import { useModalMotion } from '@/composables/use-modal-motion.js';
import { nextTick, onMounted, onBeforeUnmount, provide, watch, ref, shallowRef, useTemplateRef, computed, getCurrentInstance } from 'vue';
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
const fullscreenTarget = shallowRef(window.document.fullscreenElement);

const props = withDefaults(defineProps<{
	admin?: boolean;
	manualShowing?: boolean | null;
	instant?: boolean;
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
	keepAnchorVisible?: boolean;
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
}>(), {
	admin: undefined,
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

const adminSurface = useAdminPresentation(() => props.admin);
provideAdminPresentation(adminSurface);
provide(DI.inModal, true);

const maxHeight = ref<number>();
const anchorWidth = ref<number>();
const menuOverlapsAnchor = ref(false);
const fixed = ref(false);
const contentPositioned = ref(false);
const transformOrigin = ref('center');
const showing = ref(true);
const visible = computed(() => props.manualShowing ?? showing.value);
const modalRootEl = useTemplateRef('modalRootEl');
provide(DI.popupHost, modalRootEl);
const content = useTemplateRef('content');
const zIndex = ref<number>();
watch(visible, isVisible => {
	if (isVisible) {
		zIndex.value = os.claimZIndex(props.zPriority);
		fullscreenTarget.value = window.document.fullscreenElement;
	}
}, { immediate: true });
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
const visualViewport = window.visualViewport;
const motionDuration = useModalMotion(() => props.instant ? 0 : type.value === 'dialog' ? 150 : 100);

let releaseFocusTrap: (() => void) | null = null;
let blockedAnchor: { element: HTMLElement; pointerEvents: string; } | null = null;
let contentClicking = false;
let contentClickTimer: number | undefined;
const instance = getCurrentInstance()!;

const { isTopmost } = usePopupDismissal({
	useHistory: () => props.useHistory,
	element: () => modalRootEl.value,
	isShowing: () => visible.value,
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

function close() {
	restoreAnchorPointerEvents();
	showing.value = false;
	emit('close');
}

function open() {
	showing.value = true;
	void nextTick(align);
}

function onBgClick(event: MouseEvent) {
	if (!visible.value || contentClicking || !props.closeOnBackdrop || !isTopmost()) return;
	// 自定义取消逻辑可能需要确认未保存内容，不能直接隐藏弹窗。
	if (instance.vnode.props?.onClick) emit('click', event);
	else close();
}

function onContentMouseDown(event: MouseEvent) {
	if (!visible.value || event.target === content.value) return;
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

const MARGIN = 16;
const POPUP_GAP = 8;
let measuredPanel: Element | null = null;
let heightBeforeLimit = 0;

const align = () => {
	if (!visible.value) return;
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
				keepAnchorVisible: props.keepAnchorVisible,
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

const alignObserver = new ResizeObserver(align);

function onViewportChange(event: Event) {
	if (event.type === 'scroll' && event.target instanceof Node && content.value?.contains(event.target)) return;
	align();
}

function onFullscreenChange() {
	if (window.document.fullscreenElement !== fullscreenTarget.value) emit('click');
}

onMounted(() => {
	watch(visible, (isVisible, _, onCleanup) => {
		if (!isVisible) return;
		if (fullscreenTarget.value != null) window.document.addEventListener('fullscreenchange', onFullscreenChange);
		window.addEventListener('resize', onViewportChange, { passive: true });
		window.document.addEventListener('scroll', onViewportChange, { capture: true, passive: true });
		visualViewport?.addEventListener('resize', onViewportChange, { passive: true });
		visualViewport?.addEventListener('scroll', onViewportChange, { passive: true });
		if (content.value) alignObserver.observe(content.value);
		onCleanup(() => {
			window.document.removeEventListener('fullscreenchange', onFullscreenChange);
			window.removeEventListener('resize', onViewportChange);
			window.document.removeEventListener('scroll', onViewportChange, true);
			visualViewport?.removeEventListener('resize', onViewportChange);
			visualViewport?.removeEventListener('scroll', onViewportChange);
			window.clearTimeout(contentClickTimer);
			window.removeEventListener('mouseup', onContentMouseUp);
			contentClicking = false;
			alignObserver.disconnect();
		});
	}, { immediate: true });

	watch([visible, () => props.anchorElement, () => props.nonModal, type], ([isVisible, anchor, nonModal, modalType], _, onCleanup) => {
		if (!isVisible) return;
		// 先完成定位与高度限制，避免首帧在页面底部闪现。
		if (props.waitForPosition) contentPositioned.value = false;
		if (anchor) {
			if (!nonModal) {
				blockedAnchor = { element: anchor, pointerEvents: anchor.style.pointerEvents };
				anchor.style.pointerEvents = 'none';
			}
			alignObserver.observe(anchor);
			onCleanup(() => {
				alignObserver.unobserve(anchor);
				restoreAnchorPointerEvents();
			});
		}
		fixed.value = modalType === 'drawer' || getFixedContainer(anchor) != null;
		maxHeight.value = modalType === 'drawer' ? window.innerHeight / 1.5 : undefined;
		transformOrigin.value = 'center';
		measuredPanel = null;
		if (content.value) {
			content.value.style.left = '';
			content.value.style.top = '';
		}
		void nextTick(align);
	}, { immediate: true });

	watch([visible, boundaryElement], ([isVisible, boundary], _, onCleanup) => {
		if (!isVisible || !boundary) return;
		alignObserver.observe(boundary);
		onCleanup(() => alignObserver.unobserve(boundary));
		void nextTick(align);
	}, { immediate: true });

	watch([visible, () => props.nonModal], ([isVisible, nonModal], [wasVisible]) => {
		if (isVisible) {
			if (nonModal) {
				releaseFocusTrap?.();
				releaseFocusTrap = null;
			} else if (modalRootEl.value != null && zIndex.value != null && releaseFocusTrap == null) {
				const { release } = focusTrap(modalRootEl.value, {
					zIndex: zIndex.value,
					hasInteractionWithOtherFocusTrappedEls: props.hasInteractionWithOtherFocusTrappedEls,
				});

				releaseFocusTrap = release;
				modalRootEl.value.focus({ preventScroll: true });
			}
		} else if (wasVisible) {
			const focusWasInside = modalRootEl.value?.contains(window.document.activeElement);
			releaseFocusTrap?.();
			releaseFocusTrap = null;
			if (!nonModal || focusWasInside) focusParent(props.returnFocusTo ?? props.anchorElement, true, false);
		}
	}, { immediate: true, flush: 'post' });
});

onBeforeUnmount(() => {
	// 焦点锁沿父节点恢复页面交互，必须在弹窗 DOM 移除前释放。
	restoreAnchorPointerEvents();
	releaseFocusTrap?.();
	releaseFocusTrap = null;
});

defineExpose({
	close,
	open,
});
</script>

<style lang="scss" module>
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
			overscroll-behavior: contain;

			@media (max-width: 500px) {
				padding: 16px;
			}
		}

		&:not(.fullScreen) > .content > * {
			margin: auto;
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

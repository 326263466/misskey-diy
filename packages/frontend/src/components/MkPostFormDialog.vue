<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
	<Transition :css="prefer.s.animation" :enterActiveClass="$style.transition" :leaveActiveClass="$style.transition" :enterFromClass="$style.hidden" :leaveToClass="$style.hidden" appear @afterEnter="onOpened" @afterLeave="onClosed">
		<section v-show="visible" ref="panel" :class="[$style.panel, { _dialogSurface: !fullScreen && !minimized, [$style.fullscreen]: fullScreen && !minimized, [$style.minimized]: minimized, [$style.mobile]: mobileLayout }]" :style="{ zIndex, '--composer-height': `${height}px`, '--composer-viewport-height': `${viewportHeight}px`, '--composer-bottom': `${viewportBottom}px` }" role="dialog" :aria-label="title" :aria-modal="fullScreen && !minimized" data-testid="post-form-dialog" @touchstart.passive="onTouchStart" @touchend.passive="onTouchEnd" @touchcancel="swipe = undefined">
			<div v-if="!mobileLayout && !maximized && !minimized" :class="$style.resizeHandle" role="separator" tabindex="0" aria-orientation="horizontal" :aria-label="i18n.ts.height" :aria-valuemin="minHeight" :aria-valuemax="maxHeight" :aria-valuenow="Math.round(height)" @pointerdown="startResize" @pointermove="resize" @pointerup="finishResize" @pointercancel="finishResize" @lostpointercapture="finishResize" @keydown="resizeWithKeyboard"></div>
			<header :class="$style.header">
				<button v-if="minimized" type="button" class="_button" :class="$style.title" :aria-label="i18n.ts.postComposerDraftRestorable" :aria-expanded="false" @click="restore"><span>{{ i18n.ts.postComposerDraftRestorable }}</span></button>
				<div v-else :class="$style.title"><i class="ti ti-pencil" aria-hidden="true"></i><span>{{ title }}</span></div>
				<div :class="$style.controls">
					<button v-if="!mobileLayout && !minimized" type="button" class="_button" :class="$style.control" :aria-label="maximized ? i18n.ts.windowRestore : i18n.ts.windowMaximize" :title="maximized ? i18n.ts.windowRestore : i18n.ts.windowMaximize" :aria-pressed="maximized" @click="maximized = !maximized"><i :class="maximized ? 'ti ti-arrows-minimize' : 'ti ti-arrows-maximize'" aria-hidden="true"></i></button>
					<button v-if="!minimized" type="button" class="_button" :class="$style.control" :aria-label="i18n.ts.windowMinimize" :title="i18n.ts.windowMinimize" :disabled="form?.busy" @click="minimize"><i class="ti ti-minus" aria-hidden="true"></i></button>
					<button type="button" class="_button" :class="$style.control" :aria-label="i18n.ts.close" :title="i18n.ts.close" :disabled="closing" @click="close"><i class="ti ti-x" aria-hidden="true"></i></button>
				</div>
			</header>
			<MkPostForm v-show="!minimized" ref="form" :class="$style.editor" v-bind="props" :autofocus="false" freezeAfterPosted docked :maximized="fullScreen" :sessionPersisted="sessionPersisted" @sessionChange="saveSession" @posted="close" @cancel="close" @esc="onEscape">
				<template #headerLeading><span></span></template>
			</MkPostForm>
		</section>
	</Transition>
</template>

<script lang="ts" setup>
import { computed, nextTick, onBeforeUnmount, onMounted, provide, ref, useTemplateRef, watch } from 'vue';
import type { PostFormDialogController, PostFormProps } from '@/types/post-form.js';
import MkPostForm from '@/components/MkPostForm.vue';
import { usePopupDismissal } from '@/composables/use-popup-dismissal.js';
import { deviceKind } from '@/utility/device-kind.js';
import { focusTrap } from '@/utility/focus-trap.js';
import { i18n } from '@/i18n.js';
import { prefer } from '@/preferences.js';
import { claimZIndex } from '@/os.js';
import { DI } from '@/di.js';
import { mainRouter } from '@/router.js';
import { $i } from '@/i.js';
import { clearPostComposerSession, savePostComposerSession } from '@/utility/post-composer-session.js';
import type { PostComposerDraft } from '@/utility/post-composer-session.js';

const props = withDefaults(defineProps<PostFormProps & {
	fixed?: boolean;
	autofocus?: boolean;
}>(), { autofocus: true, initialLocalOnly: undefined });

const emit = defineEmits<{
	(ev: 'closed'): void;
	(ev: 'ready', controller: PostFormDialogController): void;
}>();

const panel = useTemplateRef('panel');
const form = useTemplateRef('form');
const narrowViewport = window.matchMedia('(max-width: 639px)');
const narrow = ref(narrowViewport.matches);
const mobileLayout = computed(() => deviceKind === 'smartphone' || narrow.value);
const maximized = ref(false);
const minimized = ref(props.initialMinimized ?? false);
const sessionPersisted = ref(false);
let latestDraft = props.resumeDraft;
const showing = ref(true);
const closing = ref(false);
const fullScreen = computed(() => mobileLayout.value || maximized.value);
const routeHidden = computed(() => {
	const path = mainRouter.currentRoute.value.path;
	return path === '/admin'
		|| path.startsWith('/admin/')
		|| path === '/compose'
		|| path === '/articles/new'
		|| path === '/articles/edit/:articleId'
		|| path.startsWith('/articles/edit/');
});
const visible = computed(() => showing.value && !routeHidden.value);
const title = computed(() => props.editingNote ? i18n.ts.edit : props.reply ? i18n.ts.reply : props.renote ? i18n.ts.quote : i18n.ts.newNote);
const zIndex = claimZIndex('low');
const previousFocus = window.document.activeElement instanceof HTMLElement ? window.document.activeElement : null;
const viewportHeight = ref(window.visualViewport?.height ?? window.innerHeight);
const viewportBottom = ref(0);
const maxHeight = computed(() => Math.max(0, viewportHeight.value - 48));
// The fallback covers the header, metadata row, one textarea line and the footer.
// It is replaced with the measured layout once the form has mounted.
const measuredMinHeight = ref(236);
const minHeight = computed(() => Math.min(measuredMinHeight.value, maxHeight.value));
const height = ref(defaultHeight());
let drag: { pointerId: number; y: number; height: number; element: HTMLElement } | undefined;
let releaseFocusTrap: (() => void) | undefined;
let disposed = false;
let closed = false;
let initialFocusPending = props.autofocus;
let swipe: { x: number; y: number; input: HTMLTextAreaElement } | undefined;
let minimumHeightFrame: number | undefined;
let minimumHeightResizeObserver: ResizeObserver | undefined;
let minimumHeightMutationObserver: MutationObserver | undefined;
const observedSizeElements = new Set<Element>();

provide('mobileLayout', mobileLayout);
provide(DI.popupHost, panel);
provide(DI.pageActive, computed(() => visible.value && !minimized.value));

usePopupDismissal({
	element: () => panel.value,
	isShowing: () => visible.value && !minimized.value,
	useHistory: () => mobileLayout.value,
	onEscape,
	onBack: () => { void close(); },
});

function defaultHeight() {
	// Discourse's default new-topic / reply heights, without restoring a saved size.
	return Math.min(maxHeight.value, Math.max(minHeight.value, props.reply ? 255 : 400));
}

function saveSession(draft = latestDraft) {
	if (!$i || !showing.value || disposed || closed) return;
	latestDraft = draft;
	const { resumeDraft: _draft, initialMinimized: _minimized, ...context } = props;
	sessionPersisted.value = savePostComposerSession($i.id, { props: context, draft, minimized: minimized.value });
}

function updateViewport() {
	if (window.visualViewport && window.visualViewport.scale !== 1) return;
	viewportHeight.value = window.visualViewport?.height ?? window.innerHeight;
	viewportBottom.value = Math.max(0, window.innerHeight - viewportHeight.value - (window.visualViewport?.offsetTop ?? 0));
	height.value = Math.min(maxHeight.value, Math.max(minHeight.value, height.value));
}

function parsePixels(value: string, fallback: number) {
	const parsed = Number.parseFloat(value);
	return Number.isFinite(parsed) ? parsed : fallback;
}

function measureMinimumHeight() {
	if (disposed || !visible.value || minimized.value || fullScreen.value || !panel.value) return;
	const input = panel.value.querySelector<HTMLTextAreaElement>('[data-testid="post-form-text"]');
	const inputField = input?.parentElement;
	const inputRoot = inputField?.parentElement;
	const textOuter = inputRoot?.parentElement;
	const body = textOuter?.parentElement;
	if (!input || !inputRoot || !textOuter || !body) return;
	// Observe content rows too: fixed-size containers may keep their size when
	// attachments or metadata grow inside their scrollable area.
	const elements = new Set<Element>([panel.value, input, ...panel.value.children, ...body.children, ...inputRoot.children]);
	for (const element of observedSizeElements) {
		if (!elements.has(element)) {
			minimumHeightResizeObserver?.unobserve(element);
			observedSizeElements.delete(element);
		}
	}
	for (const element of elements) {
		if (observedSizeElements.has(element)) continue;
		minimumHeightResizeObserver?.observe(element);
		observedSizeElements.add(element);
	}

	const style = window.getComputedStyle(input);
	const fontSize = parsePixels(style.fontSize, 16);
	const lineHeight = style.lineHeight === 'normal' ? fontSize * 1.2 : parsePixels(style.lineHeight, fontSize * 1.5);
	const oneLineInputHeight = lineHeight
		+ parsePixels(style.paddingTop, 0)
		+ parsePixels(style.paddingBottom, 0)
		+ parsePixels(style.borderTopWidth, 0)
		+ parsePixels(style.borderBottomWidth, 0);
	const inputHeight = input.getBoundingClientRect().height;
	const panelHeight = panel.value.getBoundingClientRect().height;
	if (inputHeight <= 0 || panelHeight <= 0) return;

	// Keep every row that sits outside the textarea (metadata, attachments,
	// polls, and quoted notes), then replace the flexible editor with one line.
	const bodyOverflow = Math.max(0, body.scrollHeight - body.clientHeight);
	const required = Math.ceil(panelHeight - inputHeight + bodyOverflow + oneLineInputHeight);
	if (!Number.isFinite(required) || required <= 0) return;
	if (Math.abs(measuredMinHeight.value - required) > 1) measuredMinHeight.value = required;
	height.value = Math.min(maxHeight.value, Math.max(minHeight.value, height.value));
}

function scheduleMinimumHeightMeasure() {
	if (minimumHeightFrame != null || disposed || !visible.value) return;
	minimumHeightFrame = window.requestAnimationFrame(() => {
		minimumHeightFrame = undefined;
		measureMinimumHeight();
	});
}

function startResize(event: PointerEvent) {
	if (event.button !== 0 || !(event.currentTarget instanceof HTMLElement)) return;
	event.preventDefault();
	measureMinimumHeight();
	drag = { pointerId: event.pointerId, y: event.clientY, height: height.value, element: event.currentTarget };
	event.currentTarget.setPointerCapture(event.pointerId);
}

function resize(event: PointerEvent) {
	if (!drag || drag.pointerId !== event.pointerId) return;
	height.value = Math.min(maxHeight.value, Math.max(minHeight.value, drag.height + drag.y - event.clientY));
}

function finishResize() {
	if (!drag) return;
	const { element, pointerId } = drag;
	drag = undefined;
	if (element.hasPointerCapture(pointerId)) element.releasePointerCapture(pointerId);
}

function resizeWithKeyboard(event: KeyboardEvent) {
	measureMinimumHeight();
	const changes: Record<string, number> = { ArrowUp: height.value + 32, ArrowDown: height.value - 32, Home: minHeight.value, End: maxHeight.value };
	if (!(event.key in changes)) return;
	event.preventDefault();
	height.value = Math.min(maxHeight.value, Math.max(minHeight.value, changes[event.key]));
}

function restore() {
	if (!showing.value || disposed) return;
	maximized.value = false;
	height.value = defaultHeight();
	minimized.value = false;
	void nextTick(() => { if (!disposed && visible.value && !minimized.value) form.value?.focus(); });
}

function onTouchStart(event: TouchEvent) {
	swipe = undefined;
	const input = event.target;
	if (!mobileLayout.value || event.touches.length !== 1 || !(input instanceof HTMLTextAreaElement) || window.document.activeElement !== input || input.scrollTop > 0 || input.selectionStart !== input.selectionEnd) return;
	swipe = { x: event.touches[0].clientX, y: event.touches[0].clientY, input };
}

function onTouchEnd(event: TouchEvent) {
	const start = swipe;
	swipe = undefined;
	const touch = event.changedTouches[0];
	if (!start || !touch || event.touches.length || start.input.scrollTop > 0) return;
	const distance = touch.clientY - start.y;
	if (distance > 60 && distance > Math.abs(touch.clientX - start.x) * 1.5) start.input.blur();
}

function minimize() {
	if (form.value?.busy) return;
	finishResize();
	minimized.value = true;
	if (panel.value?.contains(window.document.activeElement) && window.document.activeElement instanceof HTMLElement) window.document.activeElement.blur();
	void nextTick(() => { if (!disposed && visible.value && minimized.value) panel.value?.querySelector<HTMLButtonElement>('button')?.focus({ preventScroll: true }); });
}

async function close() {
	if (!showing.value) return true;
	if (closing.value) return false;
	closing.value = true;
	try {
		if (!await form.value?.canClose(mobileLayout.value)) return false;
		if (disposed) return false;
		form.value?.abortUploader();
		const alreadyHidden = !visible.value;
		showing.value = false;
		if (alreadyHidden) onClosed();
		return true;
	} finally { closing.value = false; }
}

function onEscape() {
	// A docked editor must not consume Escape while the user is browsing the page.
	if (!visible.value || !fullScreen.value && !panel.value?.contains(window.document.activeElement)) return false;
	if (form.value?.dismissHelp()) return true;
	void close();
	return true;
}

function onClosed() {
	// Route changes also run the leave transition; only an accepted close clears.
	if (showing.value || closed) return;
	closed = true;
	if ($i) clearPostComposerSession($i.id);
	if (!props.editingNote) form.value?.clear();
	if (previousFocus?.isConnected && (window.document.activeElement === window.document.body || panel.value?.contains(window.document.activeElement))) previousFocus.focus({ preventScroll: true });
	emit('closed');
}

function onOpened() {
	if (!initialFocusPending) return;
	initialFocusPending = false;
	// The publish menu restores its trigger's focus as it closes. Focus the
	// editor once that transition finishes, just like opening from a button.
	if (!disposed && visible.value && !minimized.value) form.value?.focus();
}

const onViewportChange = (event: MediaQueryListEvent) => { narrow.value = event.matches; };
onMounted(() => {
	saveSession();
	watch(minimized, () => saveSession(), { flush: 'sync' });
	updateViewport();
	narrowViewport.addEventListener('change', onViewportChange);
	window.addEventListener('resize', updateViewport);
	window.visualViewport?.addEventListener('resize', updateViewport);
	window.visualViewport?.addEventListener('scroll', updateViewport);
	watch(() => fullScreen.value && !minimized.value && visible.value, active => {
		releaseFocusTrap?.();
		releaseFocusTrap = active && panel.value ? focusTrap(panel.value).release : undefined;
	}, { immediate: true, flush: 'post' });
	watch([height, minimized, fullScreen, visible], () => {
		const root = window.document.documentElement;
		root.toggleAttribute('data-post-composer-open', visible.value);
		const space = !visible.value || fullScreen.value && !minimized.value ? 0 : minimized.value ? panel.value?.getBoundingClientRect().height || 45 : height.value;
		root.style.setProperty('--MI-postComposer-space', `${space}px`);
		scheduleMinimumHeightMeasure();
	}, { immediate: true, flush: 'post' });
	emit('ready', { restore, close });
	void nextTick(() => {
		if (props.autofocus && visible.value && !minimized.value && !disposed) form.value?.focus();
		scheduleMinimumHeightMeasure();
	});
	minimumHeightResizeObserver = new ResizeObserver(scheduleMinimumHeightMeasure);
	if (panel.value) minimumHeightResizeObserver.observe(panel.value);
	minimumHeightMutationObserver = new MutationObserver(scheduleMinimumHeightMeasure);
	if (panel.value) minimumHeightMutationObserver.observe(panel.value, { childList: true, subtree: true });
	watch(routeHidden, hidden => {
		if (!hidden) {
			height.value = defaultHeight();
			maximized.value = false;
			return;
		}
		finishResize();
		const active = window.document.activeElement;
		if (active instanceof HTMLElement && panel.value?.contains(active)) active.blur();
	}, { flush: 'sync' });
});

onBeforeUnmount(() => {
	disposed = true;
	minimumHeightResizeObserver?.disconnect();
	minimumHeightMutationObserver?.disconnect();
	if (minimumHeightFrame != null) window.cancelAnimationFrame(minimumHeightFrame);
	finishResize();
	releaseFocusTrap?.();
	narrowViewport.removeEventListener('change', onViewportChange);
	window.removeEventListener('resize', updateViewport);
	window.visualViewport?.removeEventListener('resize', updateViewport);
	window.visualViewport?.removeEventListener('scroll', updateViewport);
	window.document.documentElement.removeAttribute('data-post-composer-open');
	window.document.documentElement.style.removeProperty('--MI-postComposer-space');
});

defineExpose({ restore, close });
</script>

<style lang="scss" module>
@use '@/styles/dialog.scss' as dialog;

.panel {
	position: fixed;
	inset-inline: 0;
	bottom: var(--composer-bottom, 0px);
	display: flex;
	flex-direction: column;
	box-sizing: border-box;
	width: min(760px, calc(100% - 32px));
	height: var(--composer-height);
	max-height: var(--composer-viewport-height);
	margin-inline: auto;
	color: var(--MI_THEME-fg);
	background: var(--MI_THEME-panel);
	border: var(--MI-divider);
	border-bottom: 0;
	border-radius: max(20px, var(--MI-radius)) max(20px, var(--MI-radius)) 0 0;
	box-shadow: 0 -8px 40px var(--MI_THEME-shadow);
	overflow: visible;
	isolation: isolate;
	overscroll-behavior: contain;
}
:global(html[data-post-composer-open] ._pageScrollable) {
	padding-bottom: max(var(--MI-minBottomSpacing, 0px), var(--MI-postComposer-space, 0px));
	scroll-padding-bottom: max(var(--MI-minBottomSpacing, 0px), var(--MI-postComposer-space, 0px));
}
.resizeHandle {
	position: absolute;
	top: 0;
	inset-inline: 0;
	height: 12px;
	z-index: 1;
	display: grid;
	place-items: center;
	cursor: ns-resize;
	touch-action: none;
	&::after { content: ''; width: 48px; height: 4px; border-radius: 4px; background: var(--MI_THEME-fgTransparentWeak); }
	&:focus-visible { outline: 2px solid var(--MI_THEME-focus); outline-offset: -2px; }
}
.header { display: flex; flex-shrink: 0; align-items: center; gap: 8px; box-sizing: border-box; min-height: 60px; padding: 0 16px; border-bottom: var(--MI-divider); }
.title { display: flex; flex: 1; align-items: center; gap: 8px; min-width: 0; color: var(--MI_THEME-fgTransparentWeak); font-size: 1.14em; font-weight: 600; text-align: start; }
.title span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.controls { display: flex; gap: 4px; }
.control { display: grid; place-items: center; width: 36px; height: 36px; border-radius: var(--MI-radius); color: var(--MI_THEME-fgTransparentWeak); }
.control:hover:not(:disabled) { color: var(--MI_THEME-fg); }
.control:focus-visible, button.title:focus-visible { outline: 2px solid var(--MI_THEME-focus); outline-offset: -2px; }
.editor { flex: 1; min-height: 0; }
.panel:not(.fullscreen, .minimized) {
	@include dialog.surface;
	border-radius: max(20px, var(--MI-radius)) max(20px, var(--MI-radius)) 0 0;
	.header { border-bottom: 0; }
	.editor { background: transparent; }
}
.fullscreen { width: 100%; height: var(--composer-viewport-height); border: 0; border-radius: 0; }
.fullscreen .header { padding-top: max(6px, env(safe-area-inset-top)); }
.minimized { height: auto; background: var(--MI_THEME-accent); color: var(--MI_THEME-fgOnAccent); border-color: transparent; }
.minimized .header { min-height: 45px; padding: 0 8px; border-bottom: 0; }
.minimized .title { align-self: stretch; color: inherit; font-size: inherit; font-weight: 500; }
.minimized .control { color: inherit; }
.minimized .control:hover:not(:disabled) { color: inherit; }
.mobile .header { min-height: 48px; }
.mobile .control { width: 44px; height: 44px; }
.mobile.minimized { width: 100%; padding-bottom: env(safe-area-inset-bottom); }
.transition { transition: transform .2s ease, opacity .2s ease; }
.hidden { transform: translateY(100%); opacity: 0; }
@media (prefers-reduced-motion: reduce) { .transition { transition: none; } }
</style>

<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<div
	role="menu"
	:data-admin-presentation="adminPresentation || undefined"
	:class="{
		[$style.root]: true,
		_adminTheme: adminPresentation,
		[$style.center]: align === 'center',
		[$style.big]: big,
		[$style.asDrawer]: asDrawer,
		[$style.widthSpecified]: width != null,
	}"
	@focusin.passive.stop="() => {}"
	@keydown.capture="pointerGuarded = false"
	@contextmenu.stop
>
	<div
		ref="itemsEl"
		v-hotkey="keymap"
		tabindex="0"
		class="_popup _shadow"
		:class="$style.menu"
		:style="{
			width: (width && !asDrawer) ? `${width}px` : '',
			minWidth: minWidth != null && !asDrawer ? `min(${minWidth}px, calc(100vw - 32px))` : '',
			maxHeight: maxHeight != null ? `min(${maxHeight}px, calc(100dvh - 32px))` : 'calc(100dvh - 32px)',
		}"
		@keydown.stop="() => {}"
		@mousemove.passive="onMouseMove"
		@mouseleave.passive="onMouseLeave"
	>
		<template v-for="item in visibleItems">
			<hr v-if="item.type === 'divider'" tabindex="-1" :class="$style.divider"/>

			<div v-else-if="item.type === 'label'" role="menuitem" tabindex="-1" :class="[$style.label]">
				<span>{{ item.text }}</span>
			</div>

			<span v-else-if="item.type === 'pending'" role="menuitem" tabindex="-1" aria-disabled="true" :aria-label="item.failed ? i18n.ts.unavailable : i18n.ts.loading" :class="[$style.pending, $style.item]">
				<i v-if="item.sizingLabels" class="ti ti-fw" :class="$style.icon" aria-hidden="true"></i>
				<span :class="$style.item_content">
					<span :class="[$style.item_content_text, $style.item_content_text_title, $style.measuredTitle]">
						<span v-if="item.failed">{{ i18n.ts.unavailable }}</span>
						<MkEllipsis v-else/>
						<span v-for="label in item.sizingLabels" :key="unref(label)" :data-label="unref(label)" aria-hidden="true"></span>
					</span>
				</span>
			</span>

			<div v-else-if="item.type === 'component'" role="menuitem" tabindex="-1">
				<component :is="item.component" v-bind="item.props"/>
			</div>

			<div v-else-if="item.type === 'grid'" role="group" :aria-label="unref(item.text)" :class="$style.grid" :style="{ '--MI-menuGridColumns': item.columns ?? 2 }" @keydown="onGridKeydown($event, item.columns ?? 2)">
				<button
					v-for="(option, index) in item.items"
					:key="index"
					type="button"
					role="menuitemradio"
					:aria-checked="!!unref(option.active)"
					:title="unref(option.title)"
					class="_button"
					:class="[$style.gridItem, { [$style.gridActive]: unref(option.active) }]"
					@click.prevent="unref(option.active) && !option.actionOnActive ? close(false) : clicked(option.action, $event)"
					@mouseenter.passive="onItemMouseEnter"
				>
					<MkStatusIcon v-if="option.status" :class="$style.statusIcon" :status="option.status" plain/>
					<span v-else :class="$style.gridIcon" :style="{ background: option.color }" aria-hidden="true"><i v-if="option.icon" :class="option.icon"></i></span>
					<span :class="$style.gridText">{{ unref(option.text) }}</span>
				</button>
			</div>

			<MkA
				v-else-if="item.type === 'link'"
				role="menuitem"
				tabindex="0"
				:class="['_button', $style.item, { [$style.active]: unref(item.active), [$style.danger]: item.danger }]"
				:aria-current="unref(item.active) ? 'page' : undefined"
				:to="item.to"
				@click.passive="close(true)"
				@mouseenter.passive="onItemMouseEnter"
			>
				<i v-if="item.icon" class="ti-fw" :class="[$style.icon, item.icon]"></i>
				<MkAvatar v-if="item.avatar" :user="item.avatar" :class="$style.avatar"/>
				<div :class="$style.item_content">
					<div :class="$style.item_content_text">
						<div :class="$style.item_content_text_title">{{ item.text }}</div>
						<div v-if="item.caption" :class="$style.item_content_text_caption">{{ item.caption }}</div>
					</div>
					<span v-if="item.indicate" :class="$style.indicator" class="_blinkingIndicator"><i class="_indicatorCircle"></i></span>
				</div>
			</MkA>

			<a
				v-else-if="item.type === 'a'"
				role="menuitem"
				tabindex="0"
				:class="['_button', $style.item, { [$style.active]: unref(item.active), [$style.danger]: item.danger }]"
				:aria-current="unref(item.active) ? 'page' : undefined"
				:href="item.href"
				:target="item.target"
				:rel="item.target === '_blank' ? 'noopener noreferrer' : undefined"
				:download="item.download"
				@click.passive="close(true)"
				@mouseenter.passive="onItemMouseEnter"
			>
				<i v-if="item.icon" class="ti-fw" :class="[$style.icon, item.icon]"></i>
				<div :class="$style.item_content">
					<div :class="$style.item_content_text">
						<div :class="$style.item_content_text_title">{{ item.text }}</div>
						<div v-if="item.caption" :class="$style.item_content_text_caption">{{ item.caption }}</div>
					</div>
					<span v-if="item.indicate" :class="$style.indicator" class="_blinkingIndicator"><i class="_indicatorCircle"></i></span>
				</div>
			</a>

			<button
				v-else-if="item.type === 'user'"
				role="menuitem"
				tabindex="0"
				:class="['_button', $style.item, { [$style.active]: item.active }]"
				@click.prevent="item.active ? close(false) : clicked(item.action, $event)"
				@mouseenter.passive="onItemMouseEnter"
			>
				<MkAvatar :user="item.user" :class="$style.avatar"/><MkUserName :user="item.user"/>
				<div v-if="item.indicate" :class="$style.item_content">
					<span :class="$style.indicator" class="_blinkingIndicator"><i class="_indicatorCircle"></i></span>
				</div>
			</button>

			<button
				v-else-if="item.type === 'switch'"
				role="menuitemcheckbox"
				tabindex="0"
				:class="['_button', $style.item]"
				:disabled="unref(item.disabled)"
				@click.prevent="switchItem(item)"
				@mouseenter.passive="onItemMouseEnter"
			>
				<i v-if="item.icon" class="ti-fw" :class="[$style.icon, item.icon]"></i>
				<MkSwitchButton v-else :class="$style.switchButton" :checked="item.ref" :disabled="item.disabled" @toggle="switchItem(item)"/>
				<div :class="$style.item_content">
					<div :class="[$style.item_content_text, { [$style.switchText]: !item.icon }]">
						<div :class="$style.item_content_text_title">{{ item.text }}</div>
						<div v-if="item.caption" :class="$style.item_content_text_caption">{{ item.caption }}</div>
					</div>
					<MkSwitchButton v-if="item.icon" :class="[$style.switchButton, $style.caret]" :checked="item.ref" :disabled="item.disabled" @toggle="switchItem(item)"/>
				</div>
			</button>

			<button
				v-else-if="item.type === 'radio'"
				role="menuitem"
				tabindex="0"
				:class="['_button', $style.item, $style.parent, { [$style.active]: childShowingItem === item }]"
				:disabled="unref(item.disabled)"
				@mouseenter.prevent="onParentMouseEnter(item, $event)"
				@mouseleave.passive="onMenuMouseLeave"
				@mousemove="parentMouseMove"
				@keydown.enter.prevent="preferClick ? null : openChildImmediately(item, $event)"
				@click.prevent="!preferClick ? null : openChildImmediately(item, $event)"
			>
				<i v-if="item.icon" class="ti-fw" :class="[$style.icon, item.icon]" style="pointer-events: none;"></i>
				<div :class="$style.item_content">
					<div :class="$style.item_content_text" style="pointer-events: none;">
						<div :class="$style.item_content_text_title">{{ item.text }}</div>
						<div v-if="item.caption" :class="$style.item_content_text_caption">{{ item.caption }}</div>
					</div>
					<span :class="$style.caret" style="pointer-events: none;"><i class="ti ti-chevron-right ti-fw"></i></span>
				</div>
			</button>

			<button
				v-else-if="item.type === 'radioOption'"
				role="menuitemradio"
				:aria-checked="!!unref(item.active)"
				tabindex="0"
				:class="['_button', $style.item, $style.radio, { [$style.active]: unref(item.active) }]"
				:disabled="unref(item.disabled)"
				@click.prevent="unref(item.active) ? (item.closeOnSelect !== false && close(false)) : clicked(item.action, $event, item.closeOnSelect !== false)"
				@mouseenter.passive="onItemMouseEnter"
			>
				<div :class="$style.item_content">
					<div :class="$style.item_content_text">
						<div :class="$style.item_content_text_title">{{ item.text }}</div>
						<div v-if="item.caption" :class="$style.item_content_text_caption">{{ item.caption }}</div>
					</div>
				</div>
			</button>

			<button
				v-else-if="item.type === 'parent'"
				type="button"
				role="menuitem"
				tabindex="0"
				aria-haspopup="menu"
				:aria-expanded="childShowingItem === item"
				:disabled="unref(item.disabled)"
				:class="['_button', $style.item, $style.parent, { [$style.active]: childShowingItem === item }]"
				@mouseenter.prevent="onParentMouseEnter(item, $event)"
				@mouseleave.passive="onMenuMouseLeave"
				@mousemove="parentMouseMove"
				@keydown.right.prevent="openChildImmediately(item, $event)"
				@keydown.enter.prevent="openChildImmediately(item, $event)"
				@click.prevent="childShowingItem !== item && openChildImmediately(item, $event)"
			>
				<i v-if="item.icon" class="ti-fw" :class="[$style.icon, item.icon]" style="pointer-events: none;"></i>
				<div :class="$style.item_content">
					<div :class="$style.item_content_text" style="pointer-events: none;">
						<div :class="$style.item_content_text_title">{{ item.text }}</div>
						<div v-if="item.caption" :class="[$style.item_content_text_caption, { [$style.truncatedCaption]: item.truncateCaption }]">{{ item.caption }}</div>
					</div>
					<span :class="$style.caret" style="pointer-events: none;"><i class="ti ti-chevron-right ti-fw"></i></span>
				</div>
			</button>

			<button
				v-else
				role="menuitem"
				tabindex="0"
				:class="['_button', $style.item, { [$style.danger]: item.danger, [$style.active]: unref(item.active) }]"
				@click.prevent="unref(item.active) && !item.actionOnActive ? close(false) : clicked(item.action, $event)"
				@mouseenter.passive="onItemMouseEnter"
			>
				<i v-if="item.icon" class="ti-fw" :class="[$style.icon, item.icon]"></i>
				<MkAvatar v-if="item.avatar" :user="item.avatar" :class="$style.avatar"/>
				<div :class="$style.item_content">
					<div :class="$style.item_content_text">
						<div :class="[$style.item_content_text_title, { [$style.measuredTitle]: item.sizingLabels }]">
							<span>{{ item.text }}</span>
							<span v-for="label in item.sizingLabels" :key="unref(label)" :data-label="unref(label)" aria-hidden="true"></span>
						</div>
						<div v-if="item.caption" :class="$style.item_content_text_caption">{{ item.caption }}</div>
					</div>
					<span v-if="item.indicate" :class="$style.indicator" class="_blinkingIndicator"><i class="_indicatorCircle"></i></span>
				</div>
			</button>
		</template>

		<span v-if="items2 == null || items2.length === 0" tabindex="-1" :class="[$style.none, $style.item]">
			<span>{{ i18n.ts.none }}</span>
		</span>

		<div
			:class="[$style.guard, { [$style.showGuard]: debugShowPredictionCone }]"
			:style="{ clipPath: guardPolygon, top: guard.top + 'px' }"
		></div>
	</div>

	<div
		v-if="pointerGuarded"
		:class="$style.openingGuard"
		aria-hidden="true"
		@pointermove="onOpeningGuardMove"
		@wheel.stop.prevent="onOpeningGuardWheel"
		@mousedown.stop.prevent="() => {}"
		@click.stop.prevent="() => {}"
		@contextmenu.stop.prevent="() => {}"
	></div>

	<XChild
		v-if="childMenu" :key="childMenuKey"
		ref="child"
		:items="childMenu"
		:anchorElement="childTarget!"
		:rootElement="itemsEl!"
		:focusOnMount="childFocusOnMount"
		:debugDisablePredictionCone="props.debugDisablePredictionCone"
		:debugShowPredictionCone="props.debugShowPredictionCone"
		@mouseenter.passive="cancelHover"
		@mouseleave.passive="onMenuMouseLeave"
		@actioned="childActioned"
		@closed="closeChild"
	/>
</div>
</template>

<script lang="ts">
import { computed, defineAsyncComponent, inject, nextTick, onBeforeUnmount, onMounted, ref, useTemplateRef, unref, watch, shallowRef, reactive, isRef } from 'vue';
import type { MenuItem, InnerMenuItem, MenuAction, MenuSwitch, MenuRadio, MenuRadioOption, MenuParent } from '@/types/menu.js';
import type { Keymap } from '@/utility/hotkey.js';
import MkSwitchButton from '@/components/MkSwitch.button.vue';
import { useAdminPresentation } from '@/admin/context.js';
import MkStatusIcon from '@/components/MkStatusIcon.vue';
import * as os from '@/os.js';
import { i18n } from '@/i18n.js';
import { isTouchUsing, lastPointerType } from '@/utility/touch.js';
import { isFocusable } from '@/utility/focus.js';
import { getNodeOrNull } from '@/utility/get-dom-node-or-null.js';
import { isTopmostPopup } from '@/composables/use-popup-dismissal.js';

const childrenCache = new WeakMap<MenuParent, MenuItem[]>();
</script>

<script lang="ts" setup>
const XChild = defineAsyncComponent(() => import('./MkMenu.child.vue'));

const adminPresentation = useAdminPresentation();
const props = withDefaults(defineProps<{
	items: MenuItem[];
	asDrawer?: boolean;
	align?: 'center' | string;
	width?: number;
	minWidth?: number;
	maxHeight?: number;
	guardInitialPointer?: boolean;
	focusOnMount?: boolean;
	focusReady?: boolean;
	debugDisablePredictionCone?: boolean;
	debugShowPredictionCone?: boolean;
}>(), {
	focusReady: true,
});

const emit = defineEmits<{
	(ev: 'close', actioned?: boolean): void;
	(ev: 'hide'): void;
	(ev: 'actioned'): void;
}>();

const big = isTouchUsing;

const isNestingMenu = inject<boolean>('isNestingMenu', false);

const itemsEl = useTemplateRef('itemsEl');
const pointerGuarded = ref(false);

watch(() => props.guardInitialPointer, guarded => {
	pointerGuarded.value = Boolean(guarded && lastPointerType !== 'touch' && !props.asDrawer);
}, { immediate: true });

function onOpeningGuardMove(ev: PointerEvent) {
	if (ev.movementX !== 0 || ev.movementY !== 0) pointerGuarded.value = false;
}

function onOpeningGuardWheel(ev: WheelEvent) {
	if (itemsEl.value == null) return;
	const unit = ev.deltaMode === WheelEvent.DOM_DELTA_LINE ? 20 : ev.deltaMode === WheelEvent.DOM_DELTA_PAGE ? itemsEl.value.clientHeight : 1;
	itemsEl.value.scrollBy({ left: ev.deltaX * unit, top: ev.deltaY * unit });
	pointerGuarded.value = false;
}

const items2 = ref<InnerMenuItem[]>();
const visibleItems = computed(() => items2.value?.filter(item => item.type !== 'radioOption' || !unref(item.hidden)) ?? []);

const child = useTemplateRef('child');

const keymap = {
	'up|k|shift+tab': {
		allowRepeat: true,
		callback: () => focusUp(),
	},
	'down|j|tab': {
		allowRepeat: true,
		callback: () => focusDown(),
	},
	'esc': {
		allowRepeat: true,
		callback: () => close(false),
	},
} as const satisfies Keymap;

const childShowingItem = ref<MenuItem | null>();

let preferClick = isTouchUsing || props.asDrawer;

watch(() => props.items, (items, _previous, onCleanup) => {
	let current = true;
	onCleanup(() => { current = false; });
	items2.value = items.filter(item => item !== undefined).map((item, index) => {
		if (!('then' in item) && item.type !== 'async') return item;
		const sizingLabels = 'then' in item ? undefined : item.sizingLabels;
		const result = 'then' in item ? item : item.result.then(button => ({ ...button, sizingLabels }));
		result.then(resolved => {
			if (current && items2.value) items2.value[index] = resolved;
		}, () => {
			if (current && items2.value) items2.value[index] = { type: 'pending', failed: true, sizingLabels };
		});
		return { type: 'pending', sizingLabels };
	});
}, {
	immediate: true,
});

const childMenu = ref<MenuItem[] | null>();
const childMenuKey = ref(0);
const childTarget = shallowRef<HTMLElement>();
const childFocusOnMount = ref(false);
let childRequest = 0;

function closeChild() {
	cancelHover();
	childRequest++;
	const restoreFocus = child.value?.rootElement?.contains(window.document.activeElement);
	const target = childTarget.value;
	childMenu.value = null;
	childShowingItem.value = null;
	childTarget.value = undefined;
	// 子菜单关闭后若预测锥残留，会挡住其下方项目的悬停
	guard.enabled = false;
	if (restoreFocus) nextTick(() => target?.focus({ preventScroll: true }));
}

function childActioned() {
	closeChild();
	close(true);
}

// 避免快速划过时展开子菜单。
const HOVER_DELAY = 80;

let hoverTimer: null | number = null;

function scheduleHover(fn: () => void) {
	if (hoverTimer != null) window.clearTimeout(hoverTimer);
	hoverTimer = window.setTimeout(() => {
		hoverTimer = null;
		fn();
	}, HOVER_DELAY);
}

function cancelHover() {
	if (hoverTimer != null) window.clearTimeout(hoverTimer);
	hoverTimer = null;
}

function openChild(item: MenuParent | MenuRadio, anchorElement: HTMLElement) {
	if (disposed || unref(item.disabled) || !isTopmostPopup(itemsEl.value)) return;
	const request = ++childRequest;
	if (item.type === 'radio') {
		showRadioOptions(item, anchorElement);
	} else {
		showChildren(item, anchorElement, request);
	}
}

function openChildImmediately(item: MenuParent | MenuRadio, ev: Event) {
	ev.stopPropagation();
	closeChild();
	childFocusOnMount.value = ev instanceof KeyboardEvent || (ev instanceof MouseEvent && ev.detail === 0);
	openChild(item, (ev.currentTarget ?? ev.target) as HTMLElement);
}

function onParentMouseEnter(item: MenuParent | MenuRadio, ev: MouseEvent) {
	if (preferClick || !isTopmostPopup(itemsEl.value)) return;
	if (childShowingItem.value === item) return cancelHover();
	closeChild();
	childFocusOnMount.value = false;

	// 计时器触发时 currentTarget 已为 null，需提前取出锚点
	const anchorElement = (ev.currentTarget ?? ev.target) as HTMLElement;
	scheduleHover(() => openChild(item, anchorElement));
}

function onMenuMouseLeave(ev: MouseEvent) {
	if (preferClick || !isTopmostPopup(itemsEl.value)) return;
	const target = getNodeOrNull(ev.relatedTarget);
	if (childTarget.value?.contains(target) || child.value?.rootElement?.contains(target)) return;
	closeChild();
}

function onItemMouseEnter() {
	if (preferClick || !isTopmostPopup(itemsEl.value)) return;
	cancelHover();
	closeChild();
}

async function showRadioOptions(item: MenuRadio, anchorElement: HTMLElement) {
	const children: MenuItem[] = item.options.map<MenuRadioOption>(def => {
		return {
			type: 'radioOption',
			text: def.label,
			action: () => {
				if (isRef(item.ref)) {
					item.ref.value = def.value;
				} else {
					// @ts-expect-error リアクティビティは保たれる
					item.ref = def.value;
				}
			},
			active: computed(() => {
				if (isRef(item.ref)) {
					return item.ref.value === def.value;
				} else {
					return item.ref === def.value;
				}
			}),
		};
	});

	if (props.asDrawer) {
		os.popupMenu(children, anchorElement, { onAction: () => emit('actioned'), exclusive: false }).finally(() => {
			close(false);
		});
		emit('hide');
	} else {
		childTarget.value = anchorElement;
		childMenu.value = children;
		childMenuKey.value++;
		childShowingItem.value = item;
	}
}

async function showChildren(item: MenuParent, anchorElement: HTMLElement, request: number) {
	const children: MenuItem[] = await (async () => {
		if (childrenCache.has(item)) {
			return childrenCache.get(item)!;
		} else {
			if (typeof item.children === 'function') {
				return Promise.resolve(item.children());
			} else {
				return item.children;
			}
		}
	})();

	childrenCache.set(item, children);
	if (disposed || request !== childRequest || !isTopmostPopup(itemsEl.value)) return;

	if (props.asDrawer) {
		os.popupMenu(children, anchorElement, { onAction: () => emit('actioned'), exclusive: false }).finally(() => {
			close(false);
		});
		emit('hide');
	} else {
		childTarget.value = anchorElement;
		childMenu.value = children;
		childMenuKey.value++;
		childShowingItem.value = item;
	}
}

function clicked(fn: MenuAction, ev: PointerEvent, doClose = true) {
	fn(ev);

	if (!doClose) return;
	close(true);
}

function close(actioned = false) {
	disposeHandlers();
	if (actioned) emit('actioned');
	nextTick(() => {
		closeChild();
		emit('close', actioned);
	});
}

function switchItem(item: MenuSwitch) {
	if (item.disabled !== undefined && (typeof item.disabled === 'boolean' ? item.disabled : item.disabled.value)) return;
	if (isRef(item.ref)) {
		item.ref.value = !item.ref.value;
	} else {
		// @ts-expect-error リアクティビティは保たれる
		item.ref = !item.ref;
	}
}

function getFocusableItems() {
	return Array.from(itemsEl.value?.querySelectorAll<HTMLElement>('[role^="menuitem"]') ?? []).filter(isFocusable);
}

function onGridKeydown(ev: KeyboardEvent, columns: number) {
	const offsets: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -columns, ArrowDown: columns };
	const offset = offsets[ev.key];
	if (offset == null) return;
	const buttons = Array.from((ev.currentTarget as HTMLElement).querySelectorAll('button'));
	const index = buttons.indexOf(window.document.activeElement as HTMLButtonElement);
	if (index < 0) return;
	ev.preventDefault();
	ev.stopPropagation();
	buttons[(index + offset + buttons.length) % buttons.length]?.focus();
}

function focusUp() {
	if (disposed) return;
	if (!itemsEl.value?.contains(window.document.activeElement)) return;

	const focusableElements = getFocusableItems();
	const activeIndex = focusableElements.findIndex(el => el === window.document.activeElement);
	const targetIndex = (activeIndex !== -1 && activeIndex !== 0) ? (activeIndex - 1) : (focusableElements.length - 1);
	const targetElement = focusableElements.at(targetIndex) ?? itemsEl.value;

	targetElement.focus();
}

function focusDown() {
	if (disposed) return;
	if (!itemsEl.value?.contains(window.document.activeElement)) return;

	const focusableElements = getFocusableItems();
	const activeIndex = focusableElements.findIndex(el => el === window.document.activeElement);
	const targetIndex = (activeIndex !== -1 && activeIndex !== (focusableElements.length - 1)) ? (activeIndex + 1) : 0;
	const targetElement = focusableElements.at(targetIndex) ?? itemsEl.value;

	targetElement.focus();
}

const onGlobalFocusin = (ev: FocusEvent) => {
	if (disposed || !isTopmostPopup(itemsEl.value)) return;
	if (itemsEl.value?.parentElement?.contains(getNodeOrNull(ev.target))) return;
	nextTick(() => {
		if (!disposed && itemsEl.value != null && isTopmostPopup(itemsEl.value) && isFocusable(itemsEl.value)) {
			itemsEl.value.focus({ preventScroll: true });
			nextTick(() => focusDown());
		}
	});
};

const onGlobalMousedown = (ev: MouseEvent) => {
	if (disposed || ev.button !== 0 || !isTopmostPopup(itemsEl.value)) return;
	if (childTarget.value?.contains(getNodeOrNull(ev.target))) return;
	if (child.value?.checkHit(ev)) return;
	closeChild();
};

const setupHandlers = () => {
	if (!isNestingMenu) {
		window.document.addEventListener('focusin', onGlobalFocusin, { passive: true });
	}
	window.document.addEventListener('mousedown', onGlobalMousedown, { passive: true });
};

let disposed = false;

const disposeHandlers = () => {
	disposed = true;
	cancelHover();
	childRequest++;
	if (!isNestingMenu) {
		window.document.removeEventListener('focusin', onGlobalFocusin);
	}
	window.document.removeEventListener('mousedown', onGlobalMousedown);
};

onMounted(() => {
	setupHandlers();

	// 锚定菜单完成定位前不可聚焦，重新定位也不应打断菜单内已有焦点。
	watch(() => props.focusReady, () => {
		nextTick(() => {
			if (disposed || props.focusReady === false || itemsEl.value == null || !isTopmostPopup(itemsEl.value)) return;
			if (itemsEl.value.parentElement?.contains(window.document.activeElement)) return;
			if (props.focusOnMount) {
				const items = getFocusableItems();
				(items.find(item => item.getAttribute('aria-checked') === 'true') ?? items[0] ?? itemsEl.value).focus({ preventScroll: true });
			} else if (!isNestingMenu) {
				itemsEl.value.focus({ preventScroll: true });
			}
		});
	}, { immediate: true, flush: 'post' });
});

onBeforeUnmount(() => {
	disposeHandlers();
});

const guard = reactive({
	enabled: false,
	top: 0,
	cursorSideX: 0,
	cursorSideY: 0,
	childSideTopY: 0,
	childSideBottomY: 0,
	direction: 'toRight',
});

const guardPolygon = computed(() =>
	guard.enabled
		? guard.direction === 'toRight'
			? `polygon(${guard.cursorSideX}px ${guard.cursorSideY}px, 101% ${guard.childSideTopY}px, 101% ${guard.childSideBottomY}px)` // ぴったり端に100%で覆ってもなぜか端でカーソルのイベントが後ろに貫通するので1%だけ伸ばす
			: `polygon(0% ${guard.childSideTopY}px, 0% ${guard.childSideBottomY}px, ${guard.cursorSideX}px ${guard.cursorSideY}px)`
		: 'polygon(0 0, 0 0, 0 0)',
);

function parentMouseMove(ev: MouseEvent) {
	if (props.debugDisablePredictionCone) return;
	if (isTouchUsing) return;
	if (child.value == null || child.value.rootElement == null) return;

	ev.stopPropagation();

	const itemBounding = (ev.currentTarget as HTMLElement).getBoundingClientRect();
	const rootBounding = itemsEl.value!.getBoundingClientRect();
	const childBounding = child.value.rootElement.getBoundingClientRect();
	const isChildRight = childBounding.left > rootBounding.left;

	const CURSOR_SIDE_X_PADDING = 3; // (px)
	const CHILD_SIDE_Y_PADDING_BASE = 70; // (px)
	const CHILD_SIDE_Y_PADDING_EXTEND = 30; // (px)
	const SCALE_FACTOR_COMPUTE_DISTANCE = 300; // コーンの広さが最大になる距離(px)
	const localMouseX = ev.clientX - itemBounding.left;
	const localMouseY = ev.clientY - rootBounding.top;
	const scaleFactor = isChildRight ? Math.min((itemBounding.width - localMouseX), SCALE_FACTOR_COMPUTE_DISTANCE) / SCALE_FACTOR_COMPUTE_DISTANCE : Math.min(localMouseX, SCALE_FACTOR_COMPUTE_DISTANCE) / SCALE_FACTOR_COMPUTE_DISTANCE;
	const cursorSideXPadding = isChildRight ? CURSOR_SIDE_X_PADDING : -CURSOR_SIDE_X_PADDING;
	const childSideYPadding = CHILD_SIDE_Y_PADDING_BASE + (CHILD_SIDE_Y_PADDING_EXTEND * scaleFactor);

	guard.enabled = true;
	guard.top = itemsEl.value!.scrollTop;
	guard.cursorSideX = localMouseX - cursorSideXPadding;
	guard.cursorSideY = localMouseY;
	guard.childSideTopY = (childBounding.top - rootBounding.top) - childSideYPadding;
	guard.childSideBottomY = (childBounding.bottom - rootBounding.top) + childSideYPadding;
	guard.direction = isChildRight ? 'toRight' : 'toLeft';
}

function onMouseLeave(ev: MouseEvent) {
	guard.enabled = false;
	onMenuMouseLeave(ev);
}

function onMouseMove() {
	guard.enabled = false;
}

defineExpose({
	getContentHeight: () => itemsEl.value?.scrollHeight,
});
</script>

<style lang="scss" module>
.root {
	position: relative;

	&.center {
		> .menu {
			> .item {
				justify-content: center;
				text-align: center;

				> .item_content {
					flex: 0 1 auto;
					width: auto;
				}
			}
		}
	}

	&:not(.asDrawer):not(.widthSpecified) {
		> .menu {
			width: max-content;
			max-width: calc(100vw - 32px);
		}
	}

	&.big:not(.asDrawer) {
		> .menu {
			> .item {
				padding: 4px 20px;
				font-size: 1em;
				line-height: 24px;
			}
		}
	}

	&.widthSpecified:not(.asDrawer) {
		> .menu {
			min-width: 0;
			max-width: calc(100vw - 32px);
		}
	}

	&.asDrawer {
		max-width: 600px;
		margin: auto;

		> .menu {
			padding: 12px 0 max(env(safe-area-inset-bottom, 0px), 12px) 0;
			width: 100%;
			border-radius: 24px;
			border-bottom-right-radius: 0;
			border-bottom-left-radius: 0;

			> .item {
				font-size: 1em;
				padding: 12px 24px;

				&::before {
					width: calc(100% - 24px);
					border-radius: 12px;
				}

				> .icon {
					margin-right: 14px;
					width: 24px;
				}
			}

			> .divider {
				margin: 12px 0;
			}
		}
	}
}

.openingGuard {
	position: absolute;
	inset: 0;
	z-index: 1;
}

.menu {
	padding: 8px 0;
	box-sizing: border-box;
	max-width: 100vw;
	min-width: 0;
	overflow: auto;
	overscroll-behavior: contain;

	&:focus-visible {
		outline: none;
	}
}

.grid {
	display: grid;
	grid-template-columns: repeat(var(--MI-menuGridColumns, 2), minmax(0, 1fr));
	gap: 4px;
	padding: 4px 12px;
	width: calc(var(--MI-menuGridColumns, 2) * 80px + 24px);
	max-width: 100%;
	box-sizing: border-box;
	margin: auto;
}

.gridItem {
	display: flex;
	flex-direction: column;
	align-items: center;
	justify-content: center;
	gap: 8px;
	min-width: 0;
	min-height: 76px;
	padding: 12px 4px;
	border: 0;
	border-radius: var(--MI-radius);
	box-shadow: none;
	font-size: 0.85em;
	line-height: 1.4;
	text-align: center;
	overflow-wrap: anywhere;
	color: var(--MI_THEME-fg);

	&:hover {
		background: var(--MI_THEME-buttonHoverBg);
	}

	&.gridActive {
		background: var(--MI_THEME-accentedBg);
		color: var(--MI_THEME-accent);
	}

	&:focus-visible {
		outline: 2px solid var(--MI_THEME-focus);
		outline-offset: -2px;
	}
}

.gridIcon {
	display: grid;
	place-items: center;
	width: 26px;
	height: 26px;
	font-size: 26px;
	color: var(--MI_THEME-fg);

	> i {
		display: grid;
		place-items: center;
		width: 1em;
		height: 1em;
		line-height: 1;

		&::before {
			display: block;
			font-size: inherit;
			line-height: 1;
		}
	}
}

.gridText {
	width: 100%;
	text-align: center;
	white-space: nowrap;
	overflow: hidden;
	text-overflow: ellipsis;
}

.statusIcon {
	--MI-statusIconSize: 22px;
}

.item {
	--MI-menuCaptionFg: var(--menuFg, var(--MI_THEME-fgTransparentWeak));
	display: flex;
	align-items: center;
	position: relative;
	padding: 4px 16px;
	min-height: 32px;
	width: 100%;
	box-sizing: border-box;
	white-space: nowrap;
	font-size: 1em;
	line-height: 20px;
	text-align: left;
	overflow: hidden;
	text-overflow: ellipsis;
	text-decoration: none !important;
	color: var(--menuFg, var(--MI_THEME-fg));

	&::before {
		content: "";
		display: block;
		position: absolute;
		z-index: -1;
		top: 0;
		left: 0;
		right: 0;
		margin: auto;
		width: calc(100% - var(--menuItemInset, 16px));
		height: calc(100% - 1px);
		border-radius: var(--menuItemRadius, 6px);
	}

	&:focus-visible {
		outline: none;

		&:not(:hover):not(:active)::before {
			outline: var(--MI_THEME-focus) solid 2px;
			outline-offset: -2px;
		}
	}

	&:not(:disabled) {
		&:hover,
		&:focus-visible:active,
		&:focus-visible.active {
			--MI-menuCaptionFg: currentColor;
			color: var(--menuHoverFg, var(--MI_THEME-accent));
			position: relative;
			z-index: 10; // guardより上にする

			&::before {
				background-color: var(--menuHoverBg, var(--MI_THEME-accentedBg));
			}
		}

		&:not(:focus-visible):active,
		&:not(:focus-visible).active {
			--MI-menuCaptionFg: currentColor;
			color: var(--menuActiveFg, var(--MI_THEME-fgOnAccent));

			&::before {
				background-color: var(--menuActiveBg, var(--MI_THEME-accent));
			}
		}
	}

	&:disabled {
		cursor: not-allowed;
	}

	&.danger {
		--menuFg: var(--MI_THEME-error);
		--menuHoverFg: #fff;
		--menuHoverBg: var(--MI_THEME-error);
		--menuActiveFg: #fff;
		--menuActiveBg: hsl(from var(--MI_THEME-error) h s calc(l - 10));
	}

	&.radio {
		--menuActiveFg: var(--MI_THEME-accent);
		--menuActiveBg: var(--MI_THEME-accentedBg);
	}

	&.parent {
		--menuActiveFg: var(--MI_THEME-accent);
		--menuActiveBg: var(--MI_THEME-accentedBg);
	}

	&.pending {
		pointer-events: none;
		opacity: 0.7;
	}

	&.none {
		pointer-events: none;
		opacity: 0.7;
	}
}

.item_content {
	min-width: 0;
	flex: 1;
	width: 100%;
	max-width: 100vw;
	display: flex;
	align-items: center;
	justify-content: space-between;
	gap: 8px;
	text-overflow: ellipsis;
}

.item_content_text {
	min-width: 0;
	flex: 1;
}

.item_content_text_title {
	white-space: nowrap;
	overflow: hidden;
	text-overflow: ellipsis;
}

.measuredTitle {
	display: grid;
	grid-template-columns: minmax(0, 1fr);
	align-items: center;

	> * {
		grid-area: 1 / 1;
		overflow: hidden;
		text-overflow: ellipsis;
	}

	> [data-label] {
		visibility: hidden;

		&::before {
			content: attr(data-label);
		}
	}
}

.item_content_text_caption {
	white-space: nowrap;
	text-wrap: nowrap;
	overflow: hidden;
	text-overflow: ellipsis;
	font-size: 85%;
	line-height: 1.25;
	color: var(--MI-menuCaptionFg, var(--MI_THEME-fgTransparentWeak));
}

.truncatedCaption {
	white-space: nowrap;
	text-wrap: nowrap;
	overflow: hidden;
	text-overflow: ellipsis;
}

.switchButton {
	margin-left: -2px;
	--height: 1.35em;
}

.switchText {
	margin-left: 8px;
}

.icon {
	display: inline-flex;
	align-items: center;
	justify-content: center;
	flex-shrink: 0;
	margin-right: 8px;
	line-height: 1;
}

.caret {
	margin-left: auto;
}

.avatar {
	margin-right: 5px;
	width: 20px;
	height: 20px;
}

.indicator {
	display: flex;
	align-items: center;
	color: var(--MI_THEME-indicator);
	font-size: 12px;
}

.label {
	position: relative;
	padding: 6px 16px;
	box-sizing: border-box;
	white-space: nowrap;
	font-size: 0.7em;
	text-align: left;
	overflow: hidden;
	text-overflow: ellipsis;
	color: var(--MI_THEME-fgTransparentWeak);
	pointer-events: none;
}

.divider {
	margin: 8px 0;
}

.guard {
	position: absolute;
	left: 0;
	width: 100%;
	height: 100%;
	// 预测锥仅用于调试，不应拦截其他菜单项的悬停。
	pointer-events: none;

	&.showGuard {
		background: #0f04;

		&:hover {
			background: #f004;
		}
	}
}
</style>

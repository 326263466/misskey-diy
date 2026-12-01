<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<Transition
	:enterActiveClass="prefer.s.animation ? $style.transition_menuDrawerBg_enterActive : ''"
	:leaveActiveClass="prefer.s.animation ? $style.transition_menuDrawerBg_leaveActive : ''"
	:enterFromClass="prefer.s.animation ? $style.transition_menuDrawerBg_enterFrom : ''"
	:leaveToClass="prefer.s.animation ? $style.transition_menuDrawerBg_leaveTo : ''"
>
	<div
		v-if="drawerMenuShowing"
		:class="$style.menuDrawerBg"
		class="_modalBg"
		@click="drawerMenuShowing = false"
		@touchstart.passive="drawerMenuShowing = false"
	></div>
</Transition>

<Transition
	:enterActiveClass="prefer.s.animation ? $style.transition_menuDrawer_enterActive : ''"
	:leaveActiveClass="prefer.s.animation ? $style.transition_menuDrawer_leaveActive : ''"
	:enterFromClass="prefer.s.animation ? $style.transition_menuDrawer_enterFrom : ''"
	:leaveToClass="prefer.s.animation ? $style.transition_menuDrawer_leaveTo : ''"
>
	<div v-if="drawerMenuShowing" :class="$style.menuDrawer">
		<XNavbar style="height: 100%;" :asDrawer="true" :showWidgetButton="false"/>
	</div>
</Transition>

<Transition
	:enterActiveClass="prefer.s.animation ? $style.transition_widgetsDrawerBg_enterActive : ''"
	:leaveActiveClass="prefer.s.animation ? $style.transition_widgetsDrawerBg_leaveActive : ''"
	:enterFromClass="prefer.s.animation ? $style.transition_widgetsDrawerBg_enterFrom : ''"
	:leaveToClass="prefer.s.animation ? $style.transition_widgetsDrawerBg_leaveTo : ''"
>
	<div
		v-if="widgetsShowing"
		:class="$style.widgetsDrawerBg"
		class="_modalBg"
		@click="widgetsShowing = false"
		@touchstart.passive="widgetsShowing = false"
	></div>
</Transition>

<Transition
	:enterActiveClass="prefer.s.animation ? $style.transition_widgetsDrawer_enterActive : ''"
	:leaveActiveClass="prefer.s.animation ? $style.transition_widgetsDrawer_leaveActive : ''"
	:enterFromClass="prefer.s.animation ? $style.transition_widgetsDrawer_enterFrom : ''"
	:leaveToClass="prefer.s.animation ? $style.transition_widgetsDrawer_leaveTo : ''"
>
	<div v-if="widgetsShowing" :class="$style.widgetsDrawer">
		<MkCloseButton :class="$style.widgetsCloseButton" @click="widgetsShowing = false"/>
		<XWidgets/>
	</div>
</Transition>

<div id="misskey-popups" :class="$style.popupHost">
	<PopupPresentation v-for="popup in popups" :key="popup.id" :admin="popup.admin">
		<component :is="popup.component" v-bind="popup.props" v-on="popup.events"/>
	</PopupPresentation>
</div>

<div
	ref="notificationStack"
	:class="[$style.notifications, {
		[$style.notificationsPosition_leftTop]: prefer.s.notificationPosition === 'leftTop',
		[$style.notificationsPosition_leftBottom]: prefer.s.notificationPosition === 'leftBottom',
		[$style.notificationsPosition_rightTop]: prefer.s.notificationPosition === 'rightTop',
		[$style.notificationsPosition_rightBottom]: prefer.s.notificationPosition === 'rightBottom',
		[$style.notificationsStackAxis_vertical]: prefer.s.notificationStackAxis === 'vertical',
		[$style.notificationsStackAxis_horizontal]: prefer.s.notificationStackAxis === 'horizontal',
	}]"
>
<TransitionGroup
	:css="prefer.s.animation"
	:moveClass="prefer.s.animation ? $style.transition_notification_move : undefined"
	:enterActiveClass="$style.transition_notification_enterActive"
	:leaveActiveClass="$style.transition_notification_leaveActive"
	:enterFromClass="$style.transition_notification_enterFrom"
	:leaveToClass="$style.transition_notification_leaveTo"
	@beforeLeave="pinLeavingNotification"
>
	<div v-for="item in notifications" :key="item.id" :class="$style.notification" :data-notification-id="item.id">
		<XNotification
			:notification="item.notification"
			@close="dismissNotification(item.id)"
			@pause="pausedNotifications.add(item.id)"
			@resume="resumeNotification(item.id)"
		>
			<button v-if="item.poke" type="button" class="_button" :class="$style.poke" @click="openPokedChat(item)">
				<I18n :src="i18n.ts._chat.pokedYou" :class="$style.pokeText">
					<template #name><MkUserName :user="item.poke.fromUser"/></template>
				</I18n>
				<span v-if="item.poke.toRoom" :class="$style.pokeRoom">{{ item.poke.toRoom.name }}</span>
			</button>
		</XNotification>
	</div>
</TransitionGroup>
</div>

<XStreamIndicator/>

<div v-if="dev" id="devTicker"><span style="animation: dev-ticker-blink 2s infinite;">DEV BUILD</span></div>

<div v-if="$i && $i.isBot" id="botWarn"><span style="animation: dev-ticker-blink 2s infinite;">{{ i18n.ts.loggedInAsBot }}</span></div>

<div v-if="isSafeMode" id="safemodeWarn">
	<span style="animation: dev-ticker-blink 2s infinite;">{{ i18n.ts.safeModeEnabled }}</span>&nbsp;
	<button class="_textButton" style="pointer-events: all;" @click="exitSafeMode">{{ i18n.ts.turnItOff }}</button>
</div>
</template>

<script lang="ts" setup>
import { defineAsyncComponent, onBeforeUnmount, onMounted, ref, useTemplateRef, watch } from 'vue';
import * as Misskey from 'misskey-js';
import { swInject } from './sw-inject.js';
import XNotification from './notification.vue';
import { isSafeMode } from '@@/js/config.js';
import { PopupPresentation } from '@/admin/context.js';
import '@/admin/styles/theme.scss';
import { popups } from '@/os.js';
import { unisonReload } from '@/utility/unison-reload.js';
import { miLocalStorage } from '@/local-storage.js';
import * as sound from '@/utility/sound.js';
import { isSigninAlert, showSigninAlert } from '@/utility/signin-alert.js';
import { $i } from '@/i.js';
import { useStream } from '@/stream.js';
import { i18n } from '@/i18n.js';
import { prefer } from '@/preferences.js';
import { globalEvents } from '@/events.js';
import { store } from '@/store.js';
import { mainRouter } from '@/router.js';
import XNavbar from '@/ui/_common_/navbar.vue';
import MkCloseButton from '@/components/MkCloseButton.vue';

const XStreamIndicator = defineAsyncComponent(() => import('./stream-indicator.vue'));
const XWidgets = defineAsyncComponent(() => import('./widgets.vue'));

const drawerMenuShowing = defineModel<boolean>('drawerMenuShowing');
const widgetsShowing = defineModel<boolean>('widgetsShowing');

const dev = _DEV_;

type FloatingItem = { id: string; notification?: Misskey.entities.Notification; poke?: Misskey.entities.ChatMessage };

const notifications = ref<FloatingItem[]>([]);
const pausedNotifications = new Set<string>();
const notificationStack = useTemplateRef('notificationStack');

function dismissNotification(id: string) {
	pausedNotifications.delete(id);
	notifications.value = notifications.value.filter(notification => notification.id !== id);
}

function trimNotifications() {
	let limit = 3;
	const stack = notificationStack.value;
	if (stack && prefer.s.notificationStackAxis === 'horizontal') {
		const style = window.getComputedStyle(stack);
		const available = stack.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
		const width = parseFloat(style.getPropertyValue('--notificationCardWidth'));
		const gap = parseFloat(style.columnGap);
		if (available > 0 && width > 0) limit = Math.max(1, Math.min(limit, Math.floor((available + gap) / (width + gap))));
	}
	while (notifications.value.length > limit) {
		const focusedId = window.document.activeElement?.closest<HTMLElement>('[data-notification-id]')?.dataset.notificationId;
		const oldest = notifications.value.findLast(notification => !pausedNotifications.has(notification.id))
			?? notifications.value.findLast(notification => notification.id !== focusedId);
		if (oldest == null) return;
		dismissNotification(oldest.id);
	}
}

// Keep a fading toast at its old corner offset while the remaining cards move into place.
function pinLeavingNotification(el: Element) {
	const stack = notificationStack.value;
	if (!prefer.s.animation || !stack || !(el instanceof HTMLElement)) return;
	const bottom = prefer.s.notificationPosition.endsWith('Bottom');
	const right = prefer.s.notificationPosition.startsWith('right');
	const y = bottom ? stack.clientHeight - el.offsetTop - el.offsetHeight : el.offsetTop;
	const x = right ? stack.clientWidth - el.offsetLeft - el.offsetWidth : el.offsetLeft;
	el.style[bottom ? 'bottom' : 'top'] = y + 'px';
	el.style[right ? 'right' : 'left'] = x + 'px';
	el.style.position = 'absolute';
	el.inert = true;
}

function showFloatingItem(item: FloatingItem) {
	if (notifications.value.some(existing => existing.id === item.id)) return;
	notifications.value.unshift(item);
	trimNotifications();
}

onMounted(() => window.addEventListener('resize', trimNotifications));
onBeforeUnmount(() => window.removeEventListener('resize', trimNotifications));
watch(() => prefer.s.notificationStackAxis, trimNotifications, { flush: 'post' });

function resumeNotification(id: string) {
	pausedNotifications.delete(id);
	trimNotifications();
}

function onNotification(notification: Misskey.entities.Notification, isClient = false) {
	if (window.document.visibilityState === 'visible') {
		if (!isClient && notification.type !== 'test') {
			// サーバーサイドのテスト通知の際は自動で既読をつけない（テストできないので）
			if (store.s.realtimeMode) {
				useStream().send('readNotification');
			}
		}

		if (!isSigninAlert(notification)) {
			showFloatingItem({ id: notification.id, notification });
		}
	}

	// 可疑登录改用弹窗提醒，不再重复显示浮动通知。
	if (isSigninAlert(notification)) showSigninAlert(notification);

	sound.playMisskeySfx('notification');
}

function onChatPoked(message: Misskey.entities.ChatMessage) {
	if (window.document.visibilityState !== 'visible') return;
	const id = `poke:${message.id}`;
	showFloatingItem({ id, poke: message });
}

function openPokedChat(item: FloatingItem) {
	const message = item.poke;
	if (!message) return;
	dismissNotification(item.id);
	mainRouter.pushByPath(message.toRoomId ? `/chat/room/${message.toRoomId}` : `/chat/user/${message.fromUserId}`);
}

function exitSafeMode() {
	miLocalStorage.removeItem('isSafeMode');
	const url = new URL(window.location.href);
	url.searchParams.delete('safemode');
	unisonReload(url.toString());
}

if ($i) {
	if (store.s.realtimeMode) {
		const connection = useStream().useChannel('main');
		connection.on('notification', onNotification);
	}
	globalEvents.on('clientNotification', notification => onNotification(notification, true));
	globalEvents.on('chatPoked', onChatPoked);

	if ('serviceWorker' in navigator) {
		swInject();
	}
}
</script>

<style lang="scss" module>
.popupHost {
	// 页面弹窗与 os.popup 共用层叠上下文，不增加布局盒子。
	display: contents;
}

.transition_menuDrawerBg_enterActive,
.transition_menuDrawerBg_leaveActive {
	opacity: 1;
	transition: opacity 300ms cubic-bezier(0.23, 1, 0.32, 1);
}
.transition_menuDrawerBg_enterFrom,
.transition_menuDrawerBg_leaveTo {
	opacity: 0;
}

.transition_menuDrawer_enterActive,
.transition_menuDrawer_leaveActive {
	opacity: 1;
	transform: translateX(0);
	transition: transform 300ms cubic-bezier(0.23, 1, 0.32, 1), opacity 300ms cubic-bezier(0.23, 1, 0.32, 1);
}
.transition_menuDrawer_enterFrom,
.transition_menuDrawer_leaveTo {
	opacity: 0;
	transform: translateX(-240px);
}

.transition_widgetsDrawerBg_enterActive,
.transition_widgetsDrawerBg_leaveActive {
	opacity: 1;
	transition: opacity 300ms cubic-bezier(0.23, 1, 0.32, 1);
}
.transition_widgetsDrawerBg_enterFrom,
.transition_widgetsDrawerBg_leaveTo {
	opacity: 0;
}

.transition_widgetsDrawer_enterActive,
.transition_widgetsDrawer_leaveActive {
	opacity: 1;
	transform: translateX(0);
	transition: transform 300ms cubic-bezier(0.23, 1, 0.32, 1), opacity 300ms cubic-bezier(0.23, 1, 0.32, 1);
}
.transition_widgetsDrawer_enterFrom,
.transition_widgetsDrawer_leaveTo {
	opacity: 0;
	transform: translateX(-240px);
}

.transition_notification_move,
.transition_notification_enterActive,
.transition_notification_leaveActive {
	transition: opacity 0.3s, transform 0.3s !important;
}
.transition_notification_enterFrom {
	opacity: 0;
	transform: translateX(var(--notificationSlideOffset, 250px));
}
.transition_notification_leaveTo {
	opacity: 0;
	transform: translateX(calc(-1 * var(--notificationSlideOffset, 250px)));
}

.menuDrawerBg {
	z-index: 1001;
}

.menuDrawer {
	position: fixed;
	top: 0;
	left: 0;
	z-index: 1001;
	height: 100dvh;
}

.widgetsDrawerBg {
	z-index: 1001;
}

.widgetsDrawer {
	position: fixed;
	top: 0;
	left: 0;
	z-index: 1001;
	width: 310px;
	height: 100dvh;
	padding: var(--MI-margin) var(--MI-margin) calc(var(--MI-margin) + env(safe-area-inset-bottom, 0px)) !important;
	box-sizing: border-box;
	overflow: auto;
	overscroll-behavior: contain;
	background: var(--MI_THEME-bg);
}

.widgetsCloseButton:global(._button._popupClose) {
	width: auto;
	height: auto;
	padding: 8px;
	display: block;
	margin: 0 auto;
}

@media (min-width: 370px) {
	.widgetsCloseButton:global(._button._popupClose) {
		display: none;
	}
}

.notifications {
	--notificationCardWidth: 320px;
	--MI-notificationWidth: min(var(--notificationCardWidth), calc(100dvw - 2 * var(--MI-margin) - env(safe-area-inset-left, 0px) - env(safe-area-inset-right, 0px)));

	position: fixed;
	box-sizing: border-box;
	z-index: 3900000;
	padding-inline: calc(var(--MI-margin) + env(safe-area-inset-left, 0px)) calc(var(--MI-margin) + env(safe-area-inset-right, 0px));
	pointer-events: none;
	display: flex;
	gap: 8px;

	&.notificationsPosition_rightTop,
	&.notificationsPosition_rightBottom {
		--notificationSlideOffset: var(--MI-notificationWidth);
	}

	&.notificationsPosition_leftTop,
	&.notificationsPosition_leftBottom {
		--notificationSlideOffset: calc(-1 * var(--MI-notificationWidth));
	}

	&.notificationsPosition_leftTop {
		top: var(--MI-margin);
		left: 0;
	}

	&.notificationsPosition_rightTop {
		top: var(--MI-margin);
		right: 0;
	}

	&.notificationsPosition_leftBottom {
		bottom: calc(var(--MI-minBottomSpacing) + var(--MI-margin));
		left: 0;
	}

	&.notificationsPosition_rightBottom {
		bottom: calc(var(--MI-minBottomSpacing) + var(--MI-margin));
		right: 0;
	}

	&.notificationsStackAxis_vertical {
		&.notificationsPosition_leftTop,
		&.notificationsPosition_rightTop {
			flex-direction: column;
		}

		&.notificationsPosition_leftBottom,
		&.notificationsPosition_rightBottom {
			flex-direction: column-reverse;
		}
	}

	&.notificationsStackAxis_horizontal {
		width: 100%;
		flex-wrap: nowrap;

		&.notificationsPosition_leftTop,
		&.notificationsPosition_leftBottom {
			flex-direction: row;
		}

		&.notificationsPosition_rightTop,
		&.notificationsPosition_rightBottom {
			flex-direction: row-reverse;
		}
	}
}

.notification {
	width: var(--MI-notificationWidth);
	flex-shrink: 0;
	container-type: inline-size;
}

.poke {
	display: flex;
	flex-direction: column;
	justify-content: center;
	gap: 4px;
	width: 100%;
	height: 100%;
	box-sizing: border-box;
	padding: var(--notificationPadding);
	padding-inline-end: 38px;
	font-size: 14px;
	line-height: 20px;
	text-align: start;
	color: var(--MI_THEME-fg);

	&:focus-visible {
		outline: 2px solid var(--MI_THEME-focus);
		outline-offset: -2px;
	}
}

.pokeText {
	font-weight: 600;
	overflow: hidden;
	text-overflow: ellipsis;
	white-space: nowrap;
}

.pokeRoom {
	font-size: 0.85em;
	color: var(--MI_THEME-fgTransparentWeak);
	overflow: hidden;
	text-overflow: ellipsis;
	white-space: nowrap;
}

</style>

<style lang="scss">
@keyframes dev-ticker-blink {
	0% { opacity: 1; }
	50% { opacity: 0; }
	100% { opacity: 1; }
}

#botWarn {
	position: fixed;
	top: 0;
	left: 0;
	right: 0;
	bottom: 0;
	margin: auto;
	width: 100%;
	height: max-content;
	text-align: center;
	z-index: 2147483646;
	color: #ff0;
	background: rgba(0, 0, 0, 0.5);
	padding: 4px 7px;
	font-size: 14px;
	pointer-events: none;
	user-select: none;
}

#safemodeWarn {
	@extend #botWarn;
	z-index: 2147483647;
}

#devTicker {
	position: fixed;
	bottom: 0;
	left: 0;
	z-index: 2147483647;
	color: #ff0;
	background: rgba(0, 0, 0, 0.5);
	padding: 4px 5px;
	font-size: 14px;
	pointer-events: none;
	user-select: none;
}
</style>

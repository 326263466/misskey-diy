<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<Transition
	name="_popupMotion" :css="prefer.s.animation"
	appear @afterLeave="emit('closed')"
>
	<div
		v-if="showing"
		ref="rootEl"
		:class="$style.root"
		class="_popup _shadow"
		:style="{ zIndex, top: position && `${position.top}px`, left: position && `${position.left}px`, maxHeight: position?.maxHeight != null ? `${position.maxHeight}px` : undefined, visibility: position ? undefined : 'hidden' }"
		:role="interactive ? 'dialog' : undefined"
		:aria-label="interactive ? (user ? userName(user) : i18n.ts.userInfo) : undefined"
		:tabindex="interactive ? -1 : undefined"
		@mouseover="!interactive && emit('mouseover')"
		@mouseleave="!interactive && !menuShown && emit('mouseleave')"
	>
		<MkError v-if="error" @retry="fetchUser()"/>
		<div v-else-if="user != null">
			<div class="_imageContainer" :class="$style.banner">
				<img v-if="user.bannerUrl" class="_imageBackground" :src="prefer.s.disableShowingAnimatedImages ? getStaticImageUrl(user.bannerUrl) : user.bannerUrl" alt=""/>
			</div>
			<div :class="$style.actions">
				<MkFollowButton v-if="user.id !== $i?.id" :user="user" class="_imageOverlayButton" :class="[$style.action, $style.follow]" @update:user="sourceUser = $event"/>
				<button v-tooltip="i18n.ts.more" type="button" class="_button _imageOverlayButton" :class="[$style.action, $style.menu]" :aria-label="i18n.ts.more" @click="showMenu"><i class="ti ti-dots" aria-hidden="true"></i></button>
			</div>
			<div :class="$style.main">
				<MkA :to="userPage(user)" :class="$style.avatarLink">
					<MkAvatar :class="$style.avatar" :user="user" indicator/>
				</MkA>
				<div :class="$style.title">
					<div :class="$style.nameRow">
						<MkUserNameGroup :user="user" :class="$style.profileName">
							<MkA :class="$style.name" :to="userPage(user)"><MkUserName :user="user" :nowrap="true"/></MkA>
						</MkUserNameGroup>
						<MkUserRoles :user="user" compact/>
					</div>
					<div :class="$style.username">
						<MkAcct :user="user"/>
						<span v-if="$i && $i.id != user.id && user.isFollowed" :class="$style.followed">{{ i18n.ts.followsYou }}</span>
					</div>
					<MkUserWork :user="user" :class="$style.work"/>
				</div>
				<div :class="$style.description">
					<Mfm v-if="user.description" :class="$style.mfm" :text="user.description" :author="user"/>
					<span v-else :class="$style.noDescription">{{ i18n.ts.noAccountDescription }}</span>
				</div>
				<div :class="$style.status">
					<MkA :class="$style.statusItem" :to="userPage(user, 'notes')">
						<b>{{ number(user.notesCount) }}</b>{{ i18n.ts.notes }}
					</MkA>
					<button v-if="isFollowingVisibleForMe(user)" type="button" class="_button" :class="$style.statusItem" @click="showFollowDialog('following')">
						<b>{{ number(user.followingCount) }}</b>{{ i18n.ts.following }}
					</button>
					<button v-if="isFollowersVisibleForMe(user)" type="button" class="_button" :class="$style.statusItem" @click="showFollowDialog('followers')">
						<b>{{ number(user.followersCount) }}</b>{{ i18n.ts.followers }}
					</button>
				</div>
			</div>
		</div>
		<div v-else :class="$style.loading">
			<MkLoading/>
		</div>
	</div>
</Transition>
</template>

<script lang="ts" setup>
import { computed, nextTick, onMounted, onUnmounted, ref, shallowRef, useTemplateRef, watch } from 'vue';
import * as Misskey from 'misskey-js';
import MkFollowButton from '@/components/MkFollowButton.vue';
import MkUserWork from '@/components/MkUserWork.vue';
import MkUserNameGroup from '@/components/MkUserNameGroup.vue';
import MkUserRoles from '@/components/MkUserRoles.vue';
import { userName, userPage } from '@@/js/user.js';
import * as os from '@/os.js';
import { misskeyApi } from '@/utility/misskey-api.js';
import { calcDropdownPosition } from '@/utility/menu-position.js';
import type { MenuSide } from '@/utility/menu-position.js';
import { getUserMenu } from '@/utility/get-user-menu.js';
import number from '@/filters/number.js';
import { i18n } from '@/i18n.js';
import { prefer } from '@/preferences.js';
import { $i } from '@/i.js';
import { isFollowingVisibleForMe, isFollowersVisibleForMe } from '@/utility/isFfVisibleForMe.js';
import { openUserFollowDialog } from '@/utility/user-follow-dialog.js';
import { getStaticImageUrl } from '@/utility/media-proxy.js';
import { useUserStatistics } from '@/composables/use-user-statistics.js';
import { useUserStatisticsVisibility } from '@/composables/use-user-statistics-visibility.js';
import { useUserProfile } from '@/composables/use-user-profile.js';
import { usePopupDismissal } from '@/composables/use-popup-dismissal.js';
import { captureUserRemarkAccount, isUserRemarkAccountCurrent } from '@/composables/use-user-remark.js';

const props = withDefaults(defineProps<{
	showing: boolean;
	q: string | Misskey.entities.UserDetailed;
	source: HTMLElement;
	interactive?: boolean;
	closeOnBackdrop?: boolean;
}>(), {
	interactive: false,
	closeOnBackdrop: true,
});

const emit = defineEmits<{
	(ev: 'close'): void;
	(ev: 'closed'): void;
	(ev: 'mouseover'): void;
	(ev: 'mouseleave'): void;
}>();

const zIndex = os.claimZIndex('middle');
const rootEl = useTemplateRef('rootEl');
const sourceUser = ref<Misskey.entities.UserDetailed | null>(null);
const user = useUserProfile(sourceUser);
useUserStatistics(sourceUser, { active: useUserStatisticsVisibility(rootEl, computed(() => props.showing)) });
const position = shallowRef<{ top: number; left: number; side: MenuSide; maxHeight: number | null }>();
const error = ref(false);
let menuShown = false;
let keepOpenAfterMenu = false;
let profileRevision = 0;

function showFollowDialog(type: 'following' | 'followers'): void {
	const target = user.value;
	if (!props.showing || target == null) return;
	emit('close');
	openUserFollowDialog(target, type);
}

function resumeHoverDismissal(): void {
	if (props.interactive) return;
	void nextTick(() => {
		if (props.showing && !menuShown && rootEl.value && !rootEl.value.matches(':hover') && !props.source.matches(':hover')) emit('mouseleave');
	});
}

function showMenu(ev: PointerEvent) {
	if (!props.showing || user.value == null || menuShown) return;
	const { menu, cleanup } = getUserMenu(user.value);
	menuShown = true;
	keepOpenAfterMenu = false;
	let actioned = false;
	if (!props.interactive) emit('mouseover');
	os.popupMenu(menu, ev.currentTarget ?? ev.target, {
		onAction: () => {
			if (actioned) return;
			actioned = true;
			if (props.showing && !keepOpenAfterMenu) emit('close');
		},
		onBackdropClick: onOutsideClick,
	}).finally(() => {
		menuShown = false;
		cleanup();
		if (!actioned || keepOpenAfterMenu) resumeHoverDismissal();
	});
}

async function fetchUser() {
	if (!props.showing) return;
	const request = ++profileRevision;
	const target = props.q;
	if (typeof target === 'object') {
		sourceUser.value = target;
		error.value = false;
	} else {
		const query: Misskey.entities.UsersShowRequest = target.startsWith('@') ?
			Misskey.acct.parse(target.substring(1)) :
			{ userId: target };
		const account = captureUserRemarkAccount();

		try {
			// @ts-expect-error payloadの引数側の型が正常に解決されない
			const res = await misskeyApi('users/show', query, account?.token ?? null);
			if (!props.showing || profileRevision !== request || props.q !== target) return;
			sourceUser.value = isUserRemarkAccountCurrent(account) ? res : { ...res, memo: null };
			error.value = false;
		} catch {
			if (props.showing && profileRevision === request && props.q === target) error.value = true;
		}
	}
}

watch(() => [props.q, props.showing] as const, ([, showing]) => {
	profileRevision++;
	if (!showing) return;
	position.value = undefined;
	sourceUser.value = null;
	error.value = false;
	void fetchUser();
}, { immediate: true, flush: 'sync' });

function setPosition() {
	const card = rootEl.value;
	if (!card || !props.showing || !props.source.isConnected) return;
	const anchor = props.source.getBoundingClientRect();
	const visual = window.visualViewport;
	const viewport = { width: visual?.width ?? window.innerWidth, height: visual?.height ?? window.innerHeight, offsetTop: visual?.offsetTop ?? 0, offsetLeft: visual?.offsetLeft ?? 0 };
	// 资料未返回时用空间较大的一侧，避免按加载提示的高度选边，随后又翻转。
	const moreRoomBelow = viewport.height + viewport.offsetTop - anchor.bottom > anchor.top - viewport.offsetTop;
	const initialSide = position.value?.side ?? (user.value == null && !error.value && moreRoomBelow ? 'bottom' : 'top');
	const { left, top, side, maxHeight } = calcDropdownPosition({ width: card.offsetWidth, height: card.scrollHeight }, anchor, viewport, {
		initialSide, initialAlign: 'center', allowSideFlip: false, keepAnchorVisible: true,
	});
	position.value = { left: left + window.scrollX, top: top + window.scrollY, side, maxHeight };
}

watch([() => props.q, () => user.value != null, error], setPosition, { flush: 'post' });

function onOutsideClick(event: MouseEvent) {
	if (!props.showing || !props.closeOnBackdrop) return;
	const target = event.target as Node | null;
	if (rootEl.value?.contains(target) || props.source.contains(target)) {
		if (menuShown) keepOpenAfterMenu = true;
		return;
	}
	if (menuShown) {
		if (!(target instanceof Element && target.classList.contains('_modalBg'))) return;
		// 菜单遮罩覆盖了卡片，用视口坐标判断点击是否仍在卡片或触发元素内。
		const inside = [rootEl.value, props.source].some(element => {
			if (element == null) return false;
			const rect = element.getBoundingClientRect();
			return event.clientX >= rect.left && event.clientX < rect.right && event.clientY >= rect.top && event.clientY < rect.bottom;
		});
		if (inside) {
			keepOpenAfterMenu = true;
			return;
		}
	}
	emit('close');
}

usePopupDismissal({
	element: () => rootEl.value,
	isShowing: () => props.showing,
	useHistory: () => props.interactive,
	onEscape: () => {
		if (menuShown) return false;
		if (props.interactive) props.source.focus({ preventScroll: true });
		emit('close');
		return true;
	},
	onClickOutside: onOutsideClick,
});

const ro = new ResizeObserver(setPosition);

onMounted(() => {
	if (!props.showing) { emit('closed'); return; }
	if (rootEl.value) ro.observe(rootEl.value);
	ro.observe(props.source);
	setPosition();
	window.addEventListener('resize', setPosition);
	window.addEventListener('scroll', setPosition, true);
	window.visualViewport?.addEventListener('resize', setPosition);
	window.visualViewport?.addEventListener('scroll', setPosition);
	nextTick(() => {
		if (props.interactive) rootEl.value?.focus({ preventScroll: true });
	});
});

onUnmounted(() => {
	ro.disconnect();
	window.removeEventListener('resize', setPosition);
	window.removeEventListener('scroll', setPosition, true);
	window.visualViewport?.removeEventListener('resize', setPosition);
	window.visualViewport?.removeEventListener('scroll', setPosition);
});
</script>

<style lang="scss" module>
.root {
	position: absolute;
	box-sizing: border-box;
	width: min(300px, calc(100vw - 32px));
	max-height: calc(100dvh - 32px);
	overflow: auto;
	overscroll-behavior: contain;
}

.loading {
	display: grid;
	place-items: center;
	min-height: min(14rem, calc(100dvh - 32px));
}

.banner {
	height: 84px;
	background: linear-gradient(135deg, color-mix(in srgb, var(--MI_THEME-accent) 55%, var(--MI_THEME-popup)), color-mix(in srgb, var(--MI_THEME-accent) 20%, var(--MI_THEME-popup)));
}

.main {
	padding: 0 var(--MI-cardPadding) var(--MI-cardPadding);
}

.avatarLink {
	position: relative;
	z-index: 1;
	display: block;
	width: fit-content;
	margin-top: -32px;
}

.avatar {
	display: block;
	width: 64px;
	height: 64px;
	box-shadow: 0 0 0 3px var(--MI_THEME-popup);
}

.title {
	margin-top: 10px;
	min-width: 0;
}

.nameRow {
	display: flex;
	flex-wrap: wrap;
	align-items: center;
	gap: var(--MI-userIdentityGap);
	min-width: 0;
}

.profileName > .name {
	display: block;
	flex: 0 1 auto;
	min-width: 0;
	max-width: 100%;
	color: inherit;
	font-family: inherit;
	font-size: inherit;
	font-weight: bold;
	overflow: hidden;
	white-space: nowrap;
	text-overflow: ellipsis;
}

.profileName {
	font-size: 1.05em;
}

.username {
	display: flex;
	flex-wrap: wrap;
	align-items: center;
	gap: var(--MI-userIdentityGap);
	margin-top: 2px;
	font-size: .85em;
	color: var(--MI_THEME-fgTransparentWeak);
}

.followed {
	padding: 1px 6px;
	border-radius: 4px;
	font-size: .9em;
	color: var(--MI_THEME-fgTransparent);
	background: var(--MI_THEME-buttonBg);
}

.work {
	margin-top: 6px;
}

.description {
	margin-top: 10px;
	font-size: .9em;
	line-height: 1.6;
	color: var(--MI_THEME-fgTransparent);
}

.mfm {
	display: -webkit-box;
	-webkit-line-clamp: 3;
	-webkit-box-orient: vertical;
	overflow: hidden;
}

.noDescription {
	color: var(--MI_THEME-fgTransparentWeak);
}

.status {
	display: flex;
	flex-wrap: wrap;
	gap: 4px 16px;
	margin-top: 12px;
	padding-top: 12px;
	border-top: var(--MI-divider);
	font-size: .85em;
}

.statusItem {
	color: var(--MI_THEME-fgTransparentWeak);
	font: inherit;
	text-align: inherit;

	b {
		margin-right: 4px;
		color: var(--MI_THEME-fg);
		font-variant-numeric: tabular-nums;
	}

	&:hover {
		color: var(--MI_THEME-fg);
	}
}

// 与源码一致，操作按钮浮在横幅右上角。
.actions {
	position: absolute;
	top: 8px;
	right: 8px;
	z-index: 2;
	display: flex;
	align-items: center;
	gap: 6px;
}

.actions > .action.action {
	height: 26px;
	border-radius: 999px;
	font-size: 12px;
}

.actions > .follow.follow {
	min-width: 56px;
	padding: 0 12px;
}

.actions > .menu.menu {
	display: inline-grid;
	place-items: center;
	width: 26px;
	font-size: 14px;
}
</style>

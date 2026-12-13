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
		@mouseleave="!interactive && emit('mouseleave')"
	>
		<MkError v-if="error" @retry="fetchUser()"/>
		<div v-else-if="user != null">
			<div class="_imageContainer" :class="$style.banner">
				<img v-if="user.bannerUrl" class="_imageBackground" :src="prefer.s.disableShowingAnimatedImages ? getStaticImageUrl(user.bannerUrl) : user.bannerUrl" alt=""/>
			</div>
			<MkFollowButton v-if="user.id !== $i?.id" :user="user" :class="$style.follow" @update:user="sourceUser = $event"/>
			<div :class="$style.main">
				<header :class="$style.header">
					<MkA :to="userPage(user)" :class="$style.avatarLink">
						<MkAvatar :class="$style.avatar" :user="user" imageOnly/>
					</MkA>
					<div :class="$style.title">
						<div :class="$style.nameRow">
							<MkUserNameGroup :user="user" :class="$style.profileName">
								<MkA :class="$style.name" :to="userPage(user)"><MkUserName :user="user" :nowrap="true"/></MkA>
							</MkUserNameGroup>
							<MkUserRoles :user="user" compact :class="$style.roles"/>
						</div>
						<div :class="$style.username">
							<MkAcct :user="user"/>
							<span v-if="$i && $i.id != user.id && user.isFollowed" :class="$style.followed">{{ i18n.ts.followsYou }}</span>
						</div>
					</div>
				</header>
				<dl v-if="jobTitle || company || user.description" :class="$style.details">
					<template v-if="jobTitle">
						<dt>{{ i18n.ts._profile.jobTitle }}</dt>
						<dd>{{ jobTitle }}</dd>
					</template>
					<template v-if="company">
						<dt>{{ i18n.ts._profile.company }}</dt>
						<dd>{{ company }}</dd>
					</template>
					<template v-if="user.description">
						<dt>{{ i18n.ts._profile.description }}</dt>
						<dd><Mfm :text="user.description" :author="user"/></dd>
					</template>
				</dl>
				<div :class="$style.status">
					<MkA :class="$style.statusItem" :to="userPage(user, 'notes')">
						<b>{{ number(user.notesCount) }}</b><span>{{ i18n.ts.notes }}</span>
					</MkA>
					<button v-if="isFollowingVisibleForMe(user)" type="button" class="_button" :class="$style.statusItem" @click="showFollowDialog('following')">
						<b>{{ number(user.followingCount) }}</b><span>{{ i18n.ts.following }}</span>
					</button>
					<button v-if="isFollowersVisibleForMe(user)" type="button" class="_button" :class="$style.statusItem" @click="showFollowDialog('followers')">
						<b>{{ number(user.followersCount) }}</b><span>{{ i18n.ts.followers }}</span>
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
import MkUserNameGroup from '@/components/MkUserNameGroup.vue';
import MkUserRoles from '@/components/MkUserRoles.vue';
import { userName, userPage } from '@@/js/user.js';
import * as os from '@/os.js';
import { misskeyApi } from '@/utility/misskey-api.js';
import { calcDropdownPosition } from '@/utility/menu-position.js';
import type { MenuSide } from '@/utility/menu-position.js';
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
const jobTitle = computed(() => user.value?.jobTitle?.trim() || '');
const company = computed(() => user.value?.company?.trim() || '');
useUserStatistics(sourceUser, { active: useUserStatisticsVisibility(rootEl, computed(() => props.showing)) });
const position = shallowRef<{ top: number; left: number; side: MenuSide; maxHeight: number | null }>();
const error = ref(false);
let profileRevision = 0;

function showFollowDialog(type: 'following' | 'followers'): void {
	const target = user.value;
	if (!props.showing || target == null) return;
	emit('close');
	openUserFollowDialog(target, type);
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
		initialSide, initialAlign: 'center', keepAnchorVisible: true,
	});
	position.value = { left: left + window.scrollX, top: top + window.scrollY, side, maxHeight };
}

watch([() => props.q, () => user.value != null, error], setPosition, { flush: 'post' });

function onOutsideClick(event: MouseEvent) {
	if (!props.showing || !props.closeOnBackdrop) return;
	const target = event.target as Node | null;
	if (props.source.contains(target)) return;
	emit('close');
}

usePopupDismissal({
	element: () => rootEl.value,
	isShowing: () => props.showing,
	useHistory: () => props.interactive,
	onEscape: () => {
		if (props.interactive) props.source.focus({ preventScroll: true });
		emit('close');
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
	width: min(296px, calc(100vw - 32px));
	max-height: calc(100dvh - 32px);
	overflow: auto;
	scrollbar-width: none;
	overscroll-behavior: contain;
	font-size: .9rem;
}

.loading {
	display: grid;
	place-items: center;
	min-height: min(12rem, calc(100dvh - 32px));
}

.banner {
	position: relative;
	height: 80px;
	background: var(--MI-userBannerBg);
}

.main {
	padding: 0 16px 8px;
}

.header {
	position: relative;
	z-index: 1;
	margin-top: -27px;
}

.avatarLink {
	display: block;
	width: fit-content;
}

.avatar {
	display: block;
	width: 54px;
	height: 54px;
	box-shadow: 0 0 0 3px var(--MI_THEME-popup), 0 4px 12px color-mix(in srgb, var(--MI_THEME-shadow) 14%, transparent);
}

.title {
	margin-top: 6px;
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
	color: var(--MI_THEME-fgHighlighted);
	font-family: inherit;
	font-size: inherit;
	font-weight: 700;
	line-height: 1.3;
	overflow: hidden;
	white-space: nowrap;
	text-overflow: ellipsis;

	&:hover {
		text-decoration: underline;
	}
}

.profileName {
	font-size: 1rem;
}

.nameRow > .roles {
	--MI-roleBadgeBg: transparent;
	--MI-roleBadgeWarmBg: transparent;
	font-size: .85rem;
}

.username {
	display: flex;
	flex-wrap: wrap;
	align-items: center;
	gap: var(--MI-userIdentityGap);
	margin-top: 4px;
	overflow-wrap: anywhere;
	color: var(--MI_THEME-fgTransparentWeak);
}

.followed {
	padding: 1px 6px;
	border-radius: 4px;
	color: var(--MI_THEME-fgTransparent);
	background: var(--MI_THEME-buttonBg);
}

.details {
	display: grid;
	grid-template-columns: fit-content(36%) minmax(0, 1fr);
	gap: 4px 8px;
	margin: 10px 0 0;
	line-height: 1.55;
	color: var(--MI_THEME-fgTransparent);
	overflow-wrap: anywhere;

	> dt { color: var(--MI_THEME-fgTransparentWeak); }
	> dd { margin: 0; }
}

.status {
	display: grid;
	grid-auto-flow: column;
	grid-auto-columns: minmax(0, 1fr);
	gap: 4px;
	margin-top: 8px;
	padding-top: 6px;
	border-top: var(--MI-divider);
}

.status > .statusItem {
	display: flex;
	flex-direction: column;
	align-items: center;
	gap: 2px;
	min-width: 0;
	color: var(--MI_THEME-fgTransparentWeak);
	font: inherit;
	text-align: center;
	overflow-wrap: anywhere;

	b {
		color: var(--MI_THEME-fg);
		font-variant-numeric: tabular-nums;
	}

	&:hover {
		color: var(--MI_THEME-fg);
	}
}

.root .follow.follow {
	position: absolute;
	top: 8px;
	right: 8px;
	z-index: 2;
	min-width: 0;
	height: 26px;
	padding: 0 6px;
	font-size: 12px;
}
</style>

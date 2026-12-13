<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<aside :class="$style.root" :aria-label="title">
	<img :class="$style.illustration" :src="fistUrl" alt="">
	<div :class="$style.main">
		<div :class="$style.title">{{ title }}</div>
		<div :class="$style.description"><strong>{{ description.record }}</strong><span>{{ i18n.ts._promotionBanner.descriptionSeparator }}</span><strong>{{ description.share }}</strong><span>{{ i18n.ts._promotionBanner.descriptionSeparator }}</span><strong>{{ description.fun }}</strong><span>{{ description.tail }}</span></div>
	</div>
	<div :class="$style.flight" aria-hidden="true"><img :src="planeUrl" alt=""></div>
	<div :class="$style.actions">
		<template v-if="isVisitor">
			<a v-if="resolvedAppDownloadUrl" :class="[$style.action, $style.group]" :href="resolvedAppDownloadUrl" target="_blank" rel="noopener noreferrer" @click="confirmExternalLink" @auxclick="confirmExternalLink">
				<span :class="$style.actionContent"><span :class="$style.actionLabel"><i class="ti ti-download" aria-hidden="true"></i>{{ i18n.ts._promotionBanner.downloadApp }}</span></span>
			</a>
			<button v-else-if="canRegister" type="button" class="_button" :class="[$style.action, $style.group]" @click="openAuth('signin')">
				<span :class="$style.actionContent"><span :class="$style.actionLabel"><i class="ti ti-login" aria-hidden="true"></i>{{ i18n.ts._promotionBanner.signin }}</span></span>
			</button>
			<button v-if="resolvedAppDownloadUrl" type="button" class="_button" :class="[$style.action, $style.download]" @click="openAuth('signin')">
				<span :class="$style.actionContent"><span :class="$style.actionLabel"><i class="ti ti-login" aria-hidden="true"></i>{{ canRegister ? i18n.ts._promotionBanner.signinOrSignup : i18n.ts._promotionBanner.signin }}</span></span>
			</button>
			<button v-else-if="canRegister" type="button" class="_button" :class="[$style.action, $style.download]" @click="openAuth('signup')">
				<span :class="$style.actionContent"><span :class="$style.actionLabel"><i class="ti ti-user-plus" aria-hidden="true"></i>{{ i18n.ts._promotionBanner.signup }}</span></span>
			</button>
			<button v-else type="button" class="_button" :class="[$style.action, $style.download]" @click="openAuth('signin')">
				<span :class="$style.actionContent"><span :class="$style.actionLabel"><i class="ti ti-login" aria-hidden="true"></i>{{ i18n.ts._promotionBanner.signin }}</span></span>
			</button>
		</template>
		<template v-else>
			<button v-if="resolvedGroupChatRoomId" type="button" class="_button" :class="[$style.action, resolvedAppDownloadUrl ? $style.group : $style.download]" @click="joinGroup">
				<span :class="$style.actionContent"><span :class="$style.actionLabel"><i class="ti ti-messages" aria-hidden="true"></i>{{ i18n.ts._promotionBanner.joinGroup }}</span></span>
			</button>
			<a v-if="resolvedAppDownloadUrl" :class="[$style.action, $style.download]" :href="resolvedAppDownloadUrl" target="_blank" rel="noopener noreferrer" @click="confirmExternalLink" @auxclick="confirmExternalLink">
				<span :class="$style.actionContent"><span :class="$style.actionLabel"><i class="ti ti-download" aria-hidden="true"></i>{{ i18n.ts._promotionBanner.downloadApp }}</span></span>
			</a>
		</template>
	</div>
	<button type="button" class="_button" :class="$style.close" :aria-label="i18n.ts.close" @click="close"><i class="ti ti-x" aria-hidden="true"></i></button>
</aside>
</template>

<script lang="ts" setup>
import { computed } from 'vue';
import fistUrl from '../../assets/promotion-fist.png';
import planeUrl from '../../assets/promotion-plane.svg';
import { i18n } from '@/i18n.js';
import * as os from '@/os.js';
import { miLocalStorage } from '@/local-storage.js';
import { instance } from '@/instance.js';
import { mainRouter } from '@/router.js';
import { openAuthentication } from '@/utility/authentication-dialog.js';
import type { AuthenticationMode } from '@/utility/authentication-dialog.js';
import { confirmExternalLink } from '@/utility/external-link.js';
import { normalizePromotionRoomId, normalizePromotionUrl } from '@/utility/promotion-banner.js';

const props = withDefaults(defineProps<{
	mode?: 'member' | 'visitor';
	appDownloadUrl?: string | null;
	groupChatRoomId?: string | null;
}>(), {
	mode: 'member',
	appDownloadUrl: undefined,
	groupChatRoomId: undefined,
});

const emit = defineEmits<{
	(ev: 'closed'): void;
}>();

const zIndex = os.claimZIndex('low');
const isVisitor = computed(() => props.mode === 'visitor');
const canRegister = computed(() => !instance.disableRegistration);
const resolvedAppDownloadUrl = computed(() => normalizePromotionUrl(props.appDownloadUrl === undefined ? instance.appDownloadUrl : props.appDownloadUrl));
const resolvedGroupChatRoomId = computed(() => normalizePromotionRoomId(props.groupChatRoomId === undefined ? instance.communityGroupChatRoomId : props.groupChatRoomId));
const title = computed(() => instance.name?.trim() || (isVisitor.value ? i18n.ts._promotionBanner.visitorTitle : i18n.ts._promotionBanner.title));
const description = computed(() => isVisitor.value ? {
	record: i18n.ts._promotionBanner.visitorDescriptionRecord,
	share: i18n.ts._promotionBanner.visitorDescriptionShare,
	fun: i18n.ts._promotionBanner.visitorDescriptionFun,
	tail: i18n.ts._promotionBanner.visitorDescriptionTail,
} : {
	record: i18n.ts._promotionBanner.descriptionRecord,
	share: i18n.ts._promotionBanner.descriptionShare,
	fun: i18n.ts._promotionBanner.descriptionFun,
	tail: i18n.ts._promotionBanner.descriptionTail,
});

function close() {
	miLocalStorage.setItem(isVisitor.value ? 'neverShowVisitorPromotionBanner' : 'neverShowDonationInfo', 'true');
	emit('closed');
}

function joinGroup() {
	const roomId = resolvedGroupChatRoomId.value;
	if (!roomId) return;
	mainRouter.push('/chat/room/:roomId', { params: { roomId } });
}

function openAuth(mode: AuthenticationMode) {
	void openAuthentication(mode);
}
</script>

<style lang="scss" module>
.root {
	// The campaign artwork deliberately keeps the reference banner's brand palette.
	--banner-start: #4054bd;
	--banner-end: #35499f;
	--banner-text: #fff;
	--banner-highlight: #ffe86b;
	--banner-marker: #0006;
	--banner-ink: #252525;
	--banner-close: #27366f;
	--banner-shadow: #0000004d;
	position: fixed;
	z-index: v-bind(zIndex);
	bottom: calc(var(--MI-minBottomSpacing, 0px) + max(28px, env(safe-area-inset-bottom)));
	left: 0;
	right: 0;
	margin: auto;
	box-sizing: border-box;
	width: calc(100% - var(--MI-margin) * 2);
	max-width: 720px;
	min-height: 112px;
	display: flex;
	align-items: center;
	gap: 14px;
	padding: 22px 30px 22px 26px;
	border-radius: 26px;
	background: linear-gradient(110deg, var(--banner-start), var(--banner-end));
	color: var(--banner-text);
	box-shadow: 0 0 15px var(--banner-shadow);
}

.illustration {
	flex: 0 0 64px;
	width: 64px;
	height: 64px;
	object-fit: contain;
}

.main {
	position: relative;
	z-index: 1;
	flex: 1;
	min-width: 0;
}

.title {
	margin-bottom: 5px;
	font-size: 22px;
	font-weight: 900;
	line-height: 1.25;
	overflow-wrap: anywhere;
}

.description {
	font-size: 13px;
	font-weight: 700;
	line-height: 1.65;
	overflow-wrap: anywhere;

	strong {
		position: relative;
		display: inline;
		isolation: isolate;
		padding: 0 2px;
		white-space: nowrap;
		color: var(--banner-highlight);
		font-size: 14px;
		font-weight: 900;

		&::after {
			content: '';
			position: absolute;
			z-index: -1;
			left: 0;
			width: 100%;
			bottom: -5%;
			height: 60%;
			background: var(--banner-marker);
			transform: rotate(-6deg);
			border-radius: 4px;
		}
	}
}

.flight {
	position: absolute;
	left: 50.5%;
	top: -10px;
	width: 160px;
	height: 112px;
	pointer-events: none;

	img {
		display: block;
		width: 100%;
		height: 100%;
	}
}

.actions {
	position: relative;
	z-index: 1;
	display: flex;
	align-items: stretch;
	gap: 8px;
	flex: 0 0 auto;
}

.root .action {
	--action-bg: transparent;
	--action-border: color-mix(in srgb, var(--banner-text) 85%, transparent);
	position: relative;
	isolation: isolate;
	display: inline-flex;
	align-items: center;
	justify-content: center;
	box-sizing: border-box;
	width: 131px;
	min-height: 42px;
	padding: 6px 9px;
	border: 0;
	border-radius: 13px 7px 7px 13px;
	font-size: 14px;
	font-weight: 800;
	line-height: 1.4;
	text-decoration: none;

	&::before {
		content: '';
		position: absolute;
		inset: 0;
		z-index: -1;
		pointer-events: none;
		border: 1px solid var(--action-border);
		border-radius: inherit;
		background: var(--action-bg);
		transform: skewX(-10deg);
	}

	i {
		--MI-iconScale: 1;
		font-size: 19px;
		font-weight: normal;
	}

	&:not(:disabled):hover {
		text-decoration: none;
	}
}

.actionContent {
	display: flex;
	flex-direction: column;
	align-items: center;
}

.actionLabel {
	display: inline-flex;
	align-items: center;
	justify-content: center;
	gap: 7px;
}

.root .group {
	color: var(--banner-text);
}

.root .download {
	--action-bg: var(--banner-text);
	--action-border: var(--banner-text);
	color: var(--banner-ink);
	border-radius: 8px 13px 13px 8px;
}

.root .close {
	position: absolute;
	top: 0;
	right: 0;
	display: grid;
	place-items: center;
	width: 31px;
	height: 30px;
	border-radius: 0 10px 0 38px;
	background: var(--banner-close);
	color: var(--banner-text);
	font-size: 12px;
	padding: 0 0 5px 5px;
	--MI-iconScale: 1;
}

.root .action,
.root .close {
	&:focus-visible {
		outline: 2px solid var(--banner-text);
		outline-offset: 4px;
	}
}

@media (max-width: 620px) {
	.root {
		flex-wrap: wrap;
		gap: 12px;
		padding: 18px;
		border-radius: 22px;
	}

	.illustration {
		flex-basis: 52px;
		width: 52px;
		height: 52px;
	}

	.title {
		font-size: 20px;
		padding-right: 8px;
	}

	.description {
		font-size: 12px;

		strong {
			font-size: 13px;
		}
	}

	.flight {
		display: none;
	}

	.actions {
		width: 100%;
		gap: 12px;
	}

	.root .action {
		flex: 1;
		width: 0;
		font-size: 14px;
		min-height: 42px;
	}
}
</style>

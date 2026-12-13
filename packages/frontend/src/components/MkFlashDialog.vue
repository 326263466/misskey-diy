<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<MkModalWindow
	ref="dialogEl"
	:width="400"
	:returnFocusTo="returnFocusTo"
	:useHistory="useHistory"
	@close="close"
	@esc="close"
	@closed="emit('closed')"
>
	<template #header>{{ title }}</template>
	<template v-if="flash" #headerActions>
		<button type="button" class="_button" :class="$style.headerIconBtn" :disabled="restarting" :aria-label="i18n.ts._play.restart" :title="i18n.ts._play.restart" @click="restart"><i class="ti ti-refresh" :class="{ [$style.spinning]: restarting }" aria-hidden="true"></i></button>
		<button type="button" class="_button" :class="$style.headerIconBtn" :aria-label="i18n.ts.more" :title="i18n.ts.more" aria-haspopup="menu" @click="showMenu"><i class="ti ti-dots" aria-hidden="true"></i></button>
	</template>
	<div :class="$style.content">
		<div :class="[$style.stage, { [$style.centered]: error || loading }]">
			<MkError v-if="error" @retry="fetchFlash"/>
			<MkLoading v-else-if="loading"/>
			<MkFlashRunner v-else-if="flash" ref="runnerEl" :flash="flash" inlineDialogs/>
		</div>
		<div v-if="flash" :class="$style.metaBar">
			<MkA :to="userPage(flash.user)" :class="$style.author" @click="close">
				<MkAvatar :user="flash.user" :class="$style.avatar" :link="false"/>
				<MkUserName :user="flash.user" :class="$style.authorName" :nowrap="true"/>
			</MkA>
			<button type="button" class="_button" :class="[$style.likeBtn, { [$style.liked]: flash.isLiked }]" :aria-label="flash.isLiked ? i18n.ts.unlike : i18n.ts.like" :aria-pressed="flash.isLiked ?? false" :disabled="liking" @click="toggleLike">
				<i :class="flash.isLiked ? 'ti ti-heart-filled' : 'ti ti-heart'" aria-hidden="true"></i>
				<span :class="$style.count">{{ flash.likedCount }}</span>
			</button>
		</div>
	</div>
</MkModalWindow>
</template>

<script lang="ts" setup>
import { computed, defineAsyncComponent, onBeforeUnmount, ref, useTemplateRef, watch } from 'vue';
import type * as Misskey from 'misskey-js';
import { userPage } from '@@/js/user.js';
import MkFlashRunner from '@/components/MkFlashRunner.vue';
import MkModalWindow from '@/components/MkModalWindow.vue';
import { $i } from '@/i.js';
import { i18n } from '@/i18n.js';
import { navigationIcons } from '@/navigation-icons.js';
import * as os from '@/os.js';
import { misskeyApi } from '@/utility/misskey-api.js';
import { getFlashMenu, shareFlash, toggleFlashLike } from '@/utility/flash-actions.js';
import type { MenuItem } from '@/types/menu.js';
import { useRouter } from '@/router.js';
import { useGlobalEvent } from '@/events.js';

const props = withDefaults(defineProps<{
	flashId: string;
	initialFlash?: Misskey.entities.Flash;
	returnFocusTo?: HTMLElement | null;
	useHistory?: boolean;
}>(), {
	useHistory: true,
});

const emit = defineEmits<{
	(event: 'closed'): void;
	(event: 'loaded', flash: Misskey.entities.Flash): void;
}>();

const dialogEl = useTemplateRef('dialogEl');
const runnerEl = useTemplateRef('runnerEl');
const router = useRouter();
const openedPath = router.getCurrentFullPath();
const flash = ref<Misskey.entities.Flash | null>(null);
const title = computed(() => flash.value?.title ?? props.initialFlash?.title ?? i18n.ts.play);
const loading = ref(true);
const error = ref<unknown>(null);
const closing = ref(false);
const liking = ref(false);
const restarting = ref(false);
const sourceOpen = ref(false);
const isOwner = computed(() => $i != null && $i.id === flash.value?.userId);
let request = 0;
let controller: AbortController | null = null;
let sourcePopup: { dispose: () => void } | null = null;
let restartTimer: number | undefined;

function disposeSource() {
	sourcePopup?.dispose();
	sourcePopup = null;
	sourceOpen.value = false;
}

async function fetchFlash() {
	if (closing.value) return;
	const sequence = ++request;
	controller?.abort();
	controller = new AbortController();
	loading.value = true;
	error.value = null;
	flash.value = null;
	disposeSource();
	try {
		const result = await misskeyApi('flash/show', { flashId: props.flashId }, undefined, controller.signal);
		if (closing.value || sequence !== request) return;
		// Keep counts and edits in the originating card in sync with the running app.
		if (props.initialFlash?.id === result.id) Object.assign(props.initialFlash, result);
		flash.value = props.initialFlash?.id === result.id ? props.initialFlash : result;
		emit('loaded', flash.value);
	} catch (err) {
		if (!closing.value && sequence === request) {
			error.value = err;
		}
	} finally {
		if (sequence === request) loading.value = false;
	}
}

async function restart() {
	if (!flash.value || closing.value || restarting.value) return;
	restarting.value = true;
	window.clearTimeout(restartTimer);
	const startedAt = Date.now();
	try {
		await runnerEl.value?.run();
	} finally {
		const remain = Math.max(0, 320 - (Date.now() - startedAt));
		restartTimer = window.setTimeout(() => {
			restarting.value = false;
			restartTimer = undefined;
		}, remain);
	}
}

function close() {
	if (closing.value) return;
	closing.value = true;
	request++;
	controller?.abort();
	window.clearTimeout(restartTimer);
	restarting.value = false;
	runnerEl.value?.stop();
	disposeSource();
	dialogEl.value?.close();
}

function openSource(returnFocusTo: HTMLElement | null) {
	if (!flash.value || !isOwner.value || sourceOpen.value || closing.value) return;
	sourceOpen.value = true;
	const popup = os.popup(defineAsyncComponent(() => import('@/components/MkFlashSourceDialog.vue')), {
		flash: flash.value,
		returnFocusTo,
	}, {
		closed: () => {
			popup.dispose();
			if (sourcePopup === popup) {
				sourcePopup = null;
				sourceOpen.value = false;
			}
		},
		edit: () => {
			if (!flash.value || !isOwner.value) return;
			const id = flash.value.id;
			close();
			router.push('/play/:id/edit', { params: { id } });
		},
	});
	sourcePopup = popup;
}

async function toggleLike(event: MouseEvent) {
	if (!flash.value || liking.value || closing.value) return;
	liking.value = true;
	try {
		await toggleFlashLike(flash.value, event);
	} finally {
		liking.value = false;
	}
}

function showMenu(event: MouseEvent) {
	if (!flash.value || closing.value) return;
	const anchor = event.currentTarget instanceof HTMLElement ? event.currentTarget : null;
	const currentFlash = flash.value;
	const items: MenuItem[] = [
		{
			icon: navigationIcons.share,
			text: i18n.ts.share,
			action: () => shareFlash(currentFlash),
		},
		...(isOwner.value ? [{
			icon: 'ti ti-code',
			text: i18n.ts.sourceCode,
			action: () => openSource(anchor),
		}] : []),
		...getFlashMenu(currentFlash, router, { beforeLeave: close, onDeleted: close }),
	];
	os.popupMenu(items, event.currentTarget, { anchorAlign: 'end' });
}

watch(() => props.flashId, fetchFlash, { immediate: true });
router.useListener('change', ({ fullPath }) => { if (fullPath !== openedPath) close(); });
useGlobalEvent('flashDeleted', id => { if (id === props.flashId) close(); });
onBeforeUnmount(() => {
	closing.value = true;
	request++;
	controller?.abort();
	window.clearTimeout(restartTimer);
	disposeSource();
});
</script>

<style lang="scss" module>
.headerIconBtn {
	display: grid;
	place-items: center;
	width: 32px;
	height: 32px;
	border-radius: var(--MI-radius);
	color: var(--MI_THEME-fgTransparent);
	font-size: 1rem;
	transition: background-color .15s ease, color .15s ease;

	&:hover {
		background: var(--MI_THEME-panelHighlight);
		color: var(--MI_THEME-fg);
	}

	&:focus-visible {
		outline: 2px solid var(--MI_THEME-focus);
		outline-offset: 2px;
	}
}

.content {
	display: flex;
	flex-direction: column;
}

.stage {
	padding: 20px;
	box-sizing: border-box;
}

.centered {
	min-height: 120px;
	display: grid;
	place-items: center;
}

.metaBar {
	display: flex;
	align-items: center;
	justify-content: space-between;
	gap: 12px;
	min-width: 0;
	padding: 10px 20px 14px;
	border-top: var(--MI-divider);
}

.author {
	display: inline-flex;
	align-items: center;
	gap: 6px;
	min-width: 0;
	flex: 1 1 auto;
	overflow: hidden;
	color: var(--MI_THEME-fgTransparentWeak);
	font-size: .88rem;
	text-decoration: none;
	transition: color .15s ease;

	&:hover {
		color: var(--MI_THEME-fg);
		text-decoration: none;
	}

	&:focus-visible {
		outline: 2px solid var(--MI_THEME-focus);
		outline-offset: 2px;
		border-radius: var(--MI-radius);
	}
}

.authorName {
	min-width: 0;
	overflow: hidden;
	text-overflow: ellipsis;
	white-space: nowrap;
}

.avatar {
	flex-shrink: 0;
	width: 20px;
	height: 20px;
}

.likeBtn {
	display: inline-flex;
	flex-shrink: 0;
	align-items: center;
	justify-content: center;
	gap: 5px;
	height: 28px;
	padding: 0 8px;
	border-radius: var(--MI-radius);
	color: var(--MI_THEME-fgTransparentWeak);
	font-size: .88rem;
	white-space: nowrap;
	transition: background-color .15s ease, color .15s ease;

	&:not(:disabled):hover {
		background: var(--MI_THEME-panelHighlight);
		color: var(--MI_THEME-fg);
	}

	&:focus-visible {
		outline: 2px solid var(--MI_THEME-focus);
		outline-offset: 2px;
	}

	&:disabled {
		opacity: .65;
	}
}

.liked {
	color: var(--MI_THEME-love);

	&:not(:disabled):hover {
		color: var(--MI_THEME-love);
	}
}

.count {
	font-variant-numeric: tabular-nums;
}

.spinning {
	animation: flash-restart-spin .5s linear infinite;
}

@keyframes flash-restart-spin {
	from { transform: rotate(0deg); }
	to { transform: rotate(360deg); }
}

@media (prefers-reduced-motion: reduce) {
	.headerIconBtn,
	.author,
	.likeBtn {
		transition: none;
	}

	.spinning {
		animation: none;
	}
}
</style>

<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<MkModalWindow
	ref="dialogEl"
	:width="720"
	:height="640"
	autoHeight
	headerIcon="ti ti-apps"
	closeButtonRight
	:returnFocusTo="returnFocusTo"
	:useHistory="useHistory"
	role="dialog"
	aria-modal="true"
	:aria-label="title"
	@close="close"
	@esc="close"
	@closed="emit('closed')"
>
	<template #header>{{ title }}</template>
	<template v-if="flash" #headerActions>
		<MkButton v-if="isOwner" small transparent :aria-expanded="sourceOpen" aria-haspopup="dialog" @click="openSource"><i class="ti ti-code" aria-hidden="true"></i>{{ i18n.ts.sourceCode }}</MkButton>
		<MkButton small transparent iconOnly :aria-label="i18n.ts.more" :title="i18n.ts.more" aria-haspopup="menu" @click="showMenu"><i class="ti ti-dots" aria-hidden="true"></i></MkButton>
	</template>
	<div :class="$style.body">
		<MkError v-if="error" @retry="fetchFlash"/>
		<MkLoading v-else-if="loading"/>
		<MkFlashRunner v-else-if="flash && !closing" ref="runnerEl" :flash="flash"/>
	</div>
	<template v-if="flash" #footer>
		<div class="_buttons" :class="$style.footer">
			<MkA :to="userPage(flash.user)" :class="$style.author" @click="close"><MkAvatar :user="flash.user" :class="$style.avatar" :link="false"/><MkUserName :user="flash.user" :nowrap="true"/></MkA>
			<div class="_buttons" :class="$style.actions">
				<MkButton small transparent @click="runnerEl?.run()"><i class="ti ti-refresh" aria-hidden="true"></i>{{ i18n.ts._play.restart }}</MkButton>
				<MkButton small transparent :asLike="flash.isLiked" :aria-label="flash.isLiked ? i18n.ts.unlike : i18n.ts.like" :aria-pressed="flash.isLiked ?? false" :disabled="liking" @click="toggleLike"><i :class="flash.isLiked ? 'ti ti-heart-filled' : 'ti ti-heart'" aria-hidden="true"></i>{{ flash.likedCount }}</MkButton>
				<MkButton small transparent iconOnly :aria-label="i18n.ts.share" :title="i18n.ts.share" @click="shareFlash(flash)"><i :class="navigationIcons.share" aria-hidden="true"></i></MkButton>
			</div>
		</div>
	</template>
</MkModalWindow>
</template>

<script lang="ts" setup>
import { computed, defineAsyncComponent, onBeforeUnmount, ref, useTemplateRef, watch } from 'vue';
import type * as Misskey from 'misskey-js';
import { userPage } from '@@/js/user.js';
import MkButton from '@/components/MkButton.vue';
import MkFlashRunner from '@/components/MkFlashRunner.vue';
import MkModalWindow from '@/components/MkModalWindow.vue';
import { $i } from '@/i.js';
import { i18n } from '@/i18n.js';
import { navigationIcons } from '@/navigation-icons.js';
import * as os from '@/os.js';
import { misskeyApi } from '@/utility/misskey-api.js';
import { getFlashMenu, shareFlash, toggleFlashLike } from '@/utility/flash-actions.js';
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
	(event: 'loadError', error: unknown): void;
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
const sourceOpen = ref(false);
const isOwner = computed(() => $i != null && $i.id === flash.value?.userId);
let request = 0;
let controller: AbortController | null = null;
let sourcePopup: { dispose: () => void } | null = null;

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
			emit('loadError', err);
		}
	} finally {
		if (sequence === request) loading.value = false;
	}
}

function close() {
	if (closing.value) return;
	closing.value = true;
	request++;
	controller?.abort();
	disposeSource();
	dialogEl.value?.close();
}

function openSource(event: MouseEvent) {
	if (!flash.value || !isOwner.value || sourceOpen.value || closing.value) return;
	sourceOpen.value = true;
	const popup = os.popup(defineAsyncComponent(() => import('@/components/MkFlashSourceDialog.vue')), {
		flash: flash.value,
		returnFocusTo: event.currentTarget instanceof HTMLElement ? event.currentTarget : null,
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
	os.popupMenu(getFlashMenu(flash.value, router, { beforeLeave: close, onDeleted: close }), event.currentTarget);
}

watch(() => props.flashId, fetchFlash, { immediate: true });
router.useListener('change', ({ fullPath }) => { if (fullPath !== openedPath) close(); });
useGlobalEvent('flashDeleted', id => { if (id === props.flashId) close(); });
onBeforeUnmount(() => {
	closing.value = true;
	request++;
	controller?.abort();
	disposeSource();
});
</script>

<style lang="scss" module>
.body {
	padding: var(--MI-cardPadding);
}

.footer {
	justify-content: space-between;
}

.author {
	display: inline-flex;
	align-items: center;
	gap: 6px;
	min-width: 0;
	max-width: 100%;
	overflow: hidden;
	color: var(--MI_THEME-fgTransparentWeak);
}

.avatar {
	flex-shrink: 0;
	width: 22px;
	height: 22px;
}

.actions {
	margin-inline-start: auto;
}
</style>

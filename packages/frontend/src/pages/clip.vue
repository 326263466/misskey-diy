<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<PageWithHeader :embedded="mobileLayout" :actions="headerActions">
	<template v-if="clip" #header-actions>
		<MkPaginationControl :paginator="paginator" inHeader/>
	</template>
	<div class="_pageBody">
		<div v-if="clip" class="_gaps _cardStack">
			<div class="_panel">
				<div class="_gaps_s" :class="$style.description">
					<div v-if="clip.description">
						<Mfm :text="clip.description" :isNote="false"/>
					</div>
					<div v-else>({{ i18n.ts.noDescription }})</div>
					<div>
						<MkButton v-if="favorited" v-tooltip="i18n.ts.unfavorite" asLike rounded primary :disabled="favoritePending" @click="unfavorite()"><i class="ti ti-heart"></i><span v-if="clip.favoritedCount > 0" style="margin-left: 6px;">{{ clip.favoritedCount }}</span></MkButton>
						<MkButton v-else v-tooltip="i18n.ts.favorite" asLike rounded :disabled="favoritePending" @click="favorite()"><i class="ti ti-heart"></i><span v-if="clip.favoritedCount > 0" style="margin-left: 6px;">{{ clip.favoritedCount }}</span></MkButton>
					</div>
				</div>
				<div :class="$style.user">
					<MkAvatar :user="clip.user" :class="$style.avatar" indicator link preview/> <MkUserName :user="clip.user" :nowrap="false"/>
				</div>
			</div>

			<MkNotesTimeline :paginator="paginator" :detail="true" :withControl="false" pageEmpty/>
		</div>
		<MkError v-else-if="error" page @retry="reload++"/>
	</div>
</PageWithHeader>
</template>

<script lang="ts" setup>
import { computed, inject, onActivated, onBeforeUnmount, onDeactivated, watch, provide, ref, markRaw } from 'vue';
import type { Ref } from 'vue';
import * as Misskey from 'misskey-js';
import { url } from '@@/js/config.js';
import type { PageHeaderItem } from '@/types/page-header.js';
import MkNotesTimeline from '@/components/MkNotesTimeline.vue';
import MkPaginationControl from '@/components/MkPaginationControl.vue';
import { $i } from '@/i.js';
import { i18n } from '@/i18n.js';
import { navigationIcons } from '@/navigation-icons.js';
import * as os from '@/os.js';
import { definePage, usePageResourceError } from '@/page.js';
import { misskeyApi } from '@/utility/misskey-api.js';
import MkButton from '@/components/MkButton.vue';
import { clipsCache, favoritedClipsCache } from '@/cache.js';
import { openShareDialog } from '@/utility/share-dialog.js';
import { genEmbedCode } from '@/utility/get-embed-code.js';
import { assertServerContext, serverContext } from '@/server-context.js';
import { Paginator } from '@/utility/paginator.js';
import { DI } from '@/di.js';
import { deviceKind } from '@/utility/device-kind.js';

const mobileLayout = inject<Readonly<Ref<boolean>>>('mobileLayout', computed(() => deviceKind === 'smartphone' || window.innerWidth <= 500));

// contextは非ログイン状態の情報しかないためログイン時は利用できない
const CTX_CLIP = !$i && assertServerContext(serverContext, 'clip') ? serverContext.clip : null;

const props = defineProps<{
	clipId: string,
}>();

const clip = ref<Misskey.entities.Clip | null>(CTX_CLIP);
const error = ref<unknown>(null);
const reload = ref(0);
usePageResourceError(error, 'NO_SUCH_CLIP');
const favorited = ref(false);
const favoritePending = ref(false);
const editing = ref(false);
const deleting = ref(false);
const pageActive = inject(DI.pageActive, ref(true));
let active = true;
let pageGeneration = 0;
watch(pageActive, value => { if (!value) pageGeneration++; }, { flush: 'sync' });
onActivated(() => { active = true; });
onDeactivated(() => { active = false; pageGeneration++; });
onBeforeUnmount(() => { active = false; pageGeneration++; });

function isCurrent(generation: number, clipId: string) {
	return active && pageActive.value && generation === pageGeneration && clipId === props.clipId;
}

const paginator = markRaw(new Paginator('clips/notes', {
	limit: 10,
	canSearch: true,
	computedParams: computed(() => ({
		clipId: props.clipId,
	})),
}));

const isOwned = computed<boolean | null>(() => $i && clip.value && ($i.id === clip.value.userId));

watch([() => props.clipId, reload], async ([clipId], _, onCleanup) => {
	pageGeneration++;
	let current = true;
	onCleanup(() => { current = false; });
	clip.value = null;
	error.value = null;
	favorited.value = false;
	if (CTX_CLIP && CTX_CLIP.id === clipId) {
		clip.value = CTX_CLIP;
		favorited.value = CTX_CLIP.isFavorited ?? false;
		return;
	}

	try {
		const result = await misskeyApi('clips/show', { clipId });
		if (!current) return;
		clip.value = result;
		favorited.value = result.isFavorited ?? false;
	} catch (err) {
		if (current) error.value = err;
	}
}, {
	immediate: true,
});

provide('currentClip', clip);

function favorite() {
	return changeFavorite(true);
}

function unfavorite() {
	return changeFavorite(false);
}

async function changeFavorite(value: boolean) {
	if (!clip.value || favoritePending.value || editing.value || deleting.value || favorited.value === value || !active || !pageActive.value) return;
	const target = clip.value;
	const generation = pageGeneration;
	favoritePending.value = true;
	try {
		if (!value) {
			const { canceled } = await os.confirm({ type: 'warning', text: i18n.ts.unfavoriteConfirm });
			if (canceled || !isCurrent(generation, target.id)) return;
		}
		await os.apiWithDialog(value ? 'clips/favorite' : 'clips/unfavorite', { clipId: target.id });
		favoritedClipsCache.delete();
		if (props.clipId !== target.id) return;
		favorited.value = value;
		target.isFavorited = value;
		target.favoritedCount = Math.max(0, target.favoritedCount + (value ? 1 : -1));
	} catch {
		// apiWithDialog 已提示错误，保留确认的喜欢状态。
	} finally {
		favoritePending.value = false;
	}
}

const headerActions = computed<PageHeaderItem[] | null>(() => clip.value && isOwned.value ? [{
	icon: 'ti ti-pencil',
	text: i18n.ts.edit,
	handler: async (): Promise<void> => {
		if (clip.value == null || editing.value || deleting.value || favoritePending.value || !active || !pageActive.value) return;
		const target = clip.value;
		const generation = pageGeneration;
		editing.value = true;
		try {
			const { canceled, result } = await os.form(target.name, {
				name: {
					type: 'string',
					label: i18n.ts.name,
					default: target.name,
					maxLength: Misskey.CONTENT_LIMITS.collectionName,
				},
				description: {
					type: 'string',
					required: false,
					multiline: true,
					treatAsMfm: true,
					label: i18n.ts.description,
					default: target.description,
					maxLength: Misskey.CONTENT_LIMITS.clipDescription,
				},
				isPublic: { type: 'boolean', label: i18n.ts.public, default: target.isPublic },
			});
			if (canceled || !isCurrent(generation, target.id)) return;
			const updated = await os.apiWithDialog('clips/update', { clipId: target.id, ...result });
			clipsCache.delete();
			favoritedClipsCache.delete();
			if (props.clipId === target.id) {
				clip.value = updated;
				favorited.value = updated.isFavorited ?? false;
			}
		} catch {
			// apiWithDialog 已提示错误，失败时不清除旧缓存。
		} finally {
			editing.value = false;
		}
	},
}, ...(clip.value.isPublic ? [{
	icon: navigationIcons.share,
	text: i18n.ts.share,
	handler: (): void => {
		if (!clip.value) return;
		const target = clip.value;
		openShareDialog({
			title: target.name,
			text: target.description ?? undefined,
			url: `${url}/clips/${target.id}`,
		}, { embed: () => genEmbedCode('clips', target.id) });
	},
}] satisfies PageHeaderItem[] : []), {
	icon: 'ti ti-trash',
	text: i18n.ts.delete,
	danger: true,
	handler: async (): Promise<void> => {
		if (clip.value == null || editing.value || deleting.value || favoritePending.value || !active || !pageActive.value) return;
		const target = clip.value;
		const generation = pageGeneration;
		deleting.value = true;
		try {
			const { canceled } = await os.confirm({ type: 'warning', text: i18n.tsx.deleteAreYouSure({ x: target.name }) });
			if (canceled || !isCurrent(generation, target.id)) return;
			await os.apiWithDialog('clips/delete', { clipId: target.id });
			clipsCache.delete();
			favoritedClipsCache.delete();
		} catch {
			// apiWithDialog 已提示错误。
		} finally {
			deleting.value = false;
		}
	},
}] satisfies PageHeaderItem[] : null);

definePage(() => ({
	title: clip.value ? clip.value.name : i18n.ts.clip,
	documentTitle: clip.value?.name ?? null,
	icon: 'ti ti-bookmarks',
}));
</script>

<style lang="scss" module>
.description {
	color: var(--MI_THEME-fgTransparentWeak);
	padding: var(--MI-cardPadding);
}

.user {
	--height: 32px;
	padding: var(--MI-cardPadding);
	border-top: var(--MI-divider);
	line-height: var(--height);
}

.avatar {
	width: var(--height);
	height: var(--height);
}
</style>

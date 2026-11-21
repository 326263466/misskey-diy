<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<MkPagination :paginator="paginator" :inPageFooter="inPageFooter" :pageEmpty="directory">
	<template #empty><MkResult type="empty" :page="directory"/></template>

	<template #default="{ items }">
		<div :class="[$style.root, { [$style.directory]: directory }]">
			<MkChannelPreview
				v-for="item in items"
				:key="item.id"
				:channel="extractor(item)"
				:directory="directory"
				:recentNotes="discussions.get(extractor(item).id)?.notes"
				:discussionsState="discussions.get(extractor(item).id)?.state ?? 'loading'"
				@retry="loadDiscussions(true)"
			/>
		</div>
	</template>
</MkPagination>
</template>

<script lang="ts" setup generic="P extends IPaginator | IPagedPaginator<{ id: string }>">
import { computed, inject, onActivated, onBeforeUnmount, onDeactivated, ref, shallowReactive, watch } from 'vue';
import type * as Misskey from 'misskey-js';
import type { IPaginator, ExtractorFunction } from '@/utility/paginator.js';
import type { IPagedPaginator } from '@/utility/paged-paginator.js';
import MkChannelPreview from '@/components/MkChannelPreview.vue';
import MkPagination from '@/components/MkPagination.vue';
import { misskeyApi } from '@/utility/misskey-api.js';
import { DI } from '@/di.js';

const props = withDefaults(defineProps<{
	paginator: P;
	noGap?: boolean;
	directory?: boolean;
	inPageFooter?: boolean;
	extractor?: ExtractorFunction<P, Misskey.entities.Channel>;
}>(), {
	extractor: (item: any) => item as Misskey.entities.Channel,
	inPageFooter: false,
});

type DiscussionEntry = {
	stamp: string;
	state: 'loading' | 'ready' | 'error';
	notes: Misskey.entities.Note[];
};

const discussions = shallowReactive(new Map<string, DiscussionEntry>());
const channels = computed(() => props.paginator.items.value.map(item => props.extractor(item)));
const pageActive = inject(DI.pageActive, ref(true));
const componentActive = ref(true);
const active = computed(() => pageActive.value && componentActive.value);
let controller: AbortController | null = null;

function stamp(channel: Misskey.entities.Channel) {
	return [channel.id, channel.lastNotedAt, channel.notesCount, channel.isSensitive, !!channel.isMuting].join(':');
}

function cancelDiscussions() {
	controller?.abort();
	controller = null;
}

async function loadDiscussions(retry = false) {
	cancelDiscussions();
	if (!props.directory || !active.value) {
		discussions.clear();
		return;
	}
	const currentIds = new Set(channels.value.map(channel => channel.id));
	for (const id of discussions.keys()) {
		if (!currentIds.has(id)) discussions.delete(id);
	}
	const targets = channels.value.filter(channel => {
		const previous = discussions.get(channel.id);
		if (channel.isSensitive || channel.isMuting) {
			discussions.set(channel.id, { stamp: stamp(channel), state: 'ready', notes: [] });
			return false;
		}
		return previous == null || previous.stamp !== stamp(channel) || previous.state === 'loading' || (retry && previous.state === 'error');
	});
	if (targets.length === 0) return;
	const currentController = new AbortController();
	controller = currentController;
	for (const channel of targets) discussions.set(channel.id, { stamp: stamp(channel), state: 'loading', notes: [] });
	const batches: Misskey.entities.Channel[][] = [];
	for (let offset = 0; offset < targets.length; offset += 40) batches.push(targets.slice(offset, offset + 40));
	await Promise.all(batches.map(async batch => {
		try {
			const response = await misskeyApi('channels/recent-notes', { channelIds: batch.map(channel => channel.id) }, undefined, currentController.signal);
			if (currentController.signal.aborted) return;
			const notes = new Map(response.map(item => [item.channelId, item.notes]));
			for (const channel of batch) discussions.set(channel.id, { stamp: stamp(channel), state: 'ready', notes: notes.get(channel.id)?.slice(0, 2) ?? [] });
		} catch {
			if (currentController.signal.aborted) return;
			for (const channel of batch) discussions.set(channel.id, { stamp: stamp(channel), state: 'error', notes: [] });
		}
	}));
}

watch([() => props.paginator, () => props.directory, active, () => channels.value.map(stamp).join('|')], () => {
	void loadDiscussions();
}, { immediate: true });
onActivated(() => { componentActive.value = true; });
onDeactivated(() => { componentActive.value = false; });
onBeforeUnmount(cancelDiscussions);
</script>

<style lang="scss" module>
.root {
	display: flex;
	flex-direction: column;
	gap: var(--MI-cardGap);
	width: 100%;
}

.directory {
	display: grid;
	grid-template-columns: repeat(auto-fill, minmax(min(100%, 258px), 1fr));
	align-items: start;
	gap: var(--MI-cardGap);
}
</style>

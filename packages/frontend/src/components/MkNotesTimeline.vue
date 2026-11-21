<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<MkPagination :paginator="paginator" :direction="direction" :autoLoad="autoLoad" :pullToRefresh="pullToRefresh" :withControl="withControl" :controlTarget="controlTarget" :showReload="showReload" :pageEmpty="pageEmpty">
	<template #empty="{ fetching }"><slot name="empty" :fetching="fetching"><MkResult type="empty" :text="i18n.ts.noNotes" :page="pageEmpty" :loading="fetching"/></slot></template>
	<template v-if="$slots.loading" #loading><slot name="loading"></slot></template>

	<template #default="{ items: notes }">
		<div :class="[$style.root, { [$style.noGap]: noGap, [$style.plain]: plain, '_gaps': !noGap && !plain, '_cardStack': !noGap && !plain }, noGap && !plain ? '_card' : null]">
			<template v-for="(note, i) in notes" :key="note.id">
				<div v-if="note._shouldInsertAd_" :data-scroll-anchor="note.id">
					<MkNote :class="[$style.note, { [$style.lastNote]: i === notes.length - 1 }, !noGap && !plain ? '_card' : null]" :note="note" :withHardMute="true" :plain="plain"/>
					<MkAd/>
				</div>
				<MkNote v-else :class="[$style.note, { [$style.lastNote]: i === notes.length - 1 }, !noGap && !plain ? '_card' : null]" :note="note" :withHardMute="true" :plain="plain" :data-scroll-anchor="note.id"/>
			</template>
		</div>
	</template>
</MkPagination>
</template>

<script lang="ts" setup generic="T extends IPaginator<Misskey.entities.Note>">
import * as Misskey from 'misskey-js';
import type { MkPaginationOptions } from '@/components/MkPagination.vue';
import type { IPaginator } from '@/utility/paginator.js';
import MkNote from '@/components/MkNote.vue';
import MkPagination from '@/components/MkPagination.vue';
import { i18n } from '@/i18n.js';
import { useGlobalEvent } from '@/events.js';

const props = withDefaults(defineProps<MkPaginationOptions & {
	paginator: T;
	noGap?: boolean;
	plain?: boolean;
}>(), {
	autoLoad: true,
	direction: 'down',
	pullToRefresh: true,
	withControl: true,
	showReload: true,
	pageEmpty: false,
	noGap: true,
	plain: false,
});

useGlobalEvent('noteDeleted', (noteId) => {
	props.paginator.removeItem(noteId);
});

function reload() {
	return props.paginator.reload();
}

defineExpose({
	reload,
});
</script>

<style lang="scss" module>
.root {
	container-type: inline-size;

	&.noGap {
		background: var(--MI_THEME-panel);
		border-radius: var(--MI-cardRadius);
		overflow: clip;

		.note {
			border-radius: 0;
			border-bottom: var(--MI-divider);
		}

		.lastNote {
			border-bottom-color: transparent;
		}

	}

	&:not(.noGap) {
		background: var(--MI_THEME-bg);

		.note {
			background: var(--MI_THEME-panel);
			border-radius: var(--MI-cardRadius);
		}
	}

	.note {
		position: relative;

		&:active {
			background: color-mix(in srgb, var(--MI_THEME-panelHighlight) 72%, var(--MI_THEME-panel));
		}
	}
}

.root.plain {
	background: transparent;
	border-radius: 0;

	.note {
		padding-block: var(--MI-cardPadding);
		background: transparent;
		border-radius: 0;
		border-bottom: var(--MI-divider);
	}

	> .note:first-child,
	> div:first-child > .note { padding-top: 0; }
	.lastNote { border-bottom-color: transparent; }
}

.root.plain.noGap .note { background: transparent; }
</style>

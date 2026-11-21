<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<div class="_gaps">
	<MkSelect v-model="sortModeSelect" :items="sortModeSelectDef">
		<template #label>{{ i18n.ts.sort }}</template>
	</MkSelect>
	<div v-if="sortModeSelect === 'sizeDesc' && (fetching || usageError)" :aria-busy="fetching || undefined">
		<MkLoading v-if="fetching" inline em showLabel/>
		<div v-else role="status" class="_gaps_s">
			<span>{{ i18n.ts.usageAmount }}: {{ i18n.ts.unavailable }}</span>
			<MkButton small @click="fetchDriveInfo">{{ i18n.ts.retry }}</MkButton>
		</div>
	</div>
	<div>
		<MkPagination v-slot="{items}" :paginator="paginator" pageEmpty>
			<div class="_gaps">
				<div
					v-for="file in items" :key="file.id"
					class="_button"
					@click="$event => onClick($event, file)"
					@contextmenu.stop="$event => onContextMenu($event, file)"
				>
					<div :class="$style.file">
						<div v-if="file.isSensitive" class="sensitive-label">{{ i18n.ts.sensitive }}</div>
						<MkDriveFileThumbnail :class="$style.fileThumbnail" :file="file" fit="contain"/>
						<div :class="$style.fileBody">
							<div style="margin-bottom: 4px;">
								{{ file.name }}
							</div>
							<div>
								<span style="margin-right: 1em;">{{ file.type }}</span>
								<span>{{ bytes(file.size) }}</span>
							</div>
							<div>
								<span>{{ i18n.ts.createdAt }}: <MkTime :time="file.createdAt" mode="detail"/></span>
							</div>
							<div v-if="sortModeSelect === 'sizeDesc' && usage != null">
								<progress :class="$style.meter" :value="usage > 0 ? file.size : 0" :max="usage || 1" :style="genUsageBar(file.size)" :aria-label="`${file.name}: ${i18n.ts.inUse}`"></progress>
							</div>
						</div>
					</div>
				</div>
			</div>
		</MkPagination>
	</div>
</div>
</template>

<script setup lang="ts">
import * as Misskey from 'misskey-js';
import { computed, inject, markRaw, onBeforeUnmount, ref, watch } from 'vue';
import tinycolor from 'tinycolor2';
import type { StyleValue } from 'vue';
import * as os from '@/os.js';
import { misskeyApi } from '@/utility/misskey-api.js';
import MkPagination from '@/components/MkPagination.vue';
import MkButton from '@/components/MkButton.vue';
import MkDriveFileThumbnail from '@/components/MkDriveFileThumbnail.vue';
import { i18n } from '@/i18n.js';
import bytes from '@/filters/bytes.js';
import { definePage } from '@/page.js';
import MkSelect from '@/components/MkSelect.vue';
import { useMkSelect } from '@/composables/use-mkselect.js';
import { useGlobalEvent } from '@/events.js';
import { getDriveFileMenu } from '@/utility/get-drive-file-menu.js';
import { PagedPaginator } from '@/utility/paged-paginator.js';
import { DI } from '@/di.js';

const sortMode = ref<Misskey.entities.DriveFilesRequest['sort']>('+size');
const pageActive = inject(DI.pageActive, ref(true));
const paginator = markRaw(new PagedPaginator('drive/files', {
	pageSize: 10,
	computedParams: computed(() => ({ sort: sortMode.value })),
}));

const usage = ref<number | null>(null);
const fetching = ref(false);
const usageError = ref(false);
let usageRequest = 0;
let usageController: AbortController | null = null;
const {
	model: sortModeSelect,
	def: sortModeSelectDef,
} = useMkSelect({
	items: [
		{ label: i18n.ts._drivecleaner.orderBySizeDesc, value: 'sizeDesc' },
		{ label: i18n.ts._drivecleaner.orderByCreatedAtAsc, value: 'createdAtAsc' },
	],
	initialValue: 'sizeDesc',
});

fetchDriveInfo();

watch(sortModeSelect, () => {
	switch (sortModeSelect.value) {
		case 'sizeDesc':
			sortMode.value = '+size';
			break;

		case 'createdAtAsc':
			sortMode.value = '-createdAt';
			break;
	}
});

async function fetchDriveInfo(): Promise<void> {
	const request = ++usageRequest;
	usageController?.abort();
	usageController = new AbortController();
	fetching.value = true;
	usageError.value = false;
	try {
		const info = await misskeyApi('drive', {}, undefined, usageController.signal);
		if (request === usageRequest) usage.value = info.usage;
	} catch {
		if (request === usageRequest) usageError.value = true;
	} finally {
		if (request === usageRequest) fetching.value = false;
	}
}

onBeforeUnmount(() => {
	usageRequest++;
	usageController?.abort();
});

function genUsageBar(fsize: number): StyleValue {
	const ratio = usage.value != null && usage.value > 0 ? fsize / usage.value : 0;
	return {
		'--MI-progressFill': tinycolor({ h: 180 - (ratio * 180), s: 0.7, l: 0.5 }).toHslString(),
	};
}

function onClick(ev: PointerEvent, file: Misskey.entities.DriveFile) {
	os.popupMenu(getDriveFileMenu(file), (ev.currentTarget ?? ev.target ?? undefined) as HTMLElement | undefined);
}

function onContextMenu(ev: PointerEvent, file: Misskey.entities.DriveFile): void {
	os.contextMenu(getDriveFileMenu(file), ev);
}

function reloadFiles() {
	if (!pageActive.value) return;
	void paginator.reload();
	void fetchDriveInfo();
}

useGlobalEvent('driveFileCreated', reloadFiles);
useGlobalEvent('driveFilesUpdated', reloadFiles);
useGlobalEvent('driveFilesDeleted', reloadFiles);

definePage(() => ({
	title: i18n.ts.drivecleaner,
	icon: 'ti ti-trash',
}));
</script>

<style lang="scss" module>
.file {
	display: flex;
	width: 100%;
	box-sizing: border-box;
	text-align: left;
	align-items: center;

	&:hover {
		color: var(--MI_THEME-accent);
	}
}

.fileThumbnail {
	width: 100px;
	height: 100px;
}

.fileBody {
	margin-left: 0.3em;
	padding: 8px;
	flex: 1;
}

.meter {
	--MI-progressHeight: 12px;
	margin-top: 8px;
}
</style>

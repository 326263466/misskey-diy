<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<div>
	<MkPagination v-slot="{ items }" :paginator="paginator" :inPageFooter="inPageFooter">
		<div v-if="viewMode === 'table'" class="_adminTableContainer">
			<table class="_adminTable">
				<thead>
					<tr>
						<th scope="col">{{ i18n.ts.preview }}</th>
						<th scope="col">{{ i18n.ts.fileName }}</th>
						<th scope="col">{{ i18n.ts.user }}</th>
						<th scope="col">{{ i18n.ts.mimeType }}</th>
						<th scope="col" class="_adminTableNumber">{{ i18n.ts.size }}</th>
						<th scope="col">{{ i18n.ts.createdAt }}</th>
						<th scope="col" class="_adminTableActions">{{ i18n.ts.operations }}</th>
					</tr>
				</thead>
				<tbody>
					<tr v-for="file in items" :key="file.id">
						<td>
							<button type="button" class="_button" :aria-label="`${i18n.ts.details}: ${file.name}`" @click="openFile(file.id)">
								<MkDriveFileThumbnail class="_adminTableImage" :file="file" fit="contain" :highlightWhenSensitive="true" title=""/>
							</button>
						</td>
						<td class="_adminTableMain">
							<button type="button" class="_button _textButton" :class="$style.tableFileName" @click="openFile(file.id)">{{ file.name }}</button>
							<div class="_adminTableSecondary _monospace">{{ file.id }}</div>
							<span v-if="file.isSensitive" class="_adminTableStatus" style="--admin-statusColor: var(--MI_THEME-warn);">{{ i18n.ts.sensitive }}</span>
						</td>
						<td>
							<MkAcct v-if="file.user" :user="file.user"/>
							<span v-else>{{ i18n.ts.system }}</span>
						</td>
						<td>{{ file.type }}</td>
						<td class="_adminTableNumber">{{ bytes(file.size) }}</td>
						<td><MkTime :time="file.createdAt" mode="detail"/></td>
						<td class="_adminTableActions">
							<div class="_adminTableTools">
								<button v-for="action in fileActions(file)" :key="action.text" type="button" class="_button _textButton" :class="{ [$style.danger]: action.danger }" :disabled="pending.has(file.id)" @click="action.action">{{ action.text }}</button>
							</div>
						</td>
					</tr>
				</tbody>
			</table>
		</div>
		<div
			v-else
			:class="{
				[$style.grid]: viewMode === 'grid',
				[$style.list]: viewMode === 'list',
				'_gaps_s': viewMode === 'list',
			}"
		>
			<div v-for="file in items" :key="file.id" :class="$style.entry">
				<MkA
					v-tooltip="viewMode === 'grid' ? `${file.name} · ${file.type} · ${bytes(file.size)} · ${dateString(file.createdAt)} · ${file.user ? '@' + Misskey.acct.toString(file.user) : i18n.ts.system}` : undefined"
					:to="`/admin/file/${file.id}`"
					behavior="window"
					:class="[$style.file, '_button']"
					:aria-label="file.name"
				>
					<div v-if="file.isSensitive" :class="$style.sensitiveLabel">{{ i18n.ts.sensitive }}</div>
					<MkDriveFileThumbnail :class="$style.thumbnail" :file="file" fit="contain" :highlightWhenSensitive="true" title=""/>
					<div v-if="viewMode === 'list'" :class="$style.body">
						<div>
							<small style="color: var(--MI_THEME-fgTransparentWeak);">{{ file.name }}</small>
						</div>
						<div>
							<MkAcct v-if="file.user" :user="file.user"/>
							<div v-else>{{ i18n.ts.system }}</div>
						</div>
						<div>
							<span style="margin-right: 1em;">{{ file.type }}</span>
							<span>{{ bytes(file.size) }}</span>
						</div>
						<div>
							<span>{{ i18n.ts.createdAt }}: <MkTime :time="file.createdAt" mode="detail"/></span>
						</div>
					</div>
				</MkA>
				<button type="button" class="_button" :class="$style.menuButton" :aria-label="`${i18n.ts.operations} · ${file.name}`" aria-haspopup="menu" :disabled="pending.has(file.id)" @click="os.popupMenu(fileActions(file), $event.currentTarget ?? $event.target)">
					<i class="ti ti-dots" aria-hidden="true"></i>
				</button>
			</div>
		</div>
	</MkPagination>
</div>
</template>

<script lang="ts" setup>
import { reactive } from 'vue';
import * as Misskey from 'misskey-js';
import type { PagedPaginator } from '@/utility/paged-paginator.js';
import MkPagination from '@/components/MkPagination.vue';
import MkDriveFileThumbnail from '@/components/MkDriveFileThumbnail.vue';
import bytes from '@/filters/bytes.js';
import { i18n } from '@/i18n.js';
import { dateString } from '@/filters/date.js';
import * as os from '@/os.js';
import { deleteFile } from '@/utility/get-drive-file-menu.js';
import { setFileSensitivity } from '@/utility/get-file-menu.js';

const props = defineProps<{
	paginator: PagedPaginator<'admin/drive/files'>;
	viewMode: 'grid' | 'list' | 'table';
	inPageFooter?: boolean;
}>();

const pending = reactive(new Set<string>());

function fileActions(file: Misskey.entities.DriveFile) {
	async function apply(operation: () => Promise<unknown>) {
		if (pending.has(file.id)) return;
		pending.add(file.id);
		try {
			if (await operation()) await props.paginator.reload();
		} finally {
			pending.delete(file.id);
		}
	}

	return [{
		text: file.isSensitive ? i18n.ts.unmarkAsSensitive : i18n.ts.markAsSensitive,
		icon: 'ti ti-eye-exclamation',
		action: () => apply(() => setFileSensitivity(file, !file.isSensitive)),
	}, {
		text: i18n.ts.deleteFile,
		icon: 'ti ti-trash',
		danger: true,
		action: () => apply(() => deleteFile(file)),
	}];
}

function openFile(fileId: string) {
	os.pageWindow(`/admin/file/${fileId}`);
}
</script>

<style lang="scss" module>
.tableFileName {
	text-align: start;
	overflow-wrap: anywhere;
}

.list {
	.file {
		display: flex;
		width: 100%;
		height: auto;
		box-sizing: border-box;
		text-align: left;
		align-items: center;
		padding-inline-end: 40px;
	}

	.file:hover {
		color: var(--MI_THEME-accent);
	}

	.file > .thumbnail {
		width: 128px;
		height: 128px;
	}

	.file > .body {
		margin-left: 0.3em;
		padding: 8px;
		flex: 1;

		@media (max-width: 500px) {
			font-size: 14px;
		}
	}
}

.grid {
	display: grid;
	grid-template-columns: repeat(auto-fill, minmax(min(130px, 100%), 1fr));
	grid-gap: 12px;

	.file {
		display: block;
		aspect-ratio: 1;
	}

	.thumbnail {
		width: 100%;
		height: 100%;
	}
}

.entry {
	position: relative;
	min-width: 0;
}

.menuButton {
	position: absolute;
	inset-block-start: 4px;
	inset-inline-end: 4px;
	display: grid;
	place-items: center;
	width: 32px;
	height: 32px;
	border-radius: var(--MI-radius);
	background: var(--MI_THEME-panel);
}

.danger {
	color: var(--MI_THEME-error);
}

.sensitiveLabel {
	position: absolute;
	z-index: 10;
	top: 8px;
	left: 8px;
	padding: 2px 4px;
	background: var(--MI_THEME-infoWarnBg);
	color: var(--MI_THEME-infoWarnFg);
	border-radius: var(--MI-radius);
	font-size: 85%;
}
</style>

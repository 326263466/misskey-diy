<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<PageWithHeader v-model:tab="tab" contentCard :tabs="headerTabs" :swipable="true" :loading="currentPaginator.fetching.value">
	<template v-if="tab === 'my' || tab === 'favorites'" #header-actions>
		<MkPaginationControl :paginator="currentPaginator" compact/>
	</template>
	<div class="_pageBody _gaps">
		<MkTip k="clips">
			{{ i18n.ts._clip.tip }}
		</MkTip>
		<MkButton v-if="tab === 'my'" primary rounded @click="create"><i class="ti ti-plus"></i> {{ i18n.ts.add }}</MkButton>
		<MkPagination :paginator="currentPaginator" pageEmpty inPageFooter :showReload="false">
			<template #default="{ items }">
				<div :class="$style.clips">
					<MkClipPreview v-for="item in items" :key="item.id" :clip="item" :noUserInfo="tab === 'my'" :plain="true" :class="$style.clip"/>
				</div>
			</template>
		</MkPagination>
	</div>
</PageWithHeader>
</template>

<script lang="ts" setup>
import { ref, computed, markRaw } from 'vue';
import { CONTENT_LIMITS } from 'misskey-js';
import MkPagination from '@/components/MkPagination.vue';
import MkPaginationControl from '@/components/MkPaginationControl.vue';
import MkButton from '@/components/MkButton.vue';
import MkClipPreview from '@/components/MkClipPreview.vue';
import * as os from '@/os.js';
import { i18n } from '@/i18n.js';
import { definePage } from '@/page.js';
import { clipsCache } from '@/cache.js';
import { PagedPaginator } from '@/utility/paged-paginator.js';

const tab = ref('my');

const paginator = markRaw(new PagedPaginator('clips/list', {
	withControl: true,
}));

const favoritesPaginator = markRaw(new PagedPaginator('clips/my-favorites', {
	withControl: true,
}));
const currentPaginator = computed(() => tab.value === 'favorites' ? favoritesPaginator : paginator);

async function create() {
	const { canceled, result } = await os.form(i18n.ts.createNewClip, {
		name: {
			type: 'string',
			label: i18n.ts.name,
			maxLength: CONTENT_LIMITS.collectionName,
		},
		description: {
			type: 'string',
			required: false,
			multiline: true,
			treatAsMfm: true,
			label: i18n.ts.description,
			maxLength: CONTENT_LIMITS.clipDescription,
		},
		isPublic: {
			type: 'boolean',
			label: i18n.ts.public,
			default: false,
		},
	});

	if (canceled) return;

	await os.apiWithDialog('clips/create', result);
	os.toast(i18n.ts.created, 'success');

	clipsCache.delete();

	paginator.reload();
}

const headerTabs = computed(() => [{
	key: 'my',
	title: i18n.ts.myClips,
}, {
	key: 'favorites',
	title: i18n.ts.favorites,
}]);

definePage(() => ({
	title: i18n.ts.clip,
	icon: 'ti ti-bookmarks',
}));
</script>

<style lang="scss" module>
.clips {
	min-width: 0;
}

.clip {
	padding-block: var(--MI-margin);

	& + .clip { border-top: var(--MI-divider); }
	&:first-child { padding-top: 0; }
	&:last-child { padding-bottom: 0; }
}
</style>

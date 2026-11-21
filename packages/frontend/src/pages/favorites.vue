<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<PageWithHeader contentCard>
	<div class="_pageBody">
		<MkPagination :paginator="paginator" pageEmpty inPageFooter :showReload="false">
			<template #empty="{ fetching }"><MkResult type="empty" :text="i18n.ts.noNotes" page :loading="fetching"/></template>

			<template #default="{ items }">
				<div :class="$style.notes">
					<MkNote v-for="item in items" :key="item.id" :note="item.note" :plain="true" :class="$style.note"/>
				</div>
			</template>
		</MkPagination>
	</div>
</PageWithHeader>
</template>

<script lang="ts" setup>
import { markRaw } from 'vue';
import MkPagination from '@/components/MkPagination.vue';
import MkNote from '@/components/MkNote.vue';
import { i18n } from '@/i18n.js';
import { definePage } from '@/page.js';
import { PagedPaginator } from '@/utility/paged-paginator.js';

const paginator = markRaw(new PagedPaginator('i/favorites'));

definePage(() => ({
	title: i18n.ts.favorites,
	icon: 'ti ti-star',
}));
</script>

<style lang="scss" module>
.notes {
	min-width: 0;
}

.note {
	padding-block: var(--MI-margin);

	& + .note { border-top: var(--MI-divider); }
	&:first-child { padding-top: 0; }
	&:last-child { padding-bottom: 0; }
}
</style>

<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<MkPagination :paginator="paginator" :pageEmpty="pageEmpty" :showPagination="showPagination">
	<template #empty="{ fetching }"><MkResult type="empty" :text="i18n.ts.noUsers" :page="pageEmpty" :loading="fetching"/></template>

	<template #default="{ items }">
		<div :class="$style.root">
			<MkUserInfo v-for="item in items" :key="item.id" :user="extractor(item)"/>
		</div>
	</template>
</MkPagination>
</template>

<script lang="ts" setup generic="P extends IPaginator | IPagedPaginator<{ id: string }>">
import * as Misskey from 'misskey-js';
import type { IPaginator, ExtractorFunction } from '@/utility/paginator.js';
import type { IPagedPaginator } from '@/utility/paged-paginator.js';
import MkUserInfo from '@/components/MkUserInfo.vue';
import MkPagination from '@/components/MkPagination.vue';
import { i18n } from '@/i18n.js';

const props = withDefaults(defineProps<{
	paginator: P;
	noGap?: boolean;
	pageEmpty?: boolean;
	showPagination?: boolean;
	extractor?: ExtractorFunction<P, Misskey.entities.UserDetailed>;
}>(), {
	pageEmpty: false,
	showPagination: true,
	extractor: (item: any) => item as Misskey.entities.UserDetailed,
});
</script>

<style lang="scss" module>
.root {
	display: grid;
	grid-template-columns: repeat(auto-fill, minmax(min(260px, 100%), 1fr));
	grid-gap: var(--MI-cardGap);
}
</style>

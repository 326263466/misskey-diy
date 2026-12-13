<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<MkPagination :paginator="paginator" :inPageFooter="inPageFooter" :pageEmpty="directory">

	<template #default="{ items }">
		<div :class="[$style.root, { [$style.directory]: directory }]">
			<MkChannelPreview
				v-for="item in items"
				:key="item.id"
				:channel="extractor(item)"
				:directory="directory"
			/>
		</div>
	</template>
</MkPagination>
</template>

<script lang="ts" setup generic="P extends IPaginator | IPagedPaginator<{ id: string }>">
import type * as Misskey from 'misskey-js';
import type { IPaginator, ExtractorFunction } from '@/utility/paginator.js';
import type { IPagedPaginator } from '@/utility/paged-paginator.js';
import MkChannelPreview from '@/components/MkChannelPreview.vue';
import MkPagination from '@/components/MkPagination.vue';

withDefaults(defineProps<{
	paginator: P;
	noGap?: boolean;
	directory?: boolean;
	inPageFooter?: boolean;
	extractor?: ExtractorFunction<P, Misskey.entities.Channel>;
}>(), {
	extractor: (item: any) => item as Misskey.entities.Channel,
	inPageFooter: false,
});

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
	grid-template-columns: repeat(3, minmax(0, 1fr));
	align-items: stretch;
	grid-auto-rows: 1fr;
	gap: var(--MI-cardGap);
}

@container (max-width: 760px) {
	.directory {
		grid-template-columns: repeat(2, minmax(0, 1fr));
	}
}

@container (max-width: 520px) {
	.directory {
		grid-template-columns: minmax(0, 1fr);
	}
}
</style>

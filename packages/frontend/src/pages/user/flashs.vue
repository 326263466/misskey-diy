<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<div class="_pageBody">
	<MkPagination v-slot="{items}" :paginator="paginator" :controlTarget="toolbarTarget" withControl controlCard pageEmpty inPageFooter>
		<div :class="[$style.grid, { [$style.plain]: plain }]">
			<MkFlashPreview v-for="flash in items" :key="flash.id" :flash="flash" :plain="plain" list :class="{ [$style.row]: plain }" @deleted="paginator.reload()"/>
		</div>
	</MkPagination>
</div>
</template>

<script lang="ts" setup>
import { computed, markRaw } from 'vue';
import * as Misskey from 'misskey-js';
import MkFlashPreview from '@/components/MkFlashPreview.vue';
import MkPagination from '@/components/MkPagination.vue';
import { PagedPaginator } from '@/utility/paged-paginator.js';

const props = withDefaults(defineProps<{
	user: Misskey.entities.User;
	toolbarTarget?: HTMLElement | null;
	plain?: boolean;
}>(), {
	toolbarTarget: null,
	plain: false,
});

const paginator = markRaw(new PagedPaginator('users/flashs', {
	withControl: true,
	computedParams: computed(() => ({
		userId: props.user.id,
	})),
}));
</script>

<style lang="scss" module>
.grid {
	// 与频道列表一致：单列卡片。
	display: flex;
	flex-direction: column;
	gap: var(--MI-cardGap);
}

.grid.plain {
	gap: 0;

	> .row {
		padding-block: var(--MI-margin);
		border-bottom: var(--MI-divider);

		&:first-child { padding-top: 0; }
		&:last-child { padding-bottom: 0; border-bottom: 0; }
	}
}
</style>

<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<div class="_pageBody">
	<MkPagination v-slot="{items}" :paginator="paginator" :controlTarget="toolbarTarget" withControl controlCard pageEmpty inPageFooter>
		<div :class="$style.root">
			<MkGalleryPostPreview v-for="post in items" :key="post.id" :post="post" :plain="plain" class="post"/>
		</div>
	</MkPagination>
</div>
</template>

<script lang="ts" setup>
import { computed, markRaw } from 'vue';
import * as Misskey from 'misskey-js';
import MkGalleryPostPreview from '@/components/MkGalleryPostPreview.vue';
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

const paginator = markRaw(new PagedPaginator('users/gallery/posts', {
	withControl: true,
	computedParams: computed(() => ({
		userId: props.user.id,
	})),
}));
</script>

<style lang="scss" module>
.root {
	display: grid;
	grid-template-columns: repeat(auto-fill, minmax(min(220px, 100%), 1fr));
	grid-gap: var(--MI-cardGap);
}
</style>

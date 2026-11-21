<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<div class="_pageBody">
	<MkPagination v-slot="{items}" :paginator="paginator" :controlTarget="toolbarTarget" withControl controlCard pageEmpty inPageFooter>
		<MkPagePreview v-for="page in items" :key="page.id" :page="page" :plain="plain" :class="{ [$style.article]: plain }"/>
	</MkPagination>
</div>
</template>

<script lang="ts" setup>
import { computed, markRaw } from 'vue';
import * as Misskey from 'misskey-js';
import MkPagePreview from '@/components/MkPagePreview.vue';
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

const paginator = markRaw(new PagedPaginator('users/pages', {
	withControl: true,
	computedParams: computed(() => ({
		userId: props.user.id,
	})),
}));
</script>

<style lang="scss" module>
.article + .article {
	margin-top: var(--MI-cardPadding);
	padding-top: var(--MI-cardPadding);
	border-top: var(--MI-divider);
}
</style>

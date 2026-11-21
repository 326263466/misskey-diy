<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<div class="_pageBody">
	<MkPagination v-slot="{items}" :paginator="paginator" pageEmpty inPageFooter>
		<div class="_panel">
			<MkNote v-for="item in items" :key="item.id" :note="item.note" :class="$style.note"/>
		</div>
	</MkPagination>
</div>
</template>

<script lang="ts" setup>
import { computed, markRaw } from 'vue';
import * as Misskey from 'misskey-js';
import MkPagination from '@/components/MkPagination.vue';
import MkNote from '@/components/MkNote.vue';
import { PagedPaginator } from '@/utility/paged-paginator.js';

const props = defineProps<{
	user: Misskey.entities.User;
}>();

const paginator = markRaw(new PagedPaginator('users/reactions', {
	computedParams: computed(() => ({
		userId: props.user.id,
	})),
}));
</script>

<style lang="scss" module>
.note {
	border-radius: 0;

	& + .note { border-top: var(--MI-divider); }
}
</style>

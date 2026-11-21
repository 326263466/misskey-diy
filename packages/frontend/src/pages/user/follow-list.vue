<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<div>
	<MkPagination v-slot="{items}" :paginator="paginator" pageEmpty>
		<div :class="$style.users">
			<MkUserInfo v-for="user in items.map(x => type === 'following' ? x.followee! : x.follower!)" :key="user.id" :user="user"/>
		</div>
	</MkPagination>
</div>
</template>

<script lang="ts" setup>
import { computed, markRaw } from 'vue';
import * as Misskey from 'misskey-js';
import MkUserInfo from '@/components/MkUserInfo.vue';
import MkPagination from '@/components/MkPagination.vue';
import { PagedPaginator } from '@/utility/paged-paginator.js';

const props = defineProps<{
	user: Misskey.entities.User;
	type: 'following' | 'followers';
}>();

const followingPaginator = markRaw(new PagedPaginator('users/following', {
	pageSize: 20,
	computedParams: computed(() => ({
		userId: props.user.id,
	})),
}));

const followersPaginator = markRaw(new PagedPaginator('users/followers', {
	pageSize: 20,
	computedParams: computed(() => ({
		userId: props.user.id,
	})),
}));

const paginator = computed(() => props.type === 'following' ? followingPaginator : followersPaginator);

defineExpose({ paginator });
</script>

<style lang="scss" module>
.users {
	display: grid;
	grid-template-columns: repeat(auto-fill, minmax(min(260px, 100%), 1fr));
	grid-gap: var(--MI-cardGap);
}
</style>

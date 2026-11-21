<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<MkStickyContainer>
	<div class="_pageBody">
		<div>
			<MkPagination v-slot="{items}" :paginator="paginator" :controlTarget="toolbarTarget" withControl controlCard pageEmpty>
				<MkA v-for="list in items" :key="list.id" :class="[$style.list, { _panel: !plain, [$style.plain]: plain }]" :to="`/list/${ list.id }`">
					<div><Mfm :text="list.name" :plain="true" :nowrap="true"/></div>
					<MkAvatars v-if="list.userIds != null" :userIds="list.userIds"/>
				</MkA>
			</MkPagination>
		</div>
	</div>
</MkStickyContainer>
</template>

<script lang="ts" setup>
import { markRaw } from 'vue';
import * as Misskey from 'misskey-js';
import MkPagination from '@/components/MkPagination.vue';
import MkStickyContainer from '@/components/global/MkStickyContainer.vue';
import MkAvatars from '@/components/MkAvatars.vue';
import { PagedPaginator } from '@/utility/paged-paginator.js';

const props = withDefaults(defineProps<{
	user: Misskey.entities.UserDetailed;
	toolbarTarget?: HTMLElement | null;
	plain?: boolean;
}>(), {
	toolbarTarget: null,
	plain: false,
});

const paginator = markRaw(new PagedPaginator('users/lists/list', {
	pageSize: 10,
	withControl: true,
	params: {
		userId: props.user.id,
	},
}));
</script>

<style lang="scss" module>
.list {
	display: block;
	padding: var(--MI-cardPadding);
	border: var(--MI-divider);
	border-radius: 6px;
	margin-bottom: 8px;

	&:hover {
		border: solid 1px var(--MI_THEME-accent);
		text-decoration: none;
	}
}

.list.plain {
	margin: 0;
	padding-inline: 0;
	border: 0;
	border-radius: 0;

	& + .plain { border-top: var(--MI-divider); }
	&:first-child { padding-top: 0; }
	&:last-child { padding-bottom: 0; }
	&:hover { color: var(--MI_THEME-accent); }
}
</style>

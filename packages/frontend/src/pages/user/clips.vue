<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<div class="_pageBody">
	<div>
		<MkPagination v-slot="{items}" :paginator="paginator" :controlTarget="toolbarTarget" withControl controlCard pageEmpty inPageFooter>
			<MkA v-for="item in items" :key="item.id" :to="`/clips/${item.id}`" :class="[$style.item, { _panel: !plain, [$style.plain]: plain }]">
				<b><Mfm :text="item.name" :plain="true" :nowrap="true"/></b>
				<div v-if="item.description" :class="$style.description"><Mfm :text="item.description" :plain="true" :nowrap="true"/></div>
			</MkA>
		</MkPagination>
	</div>
</div>
</template>

<script lang="ts" setup>
import { computed, markRaw } from 'vue';
import * as Misskey from 'misskey-js';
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

const paginator = markRaw(new PagedPaginator('users/clips', {
	withControl: true,
	computedParams: computed(() => ({
		userId: props.user.id,
	})),
}));
</script>

<style lang="scss" module>
.item {
	display: block;
	padding: var(--MI-cardPadding);
}

.item.plain {
	padding-inline: 0;

	& + .plain { border-top: var(--MI-divider); }
	&:first-child { padding-top: 0; }
	&:last-child { padding-bottom: 0; }
}

.description {
	color: var(--MI_THEME-fgTransparentWeak);
	margin-top: 8px;
	padding-top: 8px;
	border-top: var(--MI-divider);
}
</style>

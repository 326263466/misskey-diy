<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<MkChannelList v-if="keyword !== ''" :paginator="paginator" directory inPageFooter/>
<MkResult v-else type="empty" :text="i18n.ts._channel.searchPlaceholder"/>
</template>

<script lang="ts" setup>
import { computed, markRaw } from 'vue';
import MkChannelList from '@/components/MkChannelList.vue';
import { i18n } from '@/i18n.js';
import { PagedPaginator } from '@/utility/paged-paginator.js';

type SearchType = 'nameAndDescription' | 'nameOnly';

// 搜索框和范围切换在频道页外框中；这里按地址里的关键词和范围显示结果。
const props = defineProps<{
	query?: string;
	type?: string;
}>();

const keyword = computed(() => props.query?.trim() ?? '');
const type = computed<SearchType>(() => props.type === 'nameOnly' ? 'nameOnly' : 'nameAndDescription');

const paginator = markRaw(new PagedPaginator('channels/search', {
	computedParams: computed(() => ({
		query: keyword.value,
		type: type.value,
	})),
}));
</script>

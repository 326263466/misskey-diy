<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<MkChannelList :paginator="paginator" directory inPageFooter/>
</template>

<script lang="ts" setup>
import { markRaw } from 'vue';
import MkChannelList from '@/components/MkChannelList.vue';
import { PagedPaginator } from '@/utility/paged-paginator.js';

const paginator = markRaw(new PagedPaginator('channels/owned', {
	params: { includeArchived: true },
}));
</script>

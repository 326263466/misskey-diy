<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<MkA :class="{ _panel: !plain }" :to="to">
	<div :class="$style.name"><Mfm :text="list.name" :plain="true" :nowrap="true"/> <slot name="suffix"></slot></div>
	<MkAvatars v-if="list.userIds != null" :userIds="list.userIds" :limit="limit" :link="false"/>
</MkA>
</template>

<script lang="ts" setup>
import * as Misskey from 'misskey-js';
import MkAvatars from '@/components/MkAvatars.vue';

defineProps<{
	list: Misskey.entities.UserList;
	to: string;
	limit?: number;
	plain?: boolean;
}>();
</script>

<style lang="scss" module>
.name {
	margin-bottom: 4px;
}
</style>

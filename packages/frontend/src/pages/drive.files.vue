<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<MkDriveContents/>
</template>

<script lang="ts" setup>
import MkDriveContents from '@/components/MkDriveContents.vue';

defineProps<{
	folder?: string;
}>();
</script>

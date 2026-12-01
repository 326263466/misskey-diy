<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<MkSigninDialog initialMode="forgot-password" autoSet @recoveryDone="emit('done')" @closed="emit('closed')"/>
</template>

<script lang="ts" setup>
import MkSigninDialog from '@/components/MkSigninDialog.vue';

const emit = defineEmits<{
	(ev: 'done'): void;
	(ev: 'closed'): void;
}>();
</script>

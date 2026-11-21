<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<PageWithHeader contentCard hideTitle>
	<template #header-actions><div ref="toolbarTarget"></div></template>
	<UserNotes :user="account" :toolbarTarget="toolbarTarget" plain/>
</PageWithHeader>
</template>

<script lang="ts" setup>
import { useTemplateRef } from 'vue';
import UserNotes from '@/pages/user/notes.vue';
import { ensureSignin } from '@/i.js';
import { i18n } from '@/i18n.js';
import { definePage } from '@/page.js';

const account = ensureSignin();
const toolbarTarget = useTemplateRef<HTMLElement>('toolbarTarget');

definePage(() => ({ title: i18n.ts._myCenter.myNotes, icon: 'ti ti-notes' }));
</script>

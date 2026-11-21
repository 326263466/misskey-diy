<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<PageWithHeader contentCard>
	<template #header-actions>
		<div ref="toolbarTarget"></div>
	</template>
	<UserPages :user="account" :toolbarTarget="toolbarTarget" plain/>
</PageWithHeader>
</template>

<script lang="ts" setup>
import { useTemplateRef } from 'vue';
import UserPages from '@/pages/user/pages.vue';
import { ensureSignin } from '@/i.js';
import { i18n } from '@/i18n.js';
import { definePage } from '@/page.js';

const account = ensureSignin();
const toolbarTarget = useTemplateRef<HTMLDivElement>('toolbarTarget');

definePage(() => ({ title: i18n.ts._myCenter.myArticles, icon: 'ti ti-file-description' }));
</script>

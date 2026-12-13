<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<PageWithHeader contentCard>
	<div class="_pageBody">
		<MkInstanceStats/>
	</div>
</PageWithHeader>
</template>

<script lang="ts" setup>
import { onMounted } from 'vue';
import MkInstanceStats from '@/components/MkInstanceStats.vue';
import { i18n } from '@/i18n.js';
import { definePage } from '@/page.js';
import { claimAchievement } from '@/utility/achievements.js';

onMounted(() => claimAchievement('viewInstanceChart'));

definePage(() => ({
	title: i18n.ts._adminMenu.charts,
	icon: 'ti ti-chart-line',
}));
</script>

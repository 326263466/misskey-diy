<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<div class="_pageBody">
	<MkAchievements :user="user" :card="!hideTitle" :hideTitle="hideTitle" :toolbarTarget="toolbarTarget" :withLocked="false"/>
</div>
</template>

<script lang="ts" setup>
import { onActivated, onDeactivated, onMounted, onUnmounted } from 'vue';
import * as Misskey from 'misskey-js';
import MkAchievements from '@/components/MkAchievements.vue';
import { claimAchievement } from '@/utility/achievements.js';
import { $i } from '@/i.js';

const props = withDefaults(defineProps<{
	user: Misskey.entities.User;
	hideTitle?: boolean;
	toolbarTarget?: HTMLElement | null;
}>(), {
	hideTitle: false,
	toolbarTarget: null,
});

let timer: number | null;

function viewAchievements3min() {
	if ($i && (props.user.id === $i.id)) {
		claimAchievement('viewAchievements3min');
	}
}

onMounted(() => {
	if (timer == null) timer = window.setTimeout(viewAchievements3min, 1000 * 60 * 3);
});

onUnmounted(() => {
	if (timer != null) {
		window.clearTimeout(timer);
		timer = null;
	}
});

onActivated(() => {
	if (timer == null) timer = window.setTimeout(viewAchievements3min, 1000 * 60 * 3);
});

onDeactivated(() => {
	if (timer != null) {
		window.clearTimeout(timer);
		timer = null;
	}
});
</script>

<style lang="scss" module>

</style>

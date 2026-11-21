<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<div class="_pageBody" :class="$style.root">
	<p :class="$style.period">{{ i18n.ts.perDay }} (UTC)</p>
	<div class="_gaps">
		<MkFoldableSection class="item">
			<template #header><i class="ti ti-activity"></i> {{ i18n.ts._dashboard.heatmap }}</template>
			<MkHeatmap :user="user" :src="'notes'" :refreshKey="refreshKey"/>
		</MkFoldableSection>
		<MkFoldableSection class="item">
			<template #header><i class="ti ti-pencil"></i> {{ i18n.ts._charts.notesIncDec }}</template>
			<XNotes :user="user" :refreshKey="refreshKey"/>
		</MkFoldableSection>
		<MkFoldableSection class="item">
			<template #header><i class="ti ti-users"></i> {{ i18n.ts._dashboard.followsAndFollowers }}</template>
			<XFollowing :user="user" :refreshKey="refreshKey"/>
		</MkFoldableSection>
		<MkFoldableSection v-if="showPv" class="item">
			<template #header><i class="ti ti-eye" aria-hidden="true"></i> {{ i18n.ts.numberOfProfileView }}</template>
			<XPv :user="user" :refreshKey="refreshKey"/>
		</MkFoldableSection>
	</div>
</div>
</template>

<script lang="ts" setup>
import * as Misskey from 'misskey-js';
import XPv from './activity.pv.vue';
import XNotes from './activity.notes.vue';
import XFollowing from './activity.following.vue';
import MkFoldableSection from '@/components/MkFoldableSection.vue';
import MkHeatmap from '@/components/MkHeatmap.vue';
import { i18n } from '@/i18n.js';

const props = withDefaults(defineProps<{
	user: Misskey.entities.User;
	showPv?: boolean;
	refreshKey?: number;
}>(), {
	showPv: true,
});

</script>

<style lang="scss" module>
.root .period {
	margin: 0 0 var(--MI-marginHalf);
	color: var(--MI_THEME-fgTransparentWeak);
	font-size: .85em;
}
</style>

<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<span :class="$style.root">
	<slot></slot>
	<i v-if="user.isBot" class="ti ti-robot-face" :class="$style.bot" role="img" :aria-label="i18n.ts._role._condition.isBot" :title="i18n.ts._role._condition.isBot"></i>
</span>
</template>

<script lang="ts" setup>
import { i18n } from '@/i18n.js';
import { useUserProfile } from '@/composables/use-user-profile.js';

const props = defineProps<{
	user: { id?: string; isBot?: boolean };
}>();

const user = useUserProfile(() => props.user);
</script>

<style lang="scss" module>
.root {
	display: inline-flex;
	flex: 0 1 auto;
	align-items: center;
	gap: var(--MI-userIdentityGap);
	min-width: 0;
	max-width: 100%;
	white-space: nowrap;
}

.bot {
	flex: none;
	font-size: .875em;
	color: var(--MI-roleBadgeFg);
}
</style>

<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<span v-if="staffRole || role" :class="[$style.root, { [$style.compact]: compact, [$style.large]: large }]">
	<span v-if="staffRole" :class="[$style.role, staffRole === 'administrator' ? $style.administrator : $style.moderator]" :data-staff-role="staffRole">
		<i class="ti ti-shield-check" :class="$style.icon" aria-hidden="true"></i>
		<span :class="$style.name">{{ staffRole === 'administrator' ? i18n.ts.administrator : i18n.ts.moderator }}</span>
	</span>
	<span v-if="role" :class="$style.role" data-personal-role>
		<span :class="$style.name">{{ role.name }}</span>
	</span>
</span>
</template>

<script lang="ts" setup>
import { computed } from 'vue';
import { i18n } from '@/i18n.js';

type RoleBadge = {
	name: string;
	color?: string | null;
	isAdministrator?: boolean;
	isModerator?: boolean;
};

const props = withDefaults(defineProps<{
	user: {
		badgeRoles?: RoleBadge[];
		staffRole?: 'administrator' | 'moderator' | null;
		host?: string | null;
	};
	compact?: boolean;
	large?: boolean;
}>(), {
	compact: false,
	large: false,
});

// Staff identity is supplied by the server and belongs to this instance only.
const staffRole = computed(() => {
	const identity = props.user.staffRole;
	return props.user.host == null && (identity === 'administrator' || identity === 'moderator') ? identity : null;
});
const role = computed(() => {
	const worn = props.user.badgeRoles?.[0];
	// A worn staff role repeats the independent identity marker. Other personal
	// roles remain visible, regardless of how they were assigned or colored.
	return staffRole.value && (worn?.isAdministrator || worn?.isModerator) ? undefined : worn;
});
</script>

<style lang="scss" module>
.root {
	display: inline-flex;
	flex: 0 1 auto;
	flex-wrap: wrap;
	align-items: center;
	gap: var(--MI-userIdentityGap);
	min-width: 0;
	max-width: 100%;
	cursor: default;
	vertical-align: middle;
	font-size: 11px;
	line-height: 1.2;
}

.role {
	display: inline-flex;
	flex: 0 1 auto;
	align-items: center;
	min-width: 0;
	min-height: 20px;
	box-sizing: border-box;
	padding: 1px 8px;
	border-radius: var(--MI-roleBadgeRadius);
	background: var(--MI-roleBadgeBg);
	color: var(--MI-roleBadgeFg);
	font-weight: 500;
	text-decoration: none;
	gap: var(--MI-userIdentityGap);

	&.administrator {
		background: var(--MI-roleBadgeWarmBg);
		color: var(--MI-roleBadgeWarmFg);
	}

	&.moderator {
		background: var(--MI-roleBadgeBg);
		color: var(--MI-roleBadgeFg);
	}
}

.icon {
	flex: none;
	font-size: 1.1em;
}

.name {
	min-width: 0;
	white-space: normal;
	overflow-wrap: anywhere;
}

.compact {
	flex-wrap: nowrap;
	font-size: 10px;

	.role {
		min-height: 18px;
		padding: 1px 7px;
	}

	.name {
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
}

.large {
	justify-content: center;
	font-size: 15px;
	line-height: 1.5;

	.role {
		min-height: 28px;
		padding: 2px 12px;
	}
}
</style>

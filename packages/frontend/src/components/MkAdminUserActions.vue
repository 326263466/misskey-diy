<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<div v-if="($i?.isAdmin || $i?.isModerator) && !isSystemAccount(user) && !deleting" class="_adminTableTools">
	<button v-if="hasEditableRoles && ($i.isAdmin || user.staffRole !== 'administrator')" ref="roleTrigger" type="button" class="_button _textButton" aria-haspopup="dialog" :disabled="busy || refreshing" @click="rolesOpen = true">{{ i18n.ts._adminUser.manageRoles }}</button>
	<button v-if="canChangeSuspension(user)" type="button" class="_button _textButton" :disabled="busy || refreshing" @click="changeAccount(user, user.isSuspended ? 'unsuspend' : 'suspend')">{{ user.isSuspended ? i18n.ts.unsuspend : i18n.ts.suspend }}</button>
	<button v-if="canDeleteAccount(user)" type="button" class="_button _textButton" :class="$style.dangerAction" :disabled="busy || refreshing" @click="changeAccount(user, 'delete')">{{ i18n.ts.deleteAccount }}</button>
</div>
<Teleport v-if="rolesOpen && pageActive && !deleting" to="#misskey-popups" defer>
	<RoleMembershipDialog :subject="{ kind: 'user', user }" :returnFocusTo="roleTrigger" @closed="rolesOpen = false"/>
</Teleport>
</template>

<script lang="ts" setup>
import { defineAsyncComponent, inject, onDeactivated, ref, useTemplateRef, watch } from 'vue';
import type { AdminActionUser } from '@/composables/use-admin-account-actions.js';
import { canChangeSuspension, canDeleteAccount, isSystemAccount, useAdminAccountActions } from '@/composables/use-admin-account-actions.js';
import { $i } from '@/i.js';
import { i18n } from '@/i18n.js';
import { DI } from '@/di.js';

const RoleMembershipDialog = defineAsyncComponent(() => import('@/pages/admin/roles.membership-dialog.vue'));
const rolesOpen = ref(false);
const roleTrigger = useTemplateRef('roleTrigger');
const pageActive = inject(DI.pageActive, ref(true));
watch(pageActive, active => { if (!active) rolesOpen.value = false; });
onDeactivated(() => { rolesOpen.value = false; });

defineProps<{
	user: AdminActionUser;
	deleting?: boolean;
	refreshing?: boolean;
	hasEditableRoles: boolean;
}>();

const { busy, changeAccount } = useAdminAccountActions();
</script>

<style lang="scss" module>
.dangerAction {
	color: var(--MI_THEME-error);
}
</style>

<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<MkModalWindow ref="dialog" admin :width="680" :height="720" closeButtonRight :closeOnBackdrop="false" :withCloseButton="!saving" headerIcon="ti ti-badge" role="dialog" aria-modal="true" tabindex="-1" :aria-label="title" @close="cancel" @closed="emit('closed')">
	<template #header>{{ title }}</template>
	<div :class="$style.body" :inert="saving" :aria-busy="saving">
		<RoleEditor v-model="draft"/>
	</div>
	<template #footer><MkAdminDialogFooter :busy="saving" :disabled="!draft.name.trim()" @cancel="cancel" @save="save"/></template>
</MkModalWindow>
</template>

<script lang="ts" setup>
import { computed, ref, useTemplateRef } from 'vue';
import type { entities } from 'misskey-js';
import RoleEditor from './roles.editor.vue';
import MkAdminDialogFooter from '@/components/MkAdminDialogFooter.vue';
import MkModalWindow from '@/components/MkModalWindow.vue';
import { rolesCache } from '@/cache.js';
import { i18n } from '@/i18n.js';
import * as os from '@/os.js';
import { genId } from '@/utility/id.js';
import { deepClone } from '@/utility/clone.js';

const props = defineProps<{ role?: entities.Role; target?: 'manual' | 'conditional' }>();
const emit = defineEmits<{ closed: []; saved: [id: string] }>();
const title = computed(() => props.role ? `${i18n.ts._role.edit} · ${props.role.name}` : i18n.ts._role.new);
const dialog = useTemplateRef('dialog');
const saving = ref(false);
type Draft = InstanceType<typeof RoleEditor>['$props']['modelValue'];
const draft = ref<Draft>(props.role ? deepClone(props.role) : {
	name: i18n.ts._role.newName, description: '', color: null, iconUrl: null, displayOrder: 0,
	isAdministrator: false, isModerator: false, isPublic: false, isExplorable: false,
	asBadge: false, canEditMembersByModerator: false, preserveAssignmentOnMoveAccount: false,
	target: props.target ?? 'manual', condFormula: { id: genId(), type: 'isRemote' }, policies: {},
});

function cancel() {
	if (!saving.value) dialog.value?.close();
}

async function save() {
	if (saving.value || !draft.value.name.trim()) return;
	saving.value = true;
	try {
		let id = props.role?.id;
		const options = deepClone(draft.value);
		if (id) await os.apiWithDialog('admin/roles/update', { ...options, roleId: id });
		else id = (await os.apiWithDialog('admin/roles/create', options)).id;
		rolesCache.delete();
		void rolesCache.fetch().catch(() => {});
		emit('saved', id);
		dialog.value?.close();
	} catch {
		// Keep the draft after the API error dialog.
	} finally {
		saving.value = false;
	}
}
</script>

<style lang="scss" module>
.body { padding: var(--MI-cardPadding); }
</style>

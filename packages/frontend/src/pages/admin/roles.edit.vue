<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<PageWithHeader contentCard>
	<Teleport v-if="pageActive && active" to="#misskey-popups" defer>
		<RoleEditorDialog :role="role" @saved="savedRoleId = $event" @closed="leave"/>
	</Teleport>
</PageWithHeader>
</template>

<script lang="ts" setup>
import { inject, onActivated, onDeactivated, ref } from 'vue';
import RoleEditorDialog from './roles.editor-dialog.vue';
import { misskeyApi } from '@/utility/misskey-api.js';
import { i18n } from '@/i18n.js';
import { definePage } from '@/page.js';
import { useRouter } from '@/router.js';
import { DI } from '@/di.js';

const props = defineProps<{ id?: string }>();
const router = useRouter();
const closeWindow = inject<(() => void) | null>('pageWindowClose', null);
const pageActive = inject(DI.pageActive, ref(true));
const active = ref(true);
onActivated(() => { active.value = true; });
onDeactivated(() => { active.value = false; });
const role = props.id ? await misskeyApi('admin/roles/show', { roleId: props.id }) : undefined;
const savedRoleId = ref(props.id);

function leave() {
	if (closeWindow) closeWindow();
	else if (savedRoleId.value) router.replace('/admin/roles/:id', { params: { id: savedRoleId.value } });
	else router.replace('/admin/roles');
}

definePage(() => ({
	title: role ? `${i18n.ts._role.edit} · ${role.name}` : i18n.ts._role.new,
	icon: 'ti ti-badge',
}));
</script>

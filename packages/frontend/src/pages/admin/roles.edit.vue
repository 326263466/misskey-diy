<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<PageWithHeader contentCard>
	<div class="_pageBody">
		<XEditor v-if="data" v-model="data"/>
	</div>
	<template #footer>
		<div :class="$style.footer">
			<div class="_pageFooter _formActions">
				<MkButton primary rounded :disabled="saving || !data" @click="save"><i class="ti ti-check"></i> {{ i18n.ts.save }}</MkButton>
			</div>
		</div>
	</template>
</PageWithHeader>
</template>

<script lang="ts" setup>
import { inject, onActivated, onBeforeUnmount, onDeactivated, ref, watch } from 'vue';
import * as Misskey from 'misskey-js';
import XEditor from './roles.editor.vue';
import { genId } from '@/utility/id.js';
import * as os from '@/os.js';
import { misskeyApi } from '@/utility/misskey-api.js';
import { i18n } from '@/i18n.js';
import { definePage } from '@/page.js';
import MkButton from '@/components/MkButton.vue';
import { rolesCache } from '@/cache.js';
import { useRouter } from '@/router.js';
import { deepClone } from '@/utility/clone.js';
import { DI } from '@/di.js';

const router = useRouter();
const closeWindow = inject<(() => void) | null>('pageWindowClose', null);

const props = defineProps<{
	id?: string;
}>();

type RoleLike = Pick<Misskey.entities.Role, 'name' | 'description' | 'isAdministrator' | 'isModerator' | 'color' | 'iconUrl' | 'target' | 'isPublic' | 'isExplorable' | 'asBadge' | 'canEditMembersByModerator' | 'displayOrder' | 'preserveAssignmentOnMoveAccount'> & {
	condFormula: any;
	policies: any;
};

const role = ref<Misskey.entities.Role | null>(null);
const data = ref<RoleLike | null>(null);
const saving = ref(false);
const pageActive = inject(DI.pageActive, ref(true));
let active = true;
let pageGeneration = 0;
let editVersion = 0;

watch(data, () => { editVersion++; }, { deep: true, flush: 'sync' });
watch(pageActive, value => { if (!value) pageGeneration++; }, { flush: 'sync' });
watch(() => props.id, () => { pageGeneration++; }, { flush: 'sync' });
onActivated(() => { active = true; });
onDeactivated(() => { active = false; pageGeneration++; });
onBeforeUnmount(() => { active = false; pageGeneration++; });

if (props.id) {
	role.value = await misskeyApi('admin/roles/show', {
		roleId: props.id,
	});

	data.value = role.value;
} else {
	data.value = {
		name: i18n.ts._role.newName,
		description: '',
		isAdministrator: false,
		isModerator: false,
		color: null,
		iconUrl: null,
		target: 'manual',
		condFormula: { id: genId(), type: 'isRemote' },
		isPublic: false,
		isExplorable: false,
		asBadge: false,
		canEditMembersByModerator: false,
		displayOrder: 0,
		preserveAssignmentOnMoveAccount: false,
		policies: {},
	};
}

async function save() {
	if (saving.value || data.value === null || !active || !pageActive.value) return;
	const options = deepClone(data.value);
	const generation = pageGeneration;
	const version = editVersion;
	const roleId = role.value?.id;
	saving.value = true;
	try {
		let savedRoleId: string;
		if (roleId) {
			await os.apiWithDialog('admin/roles/update', { roleId, ...options });
			savedRoleId = roleId;
		} else {
			const created = await os.apiWithDialog('admin/roles/create', { ...options });
			savedRoleId = created.id;
			// 保留已创建的角色，返回缓存页面继续编辑时使用更新接口。
			role.value = created;
		}
		rolesCache.delete();
		if (!active || !pageActive.value || generation !== pageGeneration) return;
		os.toast(roleId ? i18n.ts.saved : i18n.ts.created, 'success');
		if (version !== editVersion) return;
		if (closeWindow) closeWindow();
		else router.push('/admin/roles/:id', { params: { id: savedRoleId } });
	} catch {
		// apiWithDialog 已提示错误，保存失败保留草稿和当前页面。
	} finally {
		saving.value = false;
	}
}

definePage(() => ({
	title: role.value ? `${i18n.ts._role.edit}: ${role.value.name}` : i18n.ts._role.new,
	icon: 'ti ti-badge',
}));
</script>

<style lang="scss" module>
.footer {
	-webkit-backdrop-filter: var(--MI-blur, blur(15px));
	backdrop-filter: var(--MI-blur, blur(15px));
}
</style>

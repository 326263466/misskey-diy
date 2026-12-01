<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<MkModalWindow ref="windowEl" :width="540" :height="680" autoHeight closeButtonRight :closeOnBackdrop="false" :withCloseButton="!busy" headerIcon="ti ti-sparkles" role="dialog" aria-modal="true" :aria-label="title" @close="close" @closed="emit('closed')">
	<template #header>{{ title }}</template>
	<div class="_spacer _spacerCard _gaps_m" :inert="busy">
		<div :class="$style.preview">
			<div :class="[$style.previewItem, $style.light]">
				<MkAvatar style="width: 60px; height: 60px;" :user="$i" :decorations="previewDecorations" forceShowDecoration/>
			</div>
			<div :class="[$style.previewItem, $style.dark]">
				<MkAvatar style="width: 60px; height: 60px;" :user="$i" :decorations="previewDecorations" forceShowDecoration/>
			</div>
		</div>
		<div class="_gaps_s">
			<MkRange v-model="scale" continuousUpdate :min="0.5" :max="1.5" :step="0.01" :textConverter="(v) => `${Math.round(v * 100)}%`">
				<template #label>{{ i18n.ts._avatarDecoration.scale }}</template>
				<template #caption>{{ i18n.ts._avatarDecoration.scaleDescription }}</template>
			</MkRange>
			<MkButton small :disabled="url === ''" :wait="fitting" @click="autoFit"><i class="ti ti-wand" aria-hidden="true"></i> {{ i18n.ts._avatarDecoration.autoFit }}</MkButton>
		</div>
		<MkInput v-model="name">
			<template #label>{{ i18n.ts.name }}</template>
		</MkInput>
		<MkInput v-model="url">
			<template #label>{{ i18n.ts.imageUrl }}</template>
		</MkInput>
		<MkInput v-model="category" :datalist="props.categories || []">
			<template #label>{{ i18n.ts.category }}</template>
		</MkInput>
		<MkTextarea v-model="description" :rows="2">
			<template #label>{{ i18n.ts.description }}</template>
		</MkTextarea>
		<MkFolder>
			<template #label>{{ i18n.ts.availableRoles }}</template>
			<template #suffix>{{ rolesThatCanBeUsedThisDecoration.length === 0 ? i18n.ts.all : rolesThatCanBeUsedThisDecoration.length }}</template>

			<div class="_gaps">
				<MkButton rounded @click="addRole"><i class="ti ti-plus"></i> {{ i18n.ts.add }}</MkButton>

				<div v-for="role in rolesThatCanBeUsedThisDecoration" :key="role.id" :class="$style.roleItem">
					<MkRolePreview :class="$style.role" :role="role" :forModeration="true" :detailed="false" style="pointer-events: none;"/>
					<button v-if="role.target === 'manual'" type="button" class="_button _iconButton" :class="$style.roleUnassign" :aria-label="`${i18n.ts.remove} · ${role.name}`" @click="removeRole(role, $event)"><i class="ti ti-x"></i></button>
					<button v-else class="_button" :class="$style.roleUnassign" disabled><i class="ti ti-ban"></i></button>
				</div>
			</div>
		</MkFolder>
		<MkButton v-if="avatarDecoration" danger @click="runAction(del)"><i class="ti ti-trash"></i> {{ i18n.ts.delete }}</MkButton>
	</div>
	<template #footer>
		<MkAdminDialogFooter :busy="busy" :disabled="!name.trim() || !url.trim() || fitting" :submitLabel="avatarDecoration ? i18n.ts.save : i18n.ts.create" @cancel="close" @save="runAction(done)"/>
	</template>
</MkModalWindow>
</template>

<script lang="ts" setup>
import { computed, onBeforeUnmount, watch, ref, useTemplateRef } from 'vue';
import * as Misskey from 'misskey-js';
import { useAdminPresentation } from '@/admin/context.js';
import MkModalWindow from '@/components/MkModalWindow.vue';
import MkAdminDialogFooter from '@/components/MkAdminDialogFooter.vue';
import MkButton from '@/components/MkButton.vue';
import MkInput from '@/components/MkInput.vue';
import MkFolder from '@/components/MkFolder.vue';
import * as os from '@/os.js';
import { misskeyApi } from '@/utility/misskey-api.js';
import { i18n } from '@/i18n.js';
import MkRolePreview from '@/components/MkRolePreview.vue';
import MkTextarea from '@/components/MkTextarea.vue';
import MkRange from '@/components/MkRange.vue';
import { ensureSignin } from '@/i.js';
import { isAccountSessionErrorHandled } from '@/utility/account-session-error.js';

const $i = ensureSignin();

const props = defineProps<{
	avatarDecoration?: Misskey.entities.AdminAvatarDecorationsListResponse[number],
	categories?: string[],
}>();

const emit = defineEmits<{
	(ev: 'done', v: { deleted?: boolean; updated?: any; created?: any }): void,
	(ev: 'closed'): void
}>();

const adminPresentation = useAdminPresentation();
const windowEl = useTemplateRef('windowEl');
const title = computed(() => props.avatarDecoration ? `${i18n.ts.edit} · ${props.avatarDecoration.name}` : i18n.ts._avatarDecoration.new);
const busy = ref(false);

function close() {
	if (!busy.value) windowEl.value?.close();
}

async function runAction(action: () => Promise<void>) {
	if (busy.value) return;
	busy.value = true;
	try {
		await action();
	} catch {
		// API 错误由请求弹窗显示，保留编辑内容以便重试。
	} finally {
		busy.value = false;
	}
}

const url = ref<string>(props.avatarDecoration ? props.avatarDecoration.url : '');
const name = ref<string>(props.avatarDecoration ? props.avatarDecoration.name : '');
const category = ref<string>(props.avatarDecoration?.category ? props.avatarDecoration.category : '');
const description = ref<string>(props.avatarDecoration ? props.avatarDecoration.description : '');
const scale = ref<number>(props.avatarDecoration?.scale ?? 1);
const previewDecorations = computed(() => url.value !== '' ? [{ url: url.value, scale: scale.value }] : []);
const roleIdsThatCanBeUsedThisDecoration = ref([...(props.avatarDecoration?.roleIdsThatCanBeUsedThisDecoration ?? [])]);
const rolesThatCanBeUsedThisDecoration = ref<Misskey.entities.Role[]>([]);

watch(roleIdsThatCanBeUsedThisDecoration, async ids => {
	const resolved = await Promise.all(ids.map(id => misskeyApi('admin/roles/show', { roleId: id }).catch(() => null)));
	if (roleIdsThatCanBeUsedThisDecoration.value === ids) rolesThatCanBeUsedThisDecoration.value = resolved.filter(role => role != null);
}, { immediate: true });

const fitting = ref(false);
let unmounted = false;
onBeforeUnmount(() => { unmounted = true; });

async function autoFit() {
	const target = url.value;
	if (target === '' || fitting.value) return;
	fitting.value = true;
	try {
		const result = await misskeyApi('admin/avatar-decorations/suggest-scale', { url: target });
		// 计算期间改了图片地址或关闭了窗口，结果已不适用。
		if (unmounted || url.value !== target) return;
		if (result.scale == null) {
			os.alert({ type: 'info', text: i18n.ts._avatarDecoration.autoFitUnsupported });
		} else if (Math.abs(result.scale - scale.value) < 0.005) {
			os.toast(i18n.ts._avatarDecoration.autoFitted);
		} else {
			scale.value = result.scale;
		}
	} catch (error) {
		if (!unmounted && !isAccountSessionErrorHandled(error)) {
			os.toast(i18n.ts._avatarDecoration.autoFitFailed, 'error');
		}
	} finally {
		fitting.value = false;
	}
}

async function addRole() {
	const roles = await misskeyApi('admin/roles/list');
	const currentRoleIds = roleIdsThatCanBeUsedThisDecoration.value;

	const { canceled, result: roleId } = await os.select({
		admin: adminPresentation.value,
		items: roles.filter(r => r.isPublic).filter(r => !currentRoleIds.includes(r.id)).map(r => ({ label: r.name, value: r.id })),
	});
	if (canceled || roleId == null) return;

	roleIdsThatCanBeUsedThisDecoration.value = [...roleIdsThatCanBeUsedThisDecoration.value, roleId];
}

async function removeRole(role: Misskey.entities.Role, ev: PointerEvent) {
	roleIdsThatCanBeUsedThisDecoration.value = roleIdsThatCanBeUsedThisDecoration.value.filter(id => id !== role.id);
}

async function done() {
	const params = {
		url: url.value,
		name: name.value,
		description: description.value,
		category: category.value,
		// 滑条按步长换算会带出浮点误差，保存前取到百分位。
		scale: Math.round(scale.value * 100) / 100,
		roleIdsThatCanBeUsedThisDecoration: [...roleIdsThatCanBeUsedThisDecoration.value],
	};

	if (props.avatarDecoration) {
		await os.apiWithDialog('admin/avatar-decorations/update', {
			id: props.avatarDecoration.id,
			...params,
		});

		emit('done', {
			updated: {
				id: props.avatarDecoration.id,
				...params,
			},
		});

		windowEl.value?.close();
	} else {
		const created = await os.apiWithDialog('admin/avatar-decorations/create', params);

		emit('done', {
			created: created,
		});

		windowEl.value?.close();
	}
}

async function del() {
	if (props.avatarDecoration == null) return;

	const { canceled } = await os.confirm({
		admin: adminPresentation.value,
		type: 'warning',
		text: i18n.tsx.deleteAreYouSure({ x: name.value }),
	});
	if (canceled) return;

	// 失败提示由 apiWithDialog 处理
	await os.apiWithDialog('admin/avatar-decorations/delete', {
		id: props.avatarDecoration.id,
	}).then(() => {
		emit('done', {
			deleted: true,
		});
		windowEl.value?.close();
	}, () => {});
}
</script>

<style lang="scss" module>
.preview {
	display: grid;
	place-items: center;
	grid-template-columns: 1fr 1fr;
	grid-template-rows: 1fr;
	gap: var(--MI-margin);
}

.previewItem {
	width: 100%;
	height: 100%;
	min-height: 160px;
	display: flex;
	align-items: center;
	justify-content: center;
	border-radius: var(--MI-radius);

	&.light {
		background: #eee;
	}

	&.dark {
		background: #222;
	}
}

.roleItem {
	display: flex;
}

.role {
	flex: 1;
}

.roleUnassign {
	width: 32px;
	height: 32px;
	margin-left: 8px;
	align-self: center;
}

</style>

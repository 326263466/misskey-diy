<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<MkModalWindow ref="windowEl" :width="540" :height="680" autoHeight closeButtonRight :closeOnBackdrop="false" :withCloseButton="!busy" headerIcon="ti ti-icons" role="dialog" aria-modal="true" :aria-label="title" @close="close" @closed="emit('closed')">
	<template #header>{{ title }}</template>
	<div class="_spacer _spacerCard _gaps_m" :inert="busy">
		<div v-if="imgUrl != null" :class="$style.imgs">
			<div style="background: #000;" :class="$style.imgContainer">
				<img :src="imgUrl" :class="$style.img"/>
			</div>
			<div style="background: #222;" :class="$style.imgContainer">
				<img :src="imgUrl" :class="$style.img"/>
			</div>
			<div style="background: #ddd;" :class="$style.imgContainer">
				<img :src="imgUrl" :class="$style.img"/>
			</div>
			<div style="background: #fff;" :class="$style.imgContainer">
				<img :src="imgUrl" :class="$style.img"/>
			</div>
		</div>
		<MkButton rounded style="margin: 0 auto;" @click="changeImage">{{ i18n.ts.selectFile }}</MkButton>
		<MkInput v-model="name" pattern="[a-z0-9_]" autocapitalize="off">
			<template #label>{{ i18n.ts.name }}</template>
		</MkInput>
		<MkInput v-model="category" :datalist="customEmojiCategories.filter(x => x != null)">
			<template #label>{{ i18n.ts.category }}</template>
		</MkInput>
		<MkInput v-model="aliases" autocapitalize="off">
			<template #label>{{ i18n.ts.tags }}</template>
			<template #caption>
				{{ i18n.ts.theKeywordWhenSearchingForCustomEmoji }}<br/>
				{{ i18n.ts.setMultipleBySeparatingWithSpace }}
			</template>
		</MkInput>
		<MkInput v-model="license" :mfmAutocomplete="true">
			<template #label>{{ i18n.ts.license }}</template>
		</MkInput>
		<MkFolder>
			<template #label>{{ i18n.ts.rolesThatCanBeUsedThisEmojiAsReaction }}</template>
			<template #suffix>{{ rolesThatCanBeUsedThisEmojiAsReaction.length === 0 ? i18n.ts.all : rolesThatCanBeUsedThisEmojiAsReaction.length }}</template>

			<div class="_gaps">
				<MkButton rounded @click="addRole"><i class="ti ti-plus"></i> {{ i18n.ts.add }}</MkButton>

				<div v-for="role in rolesThatCanBeUsedThisEmojiAsReaction" :key="role.id" :class="$style.roleItem">
					<MkRolePreview :class="$style.role" :role="role" :forModeration="true" :detailed="false" style="pointer-events: none;"/>
					<button v-if="role.target === 'manual'" type="button" class="_button _iconButton" :class="$style.roleUnassign" :aria-label="`${i18n.ts.remove} · ${role.name}`" @click="removeRole(role)"><i class="ti ti-x"></i></button>
					<button v-else class="_button" :class="$style.roleUnassign" disabled><i class="ti ti-ban"></i></button>
				</div>

				<MkInfo>{{ i18n.ts.rolesThatCanBeUsedThisEmojiAsReactionEmptyDescription }}</MkInfo>
				<MkInfo warn>{{ i18n.ts.rolesThatCanBeUsedThisEmojiAsReactionPublicRoleWarn }}</MkInfo>
			</div>
		</MkFolder>
		<MkSwitch v-model="isSensitive">{{ i18n.ts.sensitive }}</MkSwitch>
		<MkSwitch v-model="localOnly">{{ i18n.ts.localOnly }}</MkSwitch>
		<MkButton v-if="emoji" danger @click="runAction(del)"><i class="ti ti-trash"></i> {{ i18n.ts.delete }}</MkButton>
	</div>
	<template #footer>
		<MkAdminDialogFooter :busy="busy" :disabled="!name.trim() || (!emoji && !file)" :submitLabel="emoji ? i18n.ts.save : i18n.ts.create" @cancel="close" @save="runAction(done)"/>
	</template>
</MkModalWindow>
</template>

<script lang="ts" setup>
import { computed, watch, ref, useTemplateRef } from 'vue';
import * as Misskey from 'misskey-js';
import { useAdminPresentation } from '@/admin/context.js';
import MkModalWindow from '@/components/MkModalWindow.vue';
import MkAdminDialogFooter from '@/components/MkAdminDialogFooter.vue';
import MkButton from '@/components/MkButton.vue';
import MkInput from '@/components/MkInput.vue';
import MkInfo from '@/components/MkInfo.vue';
import MkFolder from '@/components/MkFolder.vue';
import * as os from '@/os.js';
import { misskeyApi } from '@/utility/misskey-api.js';
import { i18n } from '@/i18n.js';
import { customEmojiCategories } from '@/custom-emojis.js';
import MkSwitch from '@/components/MkSwitch.vue';
import { selectFile } from '@/utility/drive.js';
import MkRolePreview from '@/components/MkRolePreview.vue';

const props = defineProps<{
	emoji?: Misskey.entities.EmojiDetailed,
}>();

const emit = defineEmits<{
	(ev: 'done', v: { deleted?: boolean; updated?: Misskey.entities.EmojiDetailed; created?: Misskey.entities.EmojiDetailed }): void,
	(ev: 'closed'): void
}>();

const adminPresentation = useAdminPresentation();
const windowEl = useTemplateRef('windowEl');
const title = computed(() => props.emoji ? `${i18n.ts.edit} · :${props.emoji.name}:` : i18n.ts.addEmoji);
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

const name = ref<string>(props.emoji ? props.emoji.name : '');
const category = ref<string>(props.emoji?.category ? props.emoji.category : '');
const aliases = ref<string>(props.emoji ? props.emoji.aliases.join(' ') : '');
const license = ref<string>(props.emoji?.license ? props.emoji.license : '');
const isSensitive = ref(props.emoji ? props.emoji.isSensitive : false);
const localOnly = ref(props.emoji ? props.emoji.localOnly : false);
const roleIdsThatCanBeUsedThisEmojiAsReaction = ref([...(props.emoji?.roleIdsThatCanBeUsedThisEmojiAsReaction ?? [])]);
const rolesThatCanBeUsedThisEmojiAsReaction = ref<Misskey.entities.Role[]>([]);
const file = ref<Misskey.entities.DriveFile>();

watch(roleIdsThatCanBeUsedThisEmojiAsReaction, async ids => {
	const resolved = await Promise.all(ids.map(id => misskeyApi('admin/roles/show', { roleId: id }).catch(() => null)));
	if (roleIdsThatCanBeUsedThisEmojiAsReaction.value === ids) rolesThatCanBeUsedThisEmojiAsReaction.value = resolved.filter(role => role != null);
}, { immediate: true });

const imgUrl = computed(() => file.value ? file.value.url : props.emoji ? props.emoji.url : null);

async function changeImage(ev: PointerEvent) {
	const selected = await selectFile({
		anchorElement: ev.currentTarget ?? ev.target,
		multiple: false,
	});
	if (!selected) return;
	file.value = selected;
	const candidate = selected.name.replace(/\.(.+)$/, '');
	if (candidate.match(/^[a-z0-9_]+$/)) {
		name.value = candidate;
	}
}

async function addRole() {
	const roles = await misskeyApi('admin/roles/list');
	const currentRoleIds = roleIdsThatCanBeUsedThisEmojiAsReaction.value;

	const { canceled, result: roleId } = await os.select({
		admin: adminPresentation.value,
		items: roles.filter(r => r.isPublic).filter(r => !currentRoleIds.includes(r.id)).map(r => ({ label: r.name, value: r.id })),
	});
	if (canceled || roleId == null) return;

	roleIdsThatCanBeUsedThisEmojiAsReaction.value = [...roleIdsThatCanBeUsedThisEmojiAsReaction.value, roleId];
}

async function removeRole(role: Misskey.entities.RoleLite) {
	roleIdsThatCanBeUsedThisEmojiAsReaction.value = roleIdsThatCanBeUsedThisEmojiAsReaction.value.filter(id => id !== role.id);
}

async function done() {
	const params = {
		name: name.value,
		category: category.value === '' ? null : category.value,
		aliases: aliases.value.split(' ').filter(x => x !== ''),
		license: license.value === '' ? null : license.value,
		isSensitive: isSensitive.value,
		localOnly: localOnly.value,
		roleIdsThatCanBeUsedThisEmojiAsReaction: [...roleIdsThatCanBeUsedThisEmojiAsReaction.value],
		fileId: file.value ? file.value.id : undefined,
	} satisfies Misskey.entities.AdminEmojiUpdateRequest;

	if (props.emoji) {
		const emojiDetailed = {
			id: props.emoji.id,
			aliases: params.aliases,
			name: params.name,
			category: params.category,
			host: props.emoji.host,
			url: file.value ? file.value.url : props.emoji.url,
			license: params.license,
			isSensitive: params.isSensitive,
			localOnly: params.localOnly,
			roleIdsThatCanBeUsedThisEmojiAsReaction: params.roleIdsThatCanBeUsedThisEmojiAsReaction,
		} satisfies Misskey.entities.EmojiDetailed;

		await os.apiWithDialog('admin/emoji/update', {
			id: props.emoji.id,
			...params,
		});

		emit('done', {
			updated: emojiDetailed,
		});

		windowEl.value?.close();
	} else {
		if (params.fileId == null) return;

		const created = await os.apiWithDialog('admin/emoji/add', {
			...params,
			fileId: params.fileId, // TSを黙らすため
		});

		emit('done', {
			created: created,
		});

		windowEl.value?.close();
	}
}

async function del() {
	if (!props.emoji) return;
	const { canceled } = await os.confirm({
		admin: adminPresentation.value,
		type: 'warning',
		text: i18n.tsx.deleteAreYouSure({ x: name.value }),
	});
	if (canceled) return;

	// 失败提示由 apiWithDialog 处理
	await os.apiWithDialog('admin/emoji/delete', {
		id: props.emoji.id,
	}).then(() => {
		emit('done', {
			deleted: true,
		});
		windowEl.value?.close();
	}, () => {});
}
</script>

<style lang="scss" module>
.imgs {
	display: flex;
	gap: 8px;
	flex-wrap: wrap;
	justify-content: center;
}

.imgContainer {
	padding: 8px;
	border-radius: 6px;
}

.img {
	display: block;
	height: 64px;
	width: 64px;
	object-fit: contain;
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

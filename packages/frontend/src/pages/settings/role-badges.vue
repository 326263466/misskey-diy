<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<SearchMarker path="/settings/role-badges" :label="i18n.ts._role._publicPage.wearBadge" :keywords="['role', 'badge']" icon="ti ti-award">
	<div class="_gaps_m" data-role-badge-settings>
		<MkLoading v-if="loading"/>
		<MkError v-else-if="loadError" @retry="load"/>
		<template v-else>
			<p :class="$style.hint">{{ i18n.ts._role._publicPage.singleBadgeHint }}</p>
			<p v-if="account.staffRole" :class="$style.hint">{{ i18n.ts._userIdentity.staffBadgeDescription }}</p>
			<p v-if="candidates.length === 0" :class="$style.hint">{{ i18n.ts._role._publicPage.noBadges }}</p>
			<div :class="$style.previewSection">
				<div :class="$style.previewLabel">{{ i18n.ts.preview }}</div>
				<div :class="$style.preview" data-role-badge-preview>
					<MkUserNameGroup :user="account"><Mfm :text="account.name ?? account.username" :plain="true" :nowrap="true" :class="$style.previewName"/></MkUserNameGroup>
					<MkUserRoles :user="previewUser"/>
				</div>
			</div>
			<p v-if="saveError" :class="$style.error" role="alert">{{ saveError }}</p>
			<ul v-if="candidates.length" :class="$style.cards">
				<li v-for="role in candidates" :key="role.id" :class="[$style.card, { [$style.worn]: currentBadgeRoleId === role.id }]" :aria-busy="saving && operationRoleId === role.id" :data-role-badge-id="role.id">
					<MkUserRoles :user="{ badgeRoles: [role] }" large/>
					<p v-if="role.description" :class="$style.description"><Mfm :text="role.description" :plain="true"/></p>
					<div :class="$style.actions">
						<span v-if="currentBadgeRoleId === role.id" :class="$style.wornLabel"><i class="ti ti-circle-check" aria-hidden="true"></i> {{ i18n.ts._role._publicPage.worn }}</span>
						<MkButton :primary="currentBadgeRoleId !== role.id" :disabled="saving" :wait="saving && operationRoleId === role.id" :aria-label="`${currentBadgeRoleId === role.id ? i18n.ts._role._publicPage.takeOffBadge : i18n.ts.attach} ${role.name}`" @click="save(currentBadgeRoleId === role.id ? null : role.id)">{{ currentBadgeRoleId === role.id ? i18n.ts._role._publicPage.takeOffBadge : i18n.ts.attach }}</MkButton>
					</div>
				</li>
			</ul>
		</template>
	</div>
</SearchMarker>
</template>

<script lang="ts" setup>
import { computed, onBeforeUnmount, ref } from 'vue';
import type * as Misskey from 'misskey-js';
import MkButton from '@/components/MkButton.vue';
import MkUserRoles from '@/components/MkUserRoles.vue';
import MkUserNameGroup from '@/components/MkUserNameGroup.vue';
import { refreshCurrentAccount, updateCurrentAccount } from '@/accounts.js';
import { $i, ensureSignin } from '@/i.js';
import { i18n } from '@/i18n.js';
import * as os from '@/os.js';
import { definePage } from '@/page.js';
import { isAccountSessionErrorHandled } from '@/utility/account-session-error.js';
import { misskeyApi } from '@/utility/misskey-api.js';
import { enqueueProfileSave } from '@/utility/profile-save.js';

const account = ensureSignin();
const roles = ref<Misskey.entities.Role[]>([]);
const loading = ref(true);
const loadError = ref(false);
const saving = ref(false);
const saveError = ref<string | null>(null);
const operationRoleId = ref<string | null>(null);
const currentBadgeRoleId = computed(() => account.selectedBadgeRoleId !== undefined ? account.selectedBadgeRoleId : account.badgeRoles?.[0]?.id ?? null);
const candidates = computed(() => {
	const ownedIds = new Set(account.roles?.map(item => item.id));
	return roles.value.filter(item => item.isPublic && item.asBadge && ownedIds.has(item.id)).sort((a, b) => b.displayOrder - a.displayOrder);
});
const previewUser = computed(() => ({ host: null, staffRole: account.staffRole, badgeRoles: candidates.value.filter(role => role.id === currentBadgeRoleId.value) }));
let disposed = false;
onBeforeUnmount(() => { disposed = true; });

async function load(): Promise<void> {
	const { id: accountId, token } = account;
	loading.value = true;
	loadError.value = false;
	try {
		const [result] = await Promise.all([
			misskeyApi('roles/list'),
			refreshCurrentAccount({ throwOnError: true }),
		]);
		if (disposed || $i?.id !== accountId || $i.token !== token) return;
		roles.value = result;
	} catch {
		if (!disposed) loadError.value = true;
	} finally {
		if (!disposed) loading.value = false;
	}
}

async function save(roleId: string | null): Promise<void> {
	if (disposed || loading.value || loadError.value || saving.value || roleId === currentBadgeRoleId.value) return;
	if (roleId != null && !candidates.value.some(item => item.id === roleId)) return;
	const { id: accountId, token } = account;
	operationRoleId.value = roleId ?? currentBadgeRoleId.value;
	saving.value = true;
	saveError.value = null;
	try {
		await enqueueProfileSave(async () => {
			if ($i?.id !== accountId || $i.token !== token) return;
			if (roleId != null && !candidates.value.some(item => item.id === roleId)) return;
			const user = await misskeyApi('i/update', { selectedBadgeRoleId: roleId }, token);
			if ($i?.id !== accountId || $i.token !== token || user.id !== accountId) return;
			// 只同步已确认的佩戴字段，不覆盖其他设置页刚保存的资料。
			updateCurrentAccount({ id: user.id, selectedBadgeRoleId: user.selectedBadgeRoleId, badgeRoles: user.badgeRoles, ...(user.staffRole !== undefined ? { staffRole: user.staffRole } : {}) });
			if (!disposed) os.toast(i18n.ts.saved, 'success');
		});
	} catch (error) {
		if (!disposed && $i?.id === accountId && $i.token === token && !isAccountSessionErrorHandled(error)) saveError.value = i18n.ts.somethingHappened;
	} finally {
		saving.value = false;
		operationRoleId.value = null;
	}
}

void load();

definePage(() => ({
	title: i18n.ts._role._publicPage.wearBadge,
	icon: 'ti ti-award',
}));
</script>

<style lang="scss" module>
.hint {
	margin: 0;
	color: var(--MI_THEME-fgTransparentWeak);
	font-size: 13px;
	line-height: 1.7;
}

.previewSection {
	display: flex;
	flex-direction: column;
	gap: 8px;
}

.previewLabel {
	font-size: 13px;
}

.preview {
	display: flex;
	flex-wrap: wrap;
	align-items: center;
	gap: var(--MI-userIdentityGap);
	min-height: 36px;
	min-width: 0;
	padding: 12px 14px;
	border-radius: var(--MI-radius);
	background: var(--MI_THEME-panelHighlight);
	color: var(--MI_THEME-fg);
}

.previewName {
	flex: 0 1 auto;
	min-width: 0;
	overflow: hidden;
	text-overflow: ellipsis;
	font-weight: 600;
}

.error {
	margin: 0;
	color: var(--MI_THEME-error);
	font-size: 13px;
	line-height: 1.7;
}

.cards {
	display: grid;
	grid-template-columns: repeat(auto-fill, minmax(min(210px, 100%), 1fr));
	gap: var(--MI-cardGap);
	margin: 0;
	padding: 0;
	list-style: none;
}

.card {
	display: flex;
	flex-direction: column;
	align-items: center;
	gap: 12px;
	min-width: 0;
	padding: var(--MI-cardPadding);
	border: var(--MI-divider);
	border-radius: var(--MI-cardRadius);
	background: var(--MI_THEME-panel);
	text-align: center;
}

.worn {
	border-color: var(--MI_THEME-accent);
	background: color-mix(in srgb, var(--MI_THEME-accent) 5%, var(--MI_THEME-panel));
}

.description {
	margin: 0;
	color: var(--MI_THEME-fgTransparentWeak);
	font-size: 13px;
	line-height: 1.7;
	overflow-wrap: anywhere;
}

.actions {
	display: flex;
	align-items: center;
	justify-content: center;
	gap: 12px;
	align-self: stretch;
	margin-top: auto;
	padding-top: 12px;
}

.wornLabel {
	color: var(--MI_THEME-accent);
	font-size: 13px;
}
</style>

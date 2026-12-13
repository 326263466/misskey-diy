<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<SearchMarker path="/settings/role-badges" :label="i18n.ts._role._publicPage.wearBadge" :keywords="['role', 'badge']" icon="ti ti-award">
	<div class="_gaps_m" :class="$style.root" data-role-badge-settings :aria-busy="loading">
		<MkError v-if="loadError" @retry="load"/>
		<template v-else>
			<section :class="$style.preview" data-role-badge-preview :aria-label="i18n.ts.preview">
				<div :class="$style.previewLabel"><i class="ti ti-eye" aria-hidden="true"></i>{{ i18n.ts.preview }}</div>
				<div :class="$style.identity">
					<MkAvatar :user="account" imageOnly :class="$style.avatar"/>
					<div :class="$style.profile">
						<div :class="$style.nameRow">
							<MkUserNameGroup :user="account"><MkUserName :user="account" :class="$style.name"/></MkUserNameGroup>
							<MkUserRoles :user="loading ? account : previewUser"/>
						</div>
						<MkAcct :user="account" :class="$style.acct"/>
					</div>
				</div>
				<i class="ti ti-award" :class="$style.watermark" aria-hidden="true"></i>
			</section>
			<div v-if="candidates.length || account.staffRole" :class="$style.hint">
				<p v-if="candidates.length">{{ i18n.ts._role._publicPage.singleBadgeHint }}</p>
				<p v-if="account.staffRole">{{ i18n.ts._userIdentity.staffBadgeDescription }}</p>
			</div>
			<p v-if="saveError" :class="$style.error" role="alert">{{ saveError }}</p>
			<p v-if="!loading && candidates.length === 0" :class="$style.empty">{{ i18n.ts._role._publicPage.noBadges }}</p>
			<ul v-else-if="candidates.length" :class="$style.list" :aria-label="i18n.ts._role._publicPage.wearBadge">
				<li
					v-for="role in candidates"
					:key="role.id"
					:class="$style.row"
					:aria-busy="saving && operationRoleId === role.id"
					:data-role-badge-id="role.id"
				>
					<div :class="$style.roleMark" :style="{ '--role-color': role.color ?? 'var(--MI_THEME-accent)' }">
						<img v-if="role.iconUrl" :src="role.iconUrl" alt="" loading="lazy" decoding="async"/>
						<i v-else class="ti ti-award" aria-hidden="true"></i>
					</div>
					<div :class="$style.roleInfo">
						<div :class="$style.roleName">{{ role.name }}</div>
						<p v-if="role.description" :class="$style.description"><Mfm :text="role.description" :plain="true"/></p>
					</div>
					<MkButton
						rounded
						:class="$style.action"
						:primary="currentBadgeRoleId !== role.id"
						:disabled="saving"
						:wait="saving && operationRoleId === role.id"
						:aria-label="`${currentBadgeRoleId === role.id ? i18n.ts.detach : i18n.ts.attach} ${role.name}`"
						@click="save(currentBadgeRoleId === role.id ? null : role.id)"
					>
						{{ currentBadgeRoleId === role.id ? i18n.ts.detach : i18n.ts.attach }}
					</MkButton>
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
.root {
	container-type: inline-size;
}

.preview {
	position: relative;
	isolation: isolate;
	overflow: clip;
	padding: clamp(16px, 4cqi, 26px);
	border-radius: calc(2 * var(--MI-cardRadius));
	background: linear-gradient(115deg, var(--MI_THEME-panelHighlight), color-mix(in srgb, var(--MI_THEME-accent) 10%, var(--MI_THEME-panel)));
}

.previewLabel {
	display: flex;
	align-items: center;
	gap: var(--MI-userIdentityGap);
	margin-bottom: var(--MI-cardGap);
	color: var(--MI_THEME-fgTransparent);
	font-size: .875em;
}

.watermark {
	position: absolute;
	z-index: -1;
	inset-inline-end: 3%;
	bottom: -.2em;
	font-size: clamp(88px, 21cqi, 136px);
	color: var(--MI_THEME-accent);
	opacity: .1;
	rotate: 14deg;
	pointer-events: none;
}

.identity {
	display: flex;
	align-items: center;
	gap: var(--MI-cardGap);
}

.avatar {
	width: clamp(44px, 10cqi, 56px);
	aspect-ratio: 1;
	box-shadow: 0 0 0 3px var(--MI_THEME-panel);
}

.profile {
	min-width: 0;
}

.nameRow {
	display: flex;
	flex-wrap: wrap;
	align-items: center;
	gap: var(--MI-userIdentityGap);
}

.name {
	font-size: 1.1em;
	font-weight: 700;
}

.acct {
	display: block;
	margin-top: 4px;
	overflow: hidden;
	color: var(--MI_THEME-fgTransparent);
	font-size: .875em;
	text-overflow: ellipsis;
	white-space: nowrap;
}

.hint,
.empty,
.error,
.description {
	margin: 0;
	color: var(--MI_THEME-fgTransparent);
	font-size: .875em;
	line-height: 1.6;
	overflow-wrap: anywhere;
}

.hint p {
	margin: 0;
}

.error {
	color: var(--MI_THEME-error);
}

.empty {
	padding-block: var(--MI-cardPadding);
	text-align: center;
}

.list {
	margin: 0;
	padding: 0;
	list-style: none;
}

.row {
	display: flex;
	align-items: center;
	gap: clamp(10px, 3cqi, 16px);
	padding-block: var(--MI-cardPadding);
	border-top: var(--MI-divider);

	&:last-child {
		padding-bottom: 0;
	}
}

.roleMark {
	display: grid;
	flex: none;
	width: clamp(36px, 10cqi, 46px);
	aspect-ratio: 1;
	place-items: center;
	border-radius: 30%;
	background: color-mix(in srgb, var(--role-color) 11%, var(--MI_THEME-panel));
	color: color-mix(in srgb, var(--role-color) 80%, var(--MI_THEME-fg));
	font-size: 1.4em;

	img {
		width: 65%;
		aspect-ratio: 1;
		object-fit: contain;
	}
}

.roleInfo {
	flex: 1 1 auto;
	min-width: 0;
}

.roleName {
	font-weight: 600;
	overflow-wrap: anywhere;
}

.description {
	margin-top: 4px;
}

.action {
	flex: none;
	max-width: 40%;
	overflow-wrap: anywhere;
}

@container (max-width: 360px) {
	.row .action {
		padding-inline: 1em;
	}
}
</style>

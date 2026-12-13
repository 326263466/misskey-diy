<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<PageWithHeader contentCard paginationFooter>
	<div class="_pageBody">
		<div class="_adminToolbar _adminListFilters" role="group" :aria-label="i18n.ts._adminMenu.instances">
			<MkInput v-model="host" type="search" class="_adminToolbarField" @compositionstart="searchComposing = true" @compositionend="searchComposing = false">
				<template #prefix><i class="ti ti-search"></i></template>
				<template #label>{{ i18n.ts.host }}</template>
			</MkInput>
			<MkSelect v-model="state" :items="stateDef" class="_adminToolbarField">
				<template #label>{{ i18n.ts.state }}</template>
			</MkSelect>
			<MkSelect v-model="sort" :items="sortDef" class="_adminToolbarField" style="--admin-fieldWidth: 200px;">
				<template #label>{{ i18n.ts.sort }}</template>
			</MkSelect>
		</div>
		<div class="_gaps">
			<div class="_adminPanel">
				<MkPagination v-slot="{items}" :paginator="paginator" pageEmpty inPageFooter>
					<MkAdminTable :columns="tableColumns">
						<tr v-for="instance in items" :key="instance.id">
							<td class="_adminTableMain">
								<MkA class="_adminTableIdentity" :to="`/instance-info/${instance.host}`" behavior="window" :title="instance.name ?? instance.host">
									<img class="_adminTableAvatar" :src="getProxiedImageUrlNullable(instance.iconUrl ?? instance.faviconUrl, 'preview') ?? '/client-assets/dummy.png'" alt="" loading="lazy" decoding="async"/>
									<span class="_adminTableText">{{ instance.host }}</span>
								</MkA>
							</td>
							<td><span class="_adminTableStatus" :style="{ '--admin-statusColor': instance.isBlocked ? 'var(--MI_THEME-error)' : instance.isSuspended || instance.isNotResponding ? 'var(--MI_THEME-warn)' : instance.isSilenced ? 'var(--MI_THEME-fgTransparentWeak)' : 'var(--MI_THEME-success)' }">{{ getStatus(instance) }}</span></td>
							<td><span class="_adminTableText">{{ instance.softwareName || '-' }}</span></td>
							<td><span class="_adminTableText _monospace">{{ instance.softwareVersion || '-' }}</span></td>
							<td class="_adminTableNumber">{{ number(instance.usersCount) }}</td>
							<td class="_adminTableNumber">{{ number(instance.notesCount) }}</td>
							<td class="_adminTableNumber">{{ number(instance.followingCount) }}</td>
							<td class="_adminTableNumber">{{ number(instance.followersCount) }}</td>
							<td class="_adminTableActions">
								<div class="_adminTableTools">
									<button v-if="!instance.isBlocked && instance.suspensionState !== 'softwareSuspended'" type="button" class="_button _textButton" :disabled="busyHosts.has(instance.host)" @click="manageInstance(instance, 'delivery')">{{ instance.isSuspended ? i18n.ts._delivery.resume : i18n.ts._delivery.stop }}</button>
									<button type="button" class="_button _textButton" :disabled="busyHosts.has(instance.host)" @click="manageInstance(instance, 'refresh')">{{ i18n.ts._instanceInfo.refreshMetadata }}</button>
								</div>
							</td>
						</tr>
					</MkAdminTable>
				</MkPagination>
			</div>
		</div>
	</div>
</PageWithHeader>
</template>

<script lang="ts" setup>
import MkAdminTable from '@/components/MkAdminTable.vue';
import * as Misskey from 'misskey-js';
import { computed, inject, markRaw, onDeactivated, onScopeDispose, ref, watch } from 'vue';
import MkInput from '@/components/MkInput.vue';
import MkSelect from '@/components/MkSelect.vue';
import MkPagination from '@/components/MkPagination.vue';
import { getProxiedImageUrlNullable } from '@/utility/media-proxy.js';
import { i18n } from '@/i18n.js';
import { definePage } from '@/page.js';
import { useMkSelect } from '@/composables/use-mkselect.js';
import { PagedPaginator } from '@/utility/paged-paginator.js';
import { useSearchQuery } from '@/composables/use-search-query.js';
import number from '@/filters/number.js';
import * as os from '@/os.js';
import { DI } from '@/di.js';

const tableColumns = [
	{ label: i18n.ts.instance },
	{ label: i18n.ts.state },
	{ label: i18n.ts.software },
	{ label: i18n.ts.version },
	{ label: i18n.ts.users, labelClassName: '_adminTableNumber' },
	{ label: i18n.ts.notes, labelClassName: '_adminTableNumber' },
	{ label: i18n.ts.instanceFollowing, labelClassName: '_adminTableNumber' },
	{ label: i18n.ts.instanceFollowers, labelClassName: '_adminTableNumber' },
	{ label: i18n.ts.operations, labelClassName: '_adminTableActions' },
];

const host = ref('');
const searchComposing = ref(false);
const searchHost = useSearchQuery(host, undefined, searchComposing);
const {
	model: state,
	def: stateDef,
} = useMkSelect({
	items: [
		{ label: i18n.ts.all, value: 'all' },
		{ label: i18n.ts.federating, value: 'federating' },
		{ label: i18n.ts._chartSeries.federationSub, value: 'subscribing' },
		{ label: i18n.ts._chartSeries.federationPub, value: 'publishing' },
		{ label: i18n.ts.suspended, value: 'suspended' },
		{ label: i18n.ts.blocked, value: 'blocked' },
		{ label: i18n.ts.silence, value: 'silenced' },
		{ label: i18n.ts.notResponding, value: 'notResponding' },
	],
	initialValue: 'federating',
});
const {
	model: sort,
	def: sortDef,
} = useMkSelect({
	items: [
		{ label: `${i18n.ts.pubSub} (${i18n.ts.descendingOrder})`, value: '+pubSub' },
		{ label: `${i18n.ts.pubSub} (${i18n.ts.ascendingOrder})`, value: '-pubSub' },
		{ label: `${i18n.ts.notes} (${i18n.ts.descendingOrder})`, value: '+notes' },
		{ label: `${i18n.ts.notes} (${i18n.ts.ascendingOrder})`, value: '-notes' },
		{ label: `${i18n.ts.users} (${i18n.ts.descendingOrder})`, value: '+users' },
		{ label: `${i18n.ts.users} (${i18n.ts.ascendingOrder})`, value: '-users' },
		{ label: `${i18n.ts.instanceFollowing} (${i18n.ts.descendingOrder})`, value: '+following' },
		{ label: `${i18n.ts.instanceFollowing} (${i18n.ts.ascendingOrder})`, value: '-following' },
		{ label: `${i18n.ts.instanceFollowers} (${i18n.ts.descendingOrder})`, value: '+followers' },
		{ label: `${i18n.ts.instanceFollowers} (${i18n.ts.ascendingOrder})`, value: '-followers' },
		{ label: `${i18n.ts.registeredAt} (${i18n.ts.descendingOrder})`, value: '+firstRetrievedAt' },
		{ label: `${i18n.ts.registeredAt} (${i18n.ts.ascendingOrder})`, value: '-firstRetrievedAt' },
	],
	initialValue: '+pubSub',
});
const paginator = markRaw(new PagedPaginator('federation/instances', {
	pageSize: 20,
	computedParams: computed(() => ({
		sort: sort.value,
		host: searchHost.value !== '' ? searchHost.value : null,
		...(
			state.value === 'federating' ? { federating: true, suspended: false, blocked: false } :
			state.value === 'subscribing' ? { subscribing: true, suspended: false, blocked: false } :
			state.value === 'publishing' ? { publishing: true, suspended: false, blocked: false } :
			state.value === 'suspended' ? { suspended: true } :
			state.value === 'blocked' ? { blocked: true } :
			state.value === 'silenced' ? { silenced: true } :
			state.value === 'notResponding' ? { notResponding: true } :
			{}),
	})),
}));

const busyHosts = ref(new Set<string>());
const pageActive = inject(DI.pageActive, ref(true));
let viewRevision = 0;
watch(pageActive, active => { if (!active) viewRevision++; }, { flush: 'sync' });
onDeactivated(() => { viewRevision++; });
onScopeDispose(() => { viewRevision++; });

async function manageInstance(instance: Misskey.entities.FederationInstance, action: 'delivery' | 'refresh') {
	const host = instance.host;
	if (!pageActive.value || busyHosts.value.has(host)) return;
	const revision = viewRevision;
	busyHosts.value.add(host);
	try {
		const label = action === 'refresh' ? i18n.ts._instanceInfo.refreshMetadata
			: instance.isSuspended ? i18n.ts._delivery.resume : i18n.ts._delivery.stop;
		const { canceled } = await os.confirm({ admin: true, type: action === 'refresh' ? 'question' : 'warning', title: label, text: host, okText: label });
		if (canceled || revision !== viewRevision || !paginator.items.value.includes(instance)) return;
		if (action === 'refresh') {
			await os.apiWithDialog('admin/federation/refresh-remote-instance-metadata', { host });
			if (revision === viewRevision) os.toast(i18n.ts._instanceInfo.refreshRequested, 'success');
			return;
		}
		await os.apiWithDialog('admin/federation/update-instance', { host, isSuspended: !instance.isSuspended });
		await paginator.reload();
	} catch {
		// apiWithDialog reports request failures.
	} finally {
		busyHosts.value.delete(host);
	}
}

function getStatus(instance: Misskey.entities.FederationInstance) {
	switch (instance.suspensionState) {
		case 'manuallySuspended':
			return i18n.ts._instanceStatus.manuallySuspended;
		case 'goneSuspended':
			return i18n.ts._instanceStatus.autoSuspendedGone;
		case 'autoSuspendedForNotResponding':
			return i18n.ts._instanceStatus.autoSuspendedNotResponding;
		case 'softwareSuspended':
			return i18n.ts._delivery._type.softwareSuspended;
		case 'none':
			break;
	}
	if (instance.isBlocked) return i18n.ts.blocked;
	if (instance.isSilenced) return i18n.ts._instanceStatus.silenced;
	if (instance.isNotResponding) return i18n.ts.error;
	return i18n.ts._instanceStatus.alive;
}

definePage(() => ({
	title: i18n.ts._adminMenu.instances,
	icon: 'ti ti-whirl',
}));
</script>

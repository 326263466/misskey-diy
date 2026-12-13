<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<PageWithHeader v-model:tab="tab" :tabs="tabs" contentCard>
	<div class="_pageBody _gaps_m">
		<section v-if="tab === 'connection'" id="federation-connection" :class="$style.section" class="_gaps">
			<MkRadios v-model="connection.state.federation" :options="[
				{ value: 'all', label: i18n.ts.all },
				{ value: 'specified', label: i18n.ts.specifyHost },
				{ value: 'none', label: i18n.ts.none },
			]">
				<template #label>{{ i18n.ts.behavior }}</template>
			</MkRadios>
			<MkTextarea v-if="connection.state.federation === 'specified'" v-model="connection.state.federationHosts">
				<template #label>{{ i18n.ts.federationAllowedHosts }}</template>
				<template #caption>{{ i18n.ts.federationAllowedHostsDescription }}</template>
			</MkTextarea>
			<MkSwitch v-model="connection.state.signToActivityPubGet">
				<template #label>{{ i18n.ts._serverSettings.signToActivityPubGet }}</template>
				<template #caption>{{ i18n.ts._serverSettings.signToActivityPubGet_description }}</template>
			</MkSwitch>
			<MkSwitch v-model="connection.state.proxyRemoteFiles">
				<template #label>{{ i18n.ts._serverSettings.proxyRemoteFiles }}</template>
				<template #caption>{{ i18n.ts._serverSettings.proxyRemoteFiles_description }}</template>
			</MkSwitch>
			<MkSwitch v-model="connection.state.allowExternalApRedirect">
				<template #label>{{ i18n.ts._serverSettings.allowExternalApRedirect }}</template>
				<template #caption>{{ i18n.ts._serverSettings.allowExternalApRedirect_description }}<br/>{{ i18n.ts.needToRestartServerToApply }}</template>
			</MkSwitch>
			<MkSwitch v-model="connection.state.cacheRemoteFiles">
				<template #label>{{ i18n.ts.cacheRemoteFiles }}</template>
				<template #caption>{{ i18n.ts.cacheRemoteFilesDescription }}<br/>{{ i18n.ts.youCanCleanRemoteFilesCache }}</template>
			</MkSwitch>
			<MkSwitch v-if="connection.state.cacheRemoteFiles" v-model="connection.state.cacheRemoteSensitiveFiles">
				<template #label>{{ i18n.ts.cacheRemoteSensitiveFiles }}</template>
				<template #caption>{{ i18n.ts.cacheRemoteSensitiveFilesDescription }}</template>
			</MkSwitch>
			<div v-if="connection.modified.value" :class="$style.footer">
				<MkFormFooter :form="connection"/>
			</div>
		</section>

		<section v-else-if="tab === 'suspendedSoftware'" class="_gaps">
			<div class="_adminToolbar">
				<div class="_adminToolbarActions">
					<MkButton small primary :disabled="savingSoftware" @click="openAddSoftware"><i class="ti ti-plus" aria-hidden="true"></i> {{ i18n.ts.add }}</MkButton>
				</div>
			</div>
			<div class="_adminPanel">
				<MkAdminTable :columns="softwareColumns" :empty="suspendedSoftware.length === 0">
					<tr v-for="(entry, index) in suspendedSoftware" :key="`${index}-${entry.software}-${entry.versionRange}`">
						<td class="_adminTableMain"><span class="_adminTableText _monospace">{{ entry.software }}</span></td>
						<td><span class="_adminTableText _monospace">{{ entry.versionRange || '*' }}</span></td>
						<td class="_adminTableActions">
							<div class="_adminTableTools">
								<button type="button" class="_button _textButton" :disabled="savingSoftware" @click="openEditSoftware(index)">{{ i18n.ts.edit }}</button>
								<button type="button" class="_button _textButton" :class="$style.dangerAction" :disabled="savingSoftware" @click="removeSoftware(index)">{{ i18n.ts.remove }}</button>
							</div>
						</td>
					</tr>
				</MkAdminTable>
			</div>
		</section>

		<section v-else id="federation-hosts" class="_gaps_m">
			<div v-for="list in hostLists" :key="list.key" :class="$style.hostSection" class="_gaps_s">
				<MkTextarea v-model="list.form.state.hosts">
					<template #label>{{ list.label }}</template>
					<template #caption>{{ list.description }}</template>
				</MkTextarea>
				<div v-if="list.form.modified.value" :class="$style.footer">
					<MkFormFooter :form="list.form"/>
				</div>
			</div>
		</section>
	</div>
</PageWithHeader>
<Teleport to="#misskey-popups" defer>
	<MkModalWindow
		v-if="softwareDialogOpen"
		ref="softwareDialog"
		:width="520"
		:closeOnBackdrop="false"
		:withCloseButton="!savingSoftware"
		headerIcon="ti ti-ban"
		role="dialog"
		tabindex="-1"
		aria-modal="true"
		:aria-label="(editingSoftwareIndex === null ? i18n.ts.add : i18n.ts.edit) + ' · ' + i18n.ts._serverSettings.deliverSuspendedSoftware"
		@close="closeSoftwareDialog"
		@esc="closeSoftwareDialog"
		@closed="onSoftwareDialogClosed"
	>
		<template #header>{{ (editingSoftwareIndex === null ? i18n.ts.add : i18n.ts.edit) + ' · ' + i18n.ts._serverSettings.deliverSuspendedSoftware }}</template>
		<div class="_gaps">
			<MkInput v-model="draftSoftware.software" :disabled="savingSoftware" autofocus>
				<template #label>{{ i18n.ts.softwareName }}</template>
			</MkInput>
			<MkInput v-model="draftSoftware.versionRange" :disabled="savingSoftware">
				<template #label>{{ i18n.ts.version }}</template>
			</MkInput>
		</div>
		<template #footer>
			<MkAdminDialogFooter :busy="savingSoftware" :disabled="draftSoftware.software.trim() === ''" :submitLabel="editingSoftwareIndex === null ? i18n.ts.add : i18n.ts.save" @cancel="closeSoftwareDialog" @save="submitSoftware"/>
		</template>
	</MkModalWindow>
</Teleport>
</template>

<script lang="ts" setup>
import { ref, useTemplateRef, watch } from 'vue';
import MkAdminTable from '@/components/MkAdminTable.vue';
import MkAdminDialogFooter from '@/components/MkAdminDialogFooter.vue';
import MkButton from '@/components/MkButton.vue';
import MkFormFooter from '@/components/MkFormFooter.vue';
import MkInput from '@/components/MkInput.vue';
import MkModalWindow from '@/components/MkModalWindow.vue';
import MkRadios from '@/components/MkRadios.vue';
import MkSwitch from '@/components/MkSwitch.vue';
import MkTextarea from '@/components/MkTextarea.vue';
import { useForm } from '@/composables/use-form.js';
import { i18n } from '@/i18n.js';
import { fetchInstance } from '@/instance.js';
import * as os from '@/os.js';
import { definePage } from '@/page.js';
import { useRouter } from '@/router.js';
import { misskeyApi } from '@/utility/misskey-api.js';

type SuspendedSoftwareEntry = { software: string; versionRange: string };

const router = useRouter();
const tab = ref<'connection' | 'suspendedSoftware' | 'hosts'>(
	router.currentRef.value._parsedRoute.hash === 'federation-hosts' ? 'hosts' : 'connection',
);
const tabs = [
	{ key: 'connection', title: i18n.ts._adminMenu.federationConnection },
	{ key: 'suspendedSoftware', title: i18n.ts._serverSettings.deliverSuspendedSoftware },
	{ key: 'hosts', title: i18n.ts._adminMenu.federationHosts },
];

watch(() => router.currentRef.value._parsedRoute.hash, (hash) => {
	if (hash === 'federation-hosts') tab.value = 'hosts';
});

const softwareColumns = [
	{ label: i18n.ts.softwareName },
	{ label: i18n.ts.version },
	{ label: i18n.ts.operations, labelClassName: '_adminTableActions' },
];

const meta = await misskeyApi('admin/meta');
const connection = useForm({
	federation: meta.federation,
	federationHosts: meta.federationHosts.join('\n'),
	signToActivityPubGet: meta.signToActivityPubGet,
	proxyRemoteFiles: meta.proxyRemoteFiles,
	allowExternalApRedirect: meta.allowExternalApRedirect,
	cacheRemoteFiles: meta.cacheRemoteFiles,
	cacheRemoteSensitiveFiles: meta.cacheRemoteSensitiveFiles,
}, async state => {
	await os.apiWithDialog('admin/update-meta', { ...state, federationHosts: state.federationHosts.split('\n') });
	void fetchInstance(true).catch(() => {});
});

const suspendedSoftware = ref<SuspendedSoftwareEntry[]>(
	(meta.deliverSuspendedSoftware ?? []).map(item => ({ software: item.software, versionRange: item.versionRange })),
);
const savingSoftware = ref(false);
const softwareDialogOpen = ref(false);
const editingSoftwareIndex = ref<number | null>(null);
const draftSoftware = ref<SuspendedSoftwareEntry>({ software: '', versionRange: '' });
const softwareDialog = useTemplateRef('softwareDialog');

async function persistSoftware(nextList: SuspendedSoftwareEntry[]): Promise<boolean> {
	if (savingSoftware.value) return false;
	savingSoftware.value = true;
	try {
		await os.apiWithDialog('admin/update-meta', { deliverSuspendedSoftware: nextList });
		suspendedSoftware.value = nextList;
		os.toast(i18n.ts.saved, 'success');
		void fetchInstance(true).catch(() => {});
		return true;
	} catch {
		return false;
	} finally {
		savingSoftware.value = false;
	}
}

function openAddSoftware() {
	if (savingSoftware.value) return;
	editingSoftwareIndex.value = null;
	draftSoftware.value = { software: '', versionRange: '' };
	softwareDialogOpen.value = true;
}

function openEditSoftware(index: number) {
	if (savingSoftware.value) return;
	const target = suspendedSoftware.value[index];
	if (!target) return;
	editingSoftwareIndex.value = index;
	draftSoftware.value = { software: target.software, versionRange: target.versionRange };
	softwareDialogOpen.value = true;
}

function closeSoftwareDialog() {
	if (!savingSoftware.value) softwareDialog.value?.close();
}

function onSoftwareDialogClosed() {
	softwareDialogOpen.value = false;
	editingSoftwareIndex.value = null;
	draftSoftware.value = { software: '', versionRange: '' };
}

async function submitSoftware() {
	const software = draftSoftware.value.software.trim();
	const versionRange = draftSoftware.value.versionRange.trim();
	if (software === '') return;
	const nextList = [...suspendedSoftware.value];
	const entry = { software, versionRange };
	if (editingSoftwareIndex.value === null) {
		nextList.push(entry);
	} else {
		nextList[editingSoftwareIndex.value] = entry;
	}
	if (await persistSoftware(nextList)) {
		softwareDialog.value?.close();
	}
}

async function removeSoftware(index: number) {
	const target = suspendedSoftware.value[index];
	if (!target) return;
	const { canceled } = await os.confirm({
		admin: true,
		type: 'warning',
		text: i18n.tsx.deleteAreYouSure({ x: target.software }),
	});
	if (canceled) return;
	await persistSoftware(suspendedSoftware.value.filter((_, idx) => idx !== index));
}

function hostList(key: 'blockedHosts' | 'silencedHosts' | 'mediaSilencedHosts', label: string, description: string) {
	const form = useForm({ hosts: (meta[key] ?? []).join('\n') }, async state => {
		await os.apiWithDialog('admin/update-meta', { [key]: state.hosts.split('\n') });
		void fetchInstance(true).catch(() => {});
	});
	return { key, label, description, form };
}

const hostLists = [
	hostList('blockedHosts', i18n.ts.blockedInstances, i18n.ts.blockedInstancesDescription),
	hostList('silencedHosts', i18n.ts.silencedInstances, i18n.ts.silencedInstancesDescription),
	hostList('mediaSilencedHosts', i18n.ts.mediaSilencedInstances, i18n.ts.mediaSilencedInstancesDescription),
];

definePage(() => ({ title: i18n.ts._adminMenu.federationSettings, icon: 'ti ti-whirl' }));
</script>

<style lang="scss" module>
.section,
.hostSection {
	max-width: 760px;
}

.hostSection + .hostSection {
	padding-top: var(--MI-margin);
	border-top: var(--MI-divider);
}

.footer {
	margin-top: 16px;
	padding-top: 12px;
	border-top: var(--MI-divider);
}

.dangerAction {
	color: var(--MI_THEME-error);
}
</style>

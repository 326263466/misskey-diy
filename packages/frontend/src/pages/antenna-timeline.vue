<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<PageWithHeader :embedded="mobileLayout" :actions="headerActions">
	<div class="_pageBody">
		<MkError v-if="error" page @retry="fetchAntenna"/>
		<MkStreamingNotesTimeline v-else
			ref="tlEl" :key="antennaId"
			pageEmpty
			src="antenna"
			:antenna="antennaId"
			:sound="true"
		/>
	</div>
</PageWithHeader>
</template>

<script lang="ts" setup>
import { computed, watch, ref, useTemplateRef, provide, inject, onActivated, onDeactivated, onBeforeUnmount } from 'vue';
import type { Ref } from 'vue';
import * as Misskey from 'misskey-js';
import type { MenuItem } from '@/types/menu.js';
import MkStreamingNotesTimeline from '@/components/MkStreamingNotesTimeline.vue';
import * as os from '@/os.js';
import { misskeyApi } from '@/utility/misskey-api.js';
import { definePage, usePageResourceError } from '@/page.js';
import { i18n } from '@/i18n.js';
import { useRouter } from '@/router.js';
import { antennasCache } from '@/cache.js';
import { DI } from '@/di.js';
import { isAccountSessionErrorHandled } from '@/utility/account-session-error.js';
import { deviceKind } from '@/utility/device-kind.js';

const router = useRouter();
const mobileLayout = inject<Readonly<Ref<boolean>>>('mobileLayout', computed(() => deviceKind === 'smartphone' || window.innerWidth <= 500));

const props = defineProps<{
	antennaId: string;
}>();

const antenna = ref<Misskey.entities.Antenna | null>(null);
const error = ref<unknown>(null);
usePageResourceError(error, 'NO_SUCH_ANTENNA');
const tlEl = useTemplateRef('tlEl');
const pageActive = inject(DI.pageActive, ref(true));
const activated = ref(true);
const menuPending = ref(false);
let menuGeneration = 0;
const menuCloseRequested = computed(() => !pageActive.value || !activated.value);

function invalidateAntennaMenu() {
	menuGeneration++;
	menuPending.value = false;
}

watch([pageActive, () => props.antennaId], invalidateAntennaMenu, { flush: 'sync' });
onActivated(() => { activated.value = true; });
onDeactivated(() => { activated.value = false; invalidateAntennaMenu(); });
onBeforeUnmount(() => { activated.value = false; invalidateAntennaMenu(); });

provide('currentAntenna', antenna);

function settings() {
	router.push('/my/antennas/:antennaId', {
		params: {
			antennaId: props.antennaId,
		},
	});
}

async function chooseAntenna(ev: PointerEvent): Promise<void> {
	if (menuPending.value || menuCloseRequested.value) return;
	const anchor = ev.currentTarget ?? ev.target;
	const generation = ++menuGeneration;
	const isCurrent = () => generation === menuGeneration && !menuCloseRequested.value;
	menuPending.value = true;
	try {
		const antennas = await antennasCache.fetch();
		if (!isCurrent() || anchor instanceof HTMLElement && !anchor.isConnected) return;
		const items: (MenuItem | undefined)[] = [
			...antennas.map(antenna => ({
				text: antenna.name,
				indicate: antenna.hasUnreadNote,
				action: () => {
					if (!isCurrent()) return;
					router.push('/timeline/antenna/:antennaId', {
						params: { antennaId: antenna.id },
					});
				},
			})),
			antennas.length === 0 ? undefined : { type: 'divider' },
			{
				icon: 'ti ti-plus',
				text: i18n.ts.createNew,
				action: () => { if (isCurrent()) router.push('/my/antennas'); },
			},
		];
		await os.popupMenu(items.filter(item => item != null), anchor, { closeRequested: menuCloseRequested });
	} catch (error) {
		if (isCurrent() && !isAccountSessionErrorHandled(error)) os.toast(i18n.ts.somethingHappened, 'error');
	} finally {
		if (generation === menuGeneration) menuPending.value = false;
	}
}

async function fetchAntenna() {
	const antennaId = props.antennaId;
	error.value = null;
	try {
		const result = await misskeyApi('antennas/show', { antennaId });
		if (props.antennaId === antennaId) antenna.value = result;
	} catch (err) {
		if (props.antennaId === antennaId) error.value = err;
	}
}

watch(() => props.antennaId, fetchAntenna, { immediate: true });

const headerActions = computed(() => antenna.value ? [{
	icon: 'ti ti-switch-horizontal',
	text: i18n.ts.selectAntenna,
	handler: chooseAntenna,
}, {
	icon: 'ti ti-settings',
	text: i18n.ts.settings,
	handler: settings,
}] : []);

definePage(() => ({
	title: antenna.value ? antenna.value.name : i18n.ts.antennas,
	documentTitle: antenna.value?.name ?? null,
	icon: 'ti ti-rss',
}));
</script>

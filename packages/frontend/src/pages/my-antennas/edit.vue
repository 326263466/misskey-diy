<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<PageWithHeader contentCard :actions="headerActions">
	<MkAntennaEditor v-if="antenna" :antenna="antenna" @updated="onAntennaUpdated"/>
	<MkError v-else-if="error" page @retry="fetchAntenna"/>
</PageWithHeader>
</template>

<script lang="ts" setup>
import { ref, computed } from 'vue';
import * as Misskey from 'misskey-js';
import MkAntennaEditor from '@/components/MkAntennaEditor.vue';
import { misskeyApi } from '@/utility/misskey-api.js';
import { i18n } from '@/i18n.js';
import { definePage, usePageResourceError } from '@/page.js';
import { antennasCache } from '@/cache.js';
import { useRouter } from '@/router.js';

const router = useRouter();

const antenna = ref<Misskey.entities.Antenna | null>(null);
const error = ref<unknown>(null);
usePageResourceError(error, 'NO_SUCH_ANTENNA');

const props = defineProps<{
	antennaId: string
}>();

function onAntennaUpdated() {
	antennasCache.delete();
	router.push('/my/antennas');
}

async function fetchAntenna() {
	error.value = null;
	try {
		antenna.value = await misskeyApi('antennas/show', { antennaId: props.antennaId });
	} catch (err) { error.value = err; }
}

void fetchAntenna();

const headerActions = computed(() => antenna.value ? [{
	icon: 'ti ti-timeline',
	text: i18n.ts.timeline,
	handler: () => {
		router.push('/timeline/antenna/:antennaId', {
			params: {
				antennaId: antenna.value!.id,
			},
		});
	},
}] : []);
definePage(() => ({
	title: i18n.ts.editAntenna,
	icon: 'ti ti-rss',
}));
</script>

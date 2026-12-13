<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<PageWithHeader contentCard :actions="headerActions">
	<div class="_pageBody _gaps">
		<MkTip k="antennas">{{ i18n.ts._antennas.tip }}</MkTip>
		<MkButton type="routerLink" to="/my/antennas/create" primary :class="$style.add"><i class="ti ti-plus"></i> {{ i18n.ts.add }}</MkButton>
		<div v-if="fetching && antennas.length === 0" data-content-loading aria-busy="true"></div>
		<MkResult v-else-if="!error && antennas.length === 0" type="empty"/>
		<MkError v-else-if="error && antennas.length === 0" @retry="_fetch_"/>
		<div v-else class="_gaps">
			<MkError v-if="error" @retry="_fetch_"/>

			<div :class="$style.antennas">
				<MkA v-for="antenna in antennas" :key="antenna.id" :class="$style.antenna" :to="`/timeline/antenna/${antenna.id}`">
					<div class="name"><Mfm :text="antenna.name" :plain="true" :nowrap="true"/></div>
				</MkA>
			</div>
		</div>
	</div>
</PageWithHeader>
</template>

<script lang="ts" setup>
import { onActivated, computed, ref } from 'vue';
import MkButton from '@/components/MkButton.vue';
import { i18n } from '@/i18n.js';
import { definePage } from '@/page.js';
import { antennasCache } from '@/cache.js';
import { usePageHistoryRestore } from '@/composables/use-page-history-restore.js';

const antennas = computed(() => antennasCache.value.value ?? []);
const fetching = ref(false);
const error = ref(false);
const historyRestoring = usePageHistoryRestore();
let requestId = 0;

async function _fetch_() {
	const request = ++requestId;
	fetching.value = true;
	error.value = false;
	const pending = antennasCache.fetch();
	try {
		await pending;
	} catch {
		if (request === requestId) error.value = true;
	} finally {
		if (request === requestId) fetching.value = false;
	}
}

_fetch_();

const headerActions = computed(() => [{
	asFullButton: true,
	icon: 'ti ti-refresh',
	text: i18n.ts.reload,
	loading: fetching.value,
	handler: () => {
		antennasCache.delete();
		_fetch_();
	},
}]);

definePage(() => ({
	title: i18n.ts.manageAntennas,
	icon: 'ti ti-rss',
}));

onActivated(() => {
	if (fetching.value || (historyRestoring.value && !error.value && antennas.value.length > 0)) return;
	void _fetch_();
});
</script>

<style lang="scss" module>
.add {
	margin: 0 auto;
}

.antennas {
	min-width: 0;
}

.antenna {
	display: block;
	padding-block: var(--MI-margin);

	& + .antenna { border-top: var(--MI-divider); }
	&:first-child { padding-top: 0; }
	&:last-child { padding-bottom: 0; }

	&:hover {
		color: var(--MI_THEME-accent);
		text-decoration: none;
	}

	&:focus-visible { outline: 2px solid var(--MI_THEME-focus); outline-offset: 2px; }
}

.name {
	font-weight: bold;
}
</style>

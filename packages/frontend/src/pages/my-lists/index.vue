<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<PageWithHeader contentCard :actions="headerActions">
	<div class="_pageBody">
		<div class="_gaps">
			<MkTip k="userLists">
				{{ i18n.ts._userLists.tip }}
			</MkTip>

			<MkButton primary rounded style="margin: 0 auto;" @click="create"><i class="ti ti-plus"></i> {{ i18n.ts.createList }}</MkButton>
			<MkLoading v-if="fetching && items.length === 0" page data-content-loading/>
			<MkResult v-else-if="!error && items.length === 0" type="empty" page/>
			<MkError v-else-if="error && items.length === 0" page @retry="_fetch_"/>

			<div v-else class="_gaps">
				<MkError v-if="error" @retry="_fetch_"/>
				<div :class="$style.lists">
					<MkA v-for="list in items" :key="list.id" :class="$style.list" :to="`/timeline/list/${list.id}`">
						<div style="margin-bottom: 4px;"><Mfm :text="list.name" :plain="true" :nowrap="true"/> <span :class="$style.nUsers">({{ i18n.tsx.nUsers({ n: `${list.userIds!.length}/${$i.policies['userEachUserListsLimit']}` }) }})</span></div>
						<MkAvatars :userIds="list.userIds!" :limit="10"/>
					</MkA>
				</div>
			</div>
		</div>
	</div>
</PageWithHeader>
</template>

<script lang="ts" setup>
import { onActivated, computed, ref } from 'vue';
import { CONTENT_LIMITS } from 'misskey-js';
import MkButton from '@/components/MkButton.vue';
import MkAvatars from '@/components/MkAvatars.vue';
import * as os from '@/os.js';
import { i18n } from '@/i18n.js';
import { definePage } from '@/page.js';
import { userListsCache } from '@/cache.js';
import { ensureSignin } from '@/i.js';
import { usePageHistoryRestore } from '@/composables/use-page-history-restore.js';

const $i = ensureSignin();

const items = computed(() => userListsCache.value.value ?? []);
const fetching = ref(false);
const error = ref(false);
const historyRestoring = usePageHistoryRestore();
let requestId = 0;

async function _fetch_() {
	const request = ++requestId;
	fetching.value = true;
	error.value = false;
	const pending = userListsCache.fetch();
	try {
		await pending;
	} catch {
		if (request === requestId) error.value = true;
	} finally {
		if (request === requestId) fetching.value = false;
	}
}

_fetch_();

async function create() {
	const { canceled, result: name } = await os.inputText({
		title: i18n.ts.enterListName,
		minLength: 1,
		maxLength: CONTENT_LIMITS.collectionName,
	});
	if (canceled || name == null) return;
	await os.apiWithDialog('users/lists/create', { name: name });
	os.toast(i18n.ts.created, 'success');
	userListsCache.delete();
	_fetch_();
}

const headerActions = computed(() => [{
	asFullButton: true,
	icon: 'ti ti-refresh',
	text: i18n.ts.reload,
	loading: fetching.value,
	handler: () => {
		userListsCache.delete();
		_fetch_();
	},
}]);

definePage(() => ({
	title: i18n.ts.manageLists,
	icon: 'ti ti-users-group',
}));

onActivated(() => {
	if (fetching.value || (historyRestoring.value && !error.value && items.value.length > 0)) return;
	void _fetch_();
});
</script>

<style lang="scss" module>
.lists {
	min-width: 0;
}

.list {
	display: block;
	padding-block: var(--MI-margin);

	& + .list { border-top: var(--MI-divider); }
	&:first-child { padding-top: 0; }
	&:last-child { padding-bottom: 0; }

	&:hover {
		color: var(--MI_THEME-accent);
		text-decoration: none;
	}

	&:focus-visible { outline: 2px solid var(--MI_THEME-focus); outline-offset: 2px; }
}

.nUsers {
	font-size: .9em;
	color: var(--MI_THEME-fgTransparentWeak);
}
</style>

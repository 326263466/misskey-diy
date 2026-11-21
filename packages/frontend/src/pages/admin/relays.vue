<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<SearchMarker path="/admin/relays" :label="i18n.ts.relays" :keywords="['relays']" icon="ti ti-planet" style="height: 100%;">
	<PageWithHeader contentCard paginationFooter>
		<template #header-actions>
			<div class="_adminToolbar _adminHeaderToolbar">
				<MkButton small @click="addRelay"><i class="ti ti-plus" aria-hidden="true"></i> {{ i18n.ts.addRelay }}</MkButton>
			</div>
		</template>
		<div class="_pageBody">
			<div class="_gaps">
				<div class="_adminPanel">
					<MkPaginationBar v-slot="{ items }" :items="relays" inPageFooter>
						<div class="_adminTableContainer">
							<table class="_adminTable">
								<thead>
									<tr>
										<th scope="col">{{ i18n.ts.inboxUrl }}</th>
										<th scope="col">{{ i18n.ts.state }}</th>
										<th scope="col" class="_adminTableActions">{{ i18n.ts.operations }}</th>
									</tr>
								</thead>
								<tbody>
									<tr v-if="relays.length === 0">
										<td colspan="3" class="_adminTableEmpty"><MkResult type="empty"/></td>
									</tr>
									<tr v-for="relay in items" :key="relay.inbox">
										<td class="_adminTableMain"><span class="_adminTableText _monospace _selectable" :title="relay.inbox">{{ relay.inbox }}</span></td>
										<td>
											<span class="_adminTableStatus" :style="{ '--admin-statusColor': relay.status === 'accepted' ? 'var(--MI_THEME-success)' : relay.status === 'rejected' ? 'var(--MI_THEME-error)' : 'var(--MI_THEME-fgTransparentWeak)' }">
												<i v-if="relay.status === 'accepted'" class="ti ti-check" aria-hidden="true"></i>
												<i v-else-if="relay.status === 'rejected'" class="ti ti-ban" aria-hidden="true"></i>
												<i v-else class="ti ti-clock" aria-hidden="true"></i>
												{{ i18n.ts._relayStatus[relay.status] }}
											</span>
										</td>
										<td class="_adminTableActions">
											<button type="button" class="_button _textButton" style="color: var(--MI_THEME-error)" @click="remove(relay.inbox)"> {{ i18n.ts.remove }}</button>
										</td>
									</tr>
								</tbody>
							</table>
						</div>
					</MkPaginationBar>
				</div>
			</div>
		</div>
	</PageWithHeader>
</SearchMarker>
</template>

<script lang="ts" setup>
import { ref } from 'vue';
import * as Misskey from 'misskey-js';
import MkButton from '@/components/MkButton.vue';
import MkPaginationBar from '@/components/MkPaginationBar.vue';
import * as os from '@/os.js';
import { misskeyApi } from '@/utility/misskey-api.js';
import { i18n } from '@/i18n.js';
import { definePage } from '@/page.js';

const relays = ref<Misskey.entities.AdminRelaysListResponse>([]);

async function addRelay() {
	const { canceled, result: inbox } = await os.inputText({
		title: i18n.ts.addRelay,
		type: 'url',
		placeholder: i18n.ts.inboxUrl,
	});
	if (canceled || inbox == null) return;
	// 失败提示由 apiWithDialog 处理
	os.apiWithDialog('admin/relays/add', {
		inbox,
	}).then(() => {
		os.toast(i18n.ts.added, 'success');
		refresh();
	}, () => {});
}

function remove(inbox: string) {
	// 失败提示由 apiWithDialog 处理
	os.apiWithDialog('admin/relays/remove', {
		inbox,
	}).then(() => {
		os.toast(i18n.ts.removed, 'success');
		refresh();
	}, () => {});
}

function refresh() {
	misskeyApi('admin/relays/list').then(relayList => {
		relays.value = relayList;
	});
}

refresh();

definePage(() => ({
	title: i18n.ts.relays,
	icon: 'ti ti-planet',
}));
</script>

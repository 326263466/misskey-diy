<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<SearchMarker path="/admin/relays" :label="i18n.ts._adminMenu.relays" :keywords="['relays']" icon="ti ti-planet" style="height: 100%;">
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
						<MkAdminTable :columns="tableColumns" :empty="relays.length === 0">
							<tr v-for="relay in items" :key="relay.inbox">
								<td class="_adminTableMain"><span class="_adminTableText _monospace _selectable">{{ relay.inbox }}</span></td>
								<td>
									<MkStatusTag :type="relay.status === 'accepted' ? 'success' : relay.status === 'rejected' ? 'danger' : 'info'">
										<i v-if="relay.status === 'accepted'" class="ti ti-check" aria-hidden="true"></i>
										<i v-else-if="relay.status === 'rejected'" class="ti ti-ban" aria-hidden="true"></i>
										<i v-else class="ti ti-clock" aria-hidden="true"></i>
										{{ i18n.ts._relayStatus[relay.status] }}
									</MkStatusTag>
								</td>
								<td class="_adminTableActions">
									<button type="button" class="_button _textButton" style="color: var(--MI_THEME-error)" :disabled="removing.has(relay.inbox)" @click="remove(relay.inbox)"> {{ i18n.ts.remove }}</button>
								</td>
							</tr>
						</MkAdminTable>
					</MkPaginationBar>
				</div>
			</div>
		</div>
	</PageWithHeader>
</SearchMarker>
</template>

<script lang="ts" setup>
import MkStatusTag from '@/components/MkStatusTag.vue';
import MkAdminTable from '@/components/MkAdminTable.vue';
import { ref, onScopeDispose } from 'vue';
import * as Misskey from 'misskey-js';
import MkButton from '@/components/MkButton.vue';
import MkPaginationBar from '@/components/MkPaginationBar.vue';
import * as os from '@/os.js';
import { misskeyApi } from '@/utility/misskey-api.js';
import { i18n } from '@/i18n.js';
import { definePage } from '@/page.js';

const tableColumns = [
	{ label: i18n.ts.inboxUrl },
	{ label: i18n.ts.state },
	{ label: i18n.ts.operations, labelClassName: '_adminTableActions' },
];

const relays = ref<Misskey.entities.AdminRelaysListResponse>([]);

async function addRelay() {
	const { canceled, result: inbox } = await os.inputText({
		admin: true,
		title: i18n.ts.addRelay,
		type: 'url',
		placeholder: i18n.ts.inboxUrl,
	});
	if (canceled || inbox == null) return;
	// 失败提示由 apiWithDialog 处理
	os.apiWithDialog('admin/relays/add', {
		inbox,
	}).then(() => {
		refresh();
	}, () => {});
}

const removing = ref(new Set<string>());
let disposed = false;
onScopeDispose(() => { disposed = true; });

async function remove(inbox: string) {
	if (removing.value.has(inbox)) return;
	removing.value.add(inbox);
	try {
		const { canceled } = await os.confirm({ admin: true, type: 'warning', title: i18n.ts.remove, text: inbox, okText: i18n.ts.remove });
		if (canceled || disposed) return;
		await os.apiWithDialog('admin/relays/remove', { inbox });
		refresh();
	} catch { /* apiWithDialog 显示错误。 */ } finally {
		removing.value.delete(inbox);
	}
}

function refresh() {
	misskeyApi('admin/relays/list').then(relayList => {
		relays.value = relayList;
	});
}

refresh();

definePage(() => ({
	title: i18n.ts._adminMenu.relays,
	icon: 'ti ti-planet',
}));
</script>

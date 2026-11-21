<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<PageWithHeader contentCard :actions="headerActions" :tabs="headerTabs">
	<div class="_pageBody">
		<div v-if="list" class="_gaps">
			<MkFolder :class="$style.section" :withSpacer="false">
				<template #label>{{ i18n.ts.settings }}</template>

				<div class="_gaps">
					<MkInput v-model="name" :maxLength="Misskey.CONTENT_LIMITS.collectionName">
						<template #label>{{ i18n.ts.name }}</template>
					</MkInput>
					<MkSwitch v-model="isPublic">{{ i18n.ts.public }}</MkSwitch>
					<div class="_buttons">
						<MkButton rounded primary :disabled="settingsPending || !validName" @click="updateSettings">{{ i18n.ts.save }}</MkButton>
						<MkButton rounded danger :disabled="settingsPending || membershipUpdates.size > 0" @click="deleteList()">{{ i18n.ts.delete }}</MkButton>
					</div>
				</div>
			</MkFolder>

			<MkFolder defaultOpen :class="$style.section" :withSpacer="false">
				<template #label>{{ i18n.ts.members }}</template>
				<template #caption>{{ i18n.tsx.nUsers({ n: `${list.userIds!.length}/${$i.policies['userEachUserListsLimit']}` }) }}</template>

				<div class="_gaps">
					<MkButton rounded primary style="margin: 0 auto;" @click="addUser()"><i class="ti ti-plus"></i> {{ i18n.ts.addUser }}</MkButton>

					<MkPagination :paginator="membershipsPaginator" :showReload="false">
						<template #default="{ items }">
							<div :class="$style.members">
								<div v-for="item in items" :key="item.id">
									<div :class="$style.userItem">
										<MkA :class="$style.userItemBody" :to="`${userPage(item.user)}`">
											<MkUserCardMini :user="item.user" plain/>
										</MkA>
										<button class="_button _iconButton" :class="$style.menu" :disabled="membershipUpdates.has(`${list.id}/${item.userId}`)" @click="showMembershipMenu(item, $event)"><i class="ti ti-dots"></i></button>
										<button class="_button _iconButton" :class="$style.remove" :disabled="membershipUpdates.has(`${list.id}/${item.userId}`)" @click="removeUser(item, $event)"><i class="ti ti-x"></i></button>
									</div>
								</div>
							</div>
						</template>
					</MkPagination>
				</div>
			</MkFolder>
		</div>
	</div>
</PageWithHeader>
</template>

<script lang="ts" setup>
import { computed, inject, markRaw, onActivated, onBeforeUnmount, onDeactivated, ref, watch } from 'vue';
import * as Misskey from 'misskey-js';
import MkButton from '@/components/MkButton.vue';
import * as os from '@/os.js';
import { misskeyApi } from '@/utility/misskey-api.js';
import { isAccountSessionErrorHandled } from '@/utility/account-session-error.js';
import { definePage } from '@/page.js';
import { i18n } from '@/i18n.js';
import { userPage } from '@@/js/user.js';
import MkUserCardMini from '@/components/MkUserCardMini.vue';
import MkSwitch from '@/components/MkSwitch.vue';
import MkFolder from '@/components/MkFolder.vue';
import MkInput from '@/components/MkInput.vue';
import { userListsCache } from '@/cache.js';
import { ensureSignin } from '@/i.js';
import MkPagination from '@/components/MkPagination.vue';
import { useRouter } from '@/router.js';
import { PagedPaginator } from '@/utility/paged-paginator.js';
import { DI } from '@/di.js';

const $i = ensureSignin();

const router = useRouter();

const props = defineProps<{
	listId: string;
}>();

const list = ref<Misskey.entities.UserList | null>(null);
const isPublic = ref(false);
const name = ref('');
const settingsPending = ref(false);
const membershipUpdates = ref(new Set<string>());
const pageActive = inject(DI.pageActive, ref(true));
const componentActive = ref(true);
onActivated(() => { componentActive.value = true; });
onDeactivated(() => { componentActive.value = false; });
onBeforeUnmount(() => { componentActive.value = false; });
let listRequest = 0;
const validName = computed(() => name.value.trim() !== '' && (name.value === list.value?.name || Array.from(name.value).length <= Misskey.CONTENT_LIMITS.collectionName));
const membershipsPaginator = markRaw(new PagedPaginator('users/lists/get-memberships', {
	pageSize: 30,
	computedParams: computed(() => ({
		listId: props.listId,
	})),
}));

function fetchList() {
	const request = ++listRequest;
	const listId = props.listId;
	list.value = null;
	misskeyApi('users/lists/show', {
		listId,
	}).then(_list => {
		if (request !== listRequest) return;
		list.value = _list;
		name.value = list.value.name;
		isPublic.value = list.value.isPublic;
	}, error => {
		if (request === listRequest && !isAccountSessionErrorHandled(error)) os.toast(i18n.ts.somethingHappened, 'error');
	});
}

function addUser() {
	os.selectUser({ includeSelf: true }).then(user => {
		if (!list.value || !user) return;
		const listId = list.value.id;
		os.apiWithDialog('users/lists/push', {
			listId,
			userId: user.id,
		}).then(() => {
			if (list.value?.id === listId && !list.value.userIds?.includes(user.id)) {
				list.value.userIds?.push(user.id);
			}
			os.toast(i18n.ts.added, 'success');
			membershipsPaginator.reload();
			userListsCache.delete();
		}, () => {}); // 失败提示由 apiWithDialog 处理
	});
}

async function removeUser(item: Misskey.entities.UsersListsGetMembershipsResponse['items'][number], ev: PointerEvent) {
	if (!list.value || settingsPending.value) return;
	const listId = list.value.id;
	const key = `${listId}/${item.userId}`;
	os.popupMenu([{
		text: i18n.ts.remove,
		icon: 'ti ti-x',
		danger: true,
		action: async () => {
			if (list.value?.id !== listId || settingsPending.value || membershipUpdates.value.has(key) || !pageActive.value || !componentActive.value) return;
			membershipUpdates.value.add(key);
			// 失败提示由 apiWithDialog 处理
			os.apiWithDialog('users/lists/pull', {
				listId,
				userId: item.userId,
			}).then(() => {
				if (list.value?.id === listId) {
					const index = list.value.userIds?.indexOf(item.userId) ?? -1;
					if (index !== -1) list.value.userIds?.splice(index, 1);
				}
				os.toast(i18n.ts.removed, 'success');
				void membershipsPaginator.reload();
				userListsCache.delete();
			}, () => {}).finally(() => { membershipUpdates.value.delete(key); });
		},
	}], ev.currentTarget ?? ev.target);
}

async function showMembershipMenu(item: Misskey.entities.UsersListsGetMembershipsResponse['items'][number], ev: PointerEvent) {
	if (!list.value || !pageActive.value || !componentActive.value) return;
	const listId = list.value.id;
	const key = `${listId}/${item.userId}`;
	if (membershipUpdates.value.has(key)) return;
	const withRepliesRef = ref(item.withReplies);
	const pending = ref(false);
	const closeRequested = ref(false);
	let confirmed = item.withReplies;
	let requested = confirmed;
	let restoring = false;
	const restore = (value: boolean) => {
		restoring = true;
		withRepliesRef.value = value;
		restoring = false;
	};

	const stopWatch = watch(withRepliesRef, async withReplies => {
		if (restoring) return;
		if (pending.value || closeRequested.value || membershipUpdates.value.has(key)) {
			restore(pending.value ? requested : confirmed);
			return;
		}
		if (withReplies === confirmed) return;
		requested = withReplies;
		pending.value = true;
		membershipUpdates.value.add(key);
		try {
			await misskeyApi('users/lists/update-membership', { listId, userId: item.userId, withReplies });
			confirmed = withReplies;
			if (list.value?.id === listId) {
				await membershipsPaginator.reload();
			}
		} catch (error) {
			if (!isAccountSessionErrorHandled(error)) os.toast(i18n.ts.somethingHappened, 'error');
		} finally {
			restore(confirmed);
			pending.value = false;
			membershipUpdates.value.delete(key);
		}
	}, { flush: 'sync' });
	const stopPageWatch = watch([() => props.listId, pageActive, componentActive], ([id, pageIsActive, componentIsActive]) => {
		if (id !== listId || !pageIsActive || !componentIsActive) close();
	}, { flush: 'sync' });

	function close() {
		closeRequested.value = true;
		stopWatch();
		stopPageWatch();
	}

	void os.popupMenu([{
		type: 'switch',
		text: i18n.ts.showRepliesToOthersInTimeline,
		icon: 'ti ti-messages',
		ref: withRepliesRef,
		disabled: computed(() => pending.value || membershipUpdates.value.has(key)),
	}], ev.currentTarget ?? ev.target, { closeRequested, onClosing: close, onClosed: close });
}

async function deleteList() {
	if (!list.value || settingsPending.value || membershipUpdates.value.size > 0 || !pageActive.value || !componentActive.value) return;
	const target = list.value;
	settingsPending.value = true;
	try {
		const { canceled } = await os.confirm({ type: 'warning', text: i18n.tsx.deleteAreYouSure({ x: target.name }) });
		if (canceled || list.value?.id !== target.id || !pageActive.value || !componentActive.value) return;
		await os.apiWithDialog('users/lists/delete', { listId: target.id });
		userListsCache.delete();
		if (list.value?.id !== target.id || !pageActive.value || !componentActive.value) return;
		os.toast(i18n.ts.deleteSucceeded, 'success');
		router.push('/my/lists');
	} catch {
		// apiWithDialog 已提示错误。
	} finally {
		settingsPending.value = false;
	}
}

async function updateSettings() {
	if (!validName.value || !list.value || settingsPending.value || !pageActive.value || !componentActive.value) return;
	const options = { listId: list.value.id, name: name.value, isPublic: isPublic.value };
	settingsPending.value = true;
	try {
		await os.apiWithDialog('users/lists/update', options);
		userListsCache.delete();
		if (list.value?.id !== options.listId) return;
		list.value.name = options.name;
		list.value.isPublic = options.isPublic;
		if (pageActive.value && componentActive.value) os.toast(i18n.ts.saved, 'success');
	} catch {
		// apiWithDialog 已提示错误，保留设置草稿。
	} finally {
		settingsPending.value = false;
	}
}

watch(() => props.listId, fetchList, { immediate: true });

const headerActions = computed(() => list.value ? [{
	icon: 'ti ti-timeline',
	text: i18n.ts.timeline,
	handler: () => {
		router.push('/timeline/list/:listId', {
			params: {
				listId: list.value!.id,
			},
		});
	},
}] : []);

const headerTabs = computed(() => []);

definePage(() => ({
	title: list.value ? list.value.name : i18n.ts.lists,
	icon: 'ti ti-users-group',
}));
</script>

<style lang="scss" module>
.section :global([data-target-highlight-surface]) {
	padding-inline: 0;
}

.userItem {
	display: flex;
}

.members > :not(:first-child) { margin-top: var(--MI-cardPadding); padding-top: var(--MI-cardPadding); border-top: var(--MI-divider); }

.userItemBody {
	flex: 1;
	min-width: 0;
	margin-right: 8px;

	&:hover {
		text-decoration: none;
	}
}

.remove {
	width: 32px;
	height: 32px;
	align-self: center;
}

.menu {
	width: 32px;
	height: 32px;
	align-self: center;
}

.more {
	margin-left: auto;
	margin-right: auto;
}

.footer {
	-webkit-backdrop-filter: var(--MI-blur, blur(15px));
	backdrop-filter: var(--MI-blur, blur(15px));
	border-top: var(--MI-divider);
}
</style>

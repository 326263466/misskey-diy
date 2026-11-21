<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<PageWithHeader contentCard :actions="headerActions" :tabs="headerTabs">
	<div v-if="error != null" class="_pageBody">
		<MkResult type="error" page/>
	</div>
	<div v-else-if="list" class="_pageBody">
		<div v-if="list" :class="$style.members">
			<div :class="$style.member_text">{{ i18n.ts.members }}</div>
			<div class="_gaps_s">
				<div v-for="user in users" :key="user.id" :class="$style.userItem">
					<MkA :class="$style.userItemBody" :to="`${userPage(user)}`">
						<MkUserCardMini :user="user"/>
					</MkA>
				</div>
			</div>
		</div>
		<MkButton v-if="list.isLiked" v-tooltip="i18n.ts.unlike" inline :class="$style.button" asLike primary @click="unlike()"><i class="ti ti-heart-off"></i><span v-if="list.likedCount != null && list.likedCount > 0" class="count">{{ list.likedCount }}</span></MkButton>
		<MkButton v-if="!list.isLiked" v-tooltip="i18n.ts.like" inline :class="$style.button" asLike @click="like($event)"><i class="ti ti-heart"></i><span v-if="1 > 0" class="count">{{ list.likedCount }}</span></MkButton>
		<MkButton inline @click="create()"><i class="ti ti-download" :class="$style.import"></i>{{ i18n.ts.import }}</MkButton>
	</div>
	<div v-else class="_pageBody">
		<MkLoading page data-content-loading/>
	</div>
</PageWithHeader>
</template>

<script lang="ts" setup>
import { watch, computed, ref } from 'vue';
import * as Misskey from 'misskey-js';
import * as os from '@/os.js';
import { misskeyApi } from '@/utility/misskey-api.js';
import { userPage } from '@@/js/user.js';
import { i18n } from '@/i18n.js';
import MkUserCardMini from '@/components/MkUserCardMini.vue';
import MkButton from '@/components/MkButton.vue';
import { definePage } from '@/page.js';
import { likeBurst } from '@/utility/confetti.js';

const props = defineProps<{
	listId: string;
}>();

const list = ref<Misskey.entities.UsersListsShowResponse | null>(null);
const error = ref<unknown | null>(null);
const users = ref<Misskey.entities.UserDetailed[]>([]);
let requestId = 0;

async function fetchList(): Promise<void> {
	const request = ++requestId;
	error.value = null;
	if (list.value?.id !== props.listId) {
		list.value = null;
		users.value = [];
	}
	try {
		const result = await misskeyApi('users/lists/show', { listId: props.listId, forPublic: true });
		if (request !== requestId) return;
		const members = result.userIds?.length ? await misskeyApi('users/show', { userIds: result.userIds }) : [];
		if (request !== requestId) return;
		// 成员也准备好后再结束首屏加载，避免先出现空白列表。
		users.value = members;
		list.value = result;
	} catch (err) {
		if (request === requestId) error.value = err;
	}
}

function like(event: MouseEvent) {
	if (list.value == null) return;
	const target = event.currentTarget;
	os.apiWithDialog('users/lists/favorite', {
		listId: list.value.id,
	}).then(() => {
		if (list.value == null) return;
		list.value.isLiked = true;
		list.value.likedCount = (list.value.likedCount != null ? list.value.likedCount + 1 : 1);
		likeBurst(target);
	});
}

function unlike() {
	if (list.value == null) return;
	os.apiWithDialog('users/lists/unfavorite', {
		listId: list.value.id,
	}).then(() => {
		if (list.value == null) return;
		list.value.isLiked = false;
		list.value.likedCount = (list.value.likedCount != null ? Math.max(0, list.value.likedCount - 1) : 0);
	});
}

async function create() {
	if (list.value == null) return;
	const { canceled, result: name } = await os.inputText({
		title: i18n.ts.enterListName,
	});
	if (canceled || name == null) return;
	await os.apiWithDialog('users/lists/create-from-public', { name: name, listId: list.value.id });
	os.toast(i18n.ts.created, 'success');
}

watch(() => props.listId, fetchList, { immediate: true });

const headerActions = computed(() => []);

const headerTabs = computed(() => []);

definePage(() => ({
	title: list.value ? list.value.name : i18n.ts.lists,
	icon: 'ti ti-list',
}));
</script>

<style lang="scss" module>
.members {
	margin-bottom: var(--MI-margin);
}

.userItem {
	display: flex;
}

.userItemBody {
	flex: 1;
	min-width: 0;

	&:hover {
		text-decoration: none;
	}
}
.member_text {
	margin: 0 0 5px;
}

.root {
	padding: 32px;
	text-align: center;
  align-items: center;
}

.text {
	margin: 0 0 8px 0;
}

.img {
	vertical-align: bottom;
  width: 128px;
	height: 128px;
	margin-bottom: 16px;
	border-radius: 16px;
}

.button {
	margin-right: 10px;
}

.import {
	margin-right: 4px;
}
</style>

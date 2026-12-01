<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<PageWithHeader contentCard>
	<div v-if="error != null" class="_pageBody">
		<MkError page @retry="fetchList"/>
	</div>
	<div v-else-if="list" class="_pageBody">
		<div v-if="list" :class="$style.members">
			<div :class="$style.member_text">{{ i18n.ts.members }}</div>
			<MkError v-if="membersFailed" @retry="fetchList"/>
			<div v-else class="_gaps_s">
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
import { watch, ref } from 'vue';
import * as Misskey from 'misskey-js';
import * as os from '@/os.js';
import { misskeyApi } from '@/utility/misskey-api.js';
import { userPage } from '@@/js/user.js';
import { i18n } from '@/i18n.js';
import MkUserCardMini from '@/components/MkUserCardMini.vue';
import MkButton from '@/components/MkButton.vue';
import { definePage, usePageResourceError } from '@/page.js';
import { likeBurst } from '@/utility/confetti.js';

const props = defineProps<{
	listId: string;
}>();

const list = ref<Misskey.entities.UsersListsShowResponse | null>(null);
const error = ref<unknown | null>(null);
usePageResourceError(error, 'NO_SUCH_LIST');
const membersFailed = ref(false);
const users = ref<Misskey.entities.UserDetailed[]>([]);
let requestId = 0;

async function fetchList(): Promise<void> {
	const request = ++requestId;
	error.value = null;
	membersFailed.value = false;
	if (list.value?.id !== props.listId) {
		list.value = null;
		users.value = [];
	}
	let result: Misskey.entities.UsersListsShowResponse;
	try {
		result = await misskeyApi('users/lists/show', { listId: props.listId, forPublic: true });
	} catch (err) {
		if (request === requestId) error.value = err;
		return;
	}
	if (request !== requestId) return;
	try {
		const members = result.userIds?.length ? await misskeyApi('users/show', { userIds: result.userIds }) : [];
		if (request !== requestId) return;
		users.value = members;
	} catch {
		if (request !== requestId) return;
		membersFailed.value = true;
	}
	list.value = result;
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

definePage(() => ({
	title: list.value ? list.value.name : i18n.ts.lists,
	documentTitle: list.value?.name ?? null,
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

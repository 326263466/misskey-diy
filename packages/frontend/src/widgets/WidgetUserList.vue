<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<MkContainer :showHeader="widgetProps.showHeader" class="mkw-userList">
	<template #icon><i class="ti ti-users"></i></template>
	<template #header><Mfm v-if="list" :text="list.name" :plain="true" :nowrap="true"/><template v-else>{{ i18n.ts._widgets.userList }}</template></template>
	<template #func="{ buttonStyleClass }"><button class="_button _iconButton" :class="buttonStyleClass" @click="configure()"><i class="ti ti-settings"></i></button></template>

	<div :class="$style.root">
		<div v-if="widgetProps.listId == null" class="init">
			<MkButton primary @click="chooseList">{{ i18n.ts._widgets._userList.chooseList }}</MkButton>
		</div>
		<div v-else-if="users.length > 0" class="users">
			<span v-for="user in users" :key="user.id" class="user">
				<MkAvatar :user="user" class="avatar" indicator link preview/>
			</span>
		</div>
		<MkLoading v-else-if="fetching"/>
		<MkError v-else-if="loadFailed" @retry="fetch"/>
		<MkResult v-else type="empty"/>
	</div>
</MkContainer>
</template>

<script lang="ts" setup>
import { onUnmounted, ref, watch } from 'vue';
import * as Misskey from 'misskey-js';
import { useWidgetPropsManager } from './widget.js';
import type { WidgetComponentEmits, WidgetComponentExpose, WidgetComponentProps } from './widget.js';
import type { FormWithDefault, GetFormResultType } from '@/utility/form.js';
import MkContainer from '@/components/MkContainer.vue';
import * as os from '@/os.js';
import { misskeyApi } from '@/utility/misskey-api.js';
import { fetchAllPages } from '@/utility/fetch-all-pages.js';
import { useInterval } from '@@/js/use-interval.js';
import { i18n } from '@/i18n.js';
import MkButton from '@/components/MkButton.vue';
import { $i } from '@/i.js';

const name = 'userList';

const widgetPropsDef = {
	showHeader: {
		type: 'boolean',
		label: i18n.ts._widgetOptions.showHeader,
		default: true,
	},
	listId: {
		type: 'string',
		default: null as string | null,
		hidden: true,
	},
} satisfies FormWithDefault;

type WidgetProps = GetFormResultType<typeof widgetPropsDef>;

const props = defineProps<WidgetComponentProps<WidgetProps>>();
const emit = defineEmits<WidgetComponentEmits<WidgetProps>>();

const { widgetProps, configure, save } = useWidgetPropsManager(name,
	widgetPropsDef,
	props,
	emit,
);

const list = ref<Misskey.entities.UserList | null>(null);
const users = ref<Misskey.entities.UserDetailed[]>([]);
const fetching = ref(true);
const loadFailed = ref(false);
let fetchSequence = 0;
let requestInProgress = false;
let disposed = false;

async function chooseList() {
	const viewerId = $i?.id;
	try {
		const lists = await fetchAllPages('users/lists/list');
		if (disposed || viewerId !== $i?.id) return;
		const { canceled, result: listId } = await os.select({
			title: i18n.ts.selectList,
			items: lists.map(x => ({
				value: x.id, label: x.name,
			})),
			default: widgetProps.listId,
		});
		if (canceled || listId == null || disposed || viewerId !== $i?.id) return;
		const selectedList = lists.find(x => x.id === listId);
		if (!selectedList) return;
		widgetProps.listId = selectedList.id;
		save();
	} catch {
		if (!disposed && viewerId === $i?.id) await os.alert({ type: 'error', text: i18n.ts.cannotLoad });
	}
}

const fetch = async () => {
	if (requestInProgress || disposed) return;
	const listId = widgetProps.listId;
	if (listId == null) {
		fetching.value = false;
		return;
	}

	const viewerId = $i?.id;
	const sequence = ++fetchSequence;
	const isCurrent = () => !disposed && sequence === fetchSequence && listId === widgetProps.listId && viewerId === $i?.id;
	requestInProgress = true;
	fetching.value = users.value.length === 0;
	loadFailed.value = false;
	try {
		const nextList = await misskeyApi('users/lists/show', {
			listId,
		});
		if (!isCurrent()) return;
		const userIds = nextList.userIds ?? [];
		const nextUsers = userIds.length === 0 ? [] : await misskeyApi('users/show', { userIds });
		if (!isCurrent()) return;
		// 两层请求都成功后一起更新，刷新失败时保留原列表和用户。
		list.value = nextList;
		users.value = nextUsers;
	} catch {
		if (isCurrent()) loadFailed.value = true;
	} finally {
		if (sequence === fetchSequence) {
			requestInProgress = false;
			if (isCurrent()) fetching.value = false;
		}
	}
};

watch([() => widgetProps.listId, () => $i?.id], () => {
	fetchSequence++;
	requestInProgress = false;
	list.value = null;
	users.value = [];
	loadFailed.value = false;
	void fetch();
});

useInterval(fetch, 1000 * 60, {
	immediate: true,
	afterMounted: true,
});

onUnmounted(() => {
	disposed = true;
	fetchSequence++;
});

defineExpose<WidgetComponentExpose>({
	name,
	configure,
	id: props.widget ? props.widget.id : null,
});
</script>

<style lang="scss" module>
.root {
	&:global {
		> .init {
			padding: var(--MI-cardPadding, 18px);
		}

		> .users {
			display: grid;
			grid-template-columns: repeat(auto-fill, minmax(30px, 40px));
			grid-gap: 12px;
			place-content: center;
			padding: var(--MI-cardPadding, 18px);

			> .user {
				width: 100%;
				height: 100%;
				aspect-ratio: 1;

				> .avatar {
					width: 100%;
					height: 100%;
				}
			}
		}
	}
}
</style>

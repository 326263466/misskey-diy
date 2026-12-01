<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<MkModalWindow
	ref="dialogEl"
	:loading="loadingRecent"
	:withOkButton="false"
	@close="cancel()"
	@closed="emit('closed')"
>
	<template #header>{{ title ?? i18n.ts.selectUser }}</template>
	<div @compositionstart="composing = true" @compositionend="composing = false">
		<div :class="$style.form">
			<MkInput v-if="candidates != null || computedLocalOnly" v-model="username" type="search" :placeholder="candidates != null ? i18n.ts.search : i18n.ts.username" :autofocus="searchOnly">
				<template v-if="candidates == null" #prefix>@</template>
			</MkInput>
			<FormSplit v-else :minWidth="170">
				<MkInput v-model="username" type="search" :placeholder="i18n.ts.username" :autofocus="searchOnly">
					<template #prefix>@</template>
				</MkInput>
				<MkInput v-model="host" type="search" :placeholder="i18n.ts.host" :datalist="[hostname]">
					<template #prefix>@</template>
				</MkInput>
			</FormSplit>
		</div>
		<div v-if="candidates != null || username != '' || host != ''" :class="[$style.result, { [$style.hit]: displayedUsers.length > 0 }]">
			<div v-if="displayedUsers.length > 0" :class="$style.users">
				<button v-for="user in displayedUsers" :key="user.id" type="button" class="_button" :class="[$style.user, { [$style.selected]: selected?.id === user.id }]" :aria-pressed="selected?.id === user.id" :disabled="submitting" @click="choose(user)">
					<MkAvatar :user="user" :class="$style.avatar" imageOnly :link="false" :preview="false"/>
					<div :class="$style.userBody">
						<MkUserName :user="user" :class="$style.userName"/>
						<MkAcct :user="user" :class="$style.userAcct"/>
					</div>
				</button>
			</div>
			<div v-if="searching" :class="$style.empty" role="status"><MkLoading inline em/></div>
			<div v-else-if="searchState.failed.value" :class="$style.empty" role="status">
				{{ i18n.ts.error }} <button type="button" class="_textButton" @click="searchState.retry()">{{ i18n.ts.retry }}</button>
			</div>
			<div v-else-if="displayedUsers.length === 0" :class="$style.empty" role="status">
				<span>{{ i18n.ts.noUsers }}</span>
			</div>
			<div v-if="searchState.nextOffset.value != null && !searching && !searchState.failed.value" :class="$style.empty"><button type="button" class="_textButton" @click="searchState.loadMore()">{{ i18n.ts.loadMore }}</button></div>
		</div>
		<div v-if="candidates == null && username == '' && host == '' && displayedRecentUsers.length > 0" :class="$style.recent">
			<div :class="$style.users">
				<button v-for="user in displayedRecentUsers" :key="user.id" type="button" class="_button" :class="[$style.user, { [$style.selected]: selected?.id === user.id }]" :aria-pressed="selected?.id === user.id" :disabled="submitting" @click="choose(user)">
					<MkAvatar :user="user" :class="$style.avatar" imageOnly :link="false" :preview="false"/>
					<div :class="$style.userBody">
						<MkUserName :user="user" :class="$style.userName"/>
						<MkAcct :user="user" :class="$style.userAcct"/>
					</div>
				</button>
			</div>
		</div>
	</div>
</MkModalWindow>
</template>

<script lang="ts" setup>
import { onMounted, onBeforeUnmount, ref, computed, useTemplateRef } from 'vue';
import * as Misskey from 'misskey-js';
import { hostname } from '@@/js/config.js';
import MkInput from '@/components/MkInput.vue';
import FormSplit from '@/components/form/split.vue';
import MkModalWindow from '@/components/MkModalWindow.vue';
import { getRecentUsers, rememberUser } from '@/utility/user-suggestions.js';
import { store } from '@/store.js';
import { i18n } from '@/i18n.js';
import { $i } from '@/i.js';
import { instance } from '@/instance.js';
import { misskeyApiWithErrorToast } from '@/utility/misskey-api-with-toast.js';
import { useUserSearch } from '@/composables/use-user-search.js';

const emit = defineEmits<{
	(ev: 'ok', selected: Misskey.entities.UserLite): void;
	(ev: 'cancel'): void;
	(ev: 'closed'): void;
}>();

const props = withDefaults(defineProps<{
	title?: string;
	includeSelf?: boolean;
	localOnly?: boolean;
	excludeUserIds?: string[];
	candidates?: Misskey.entities.UserLite[];
	requireDetails?: boolean;
}>(), {
	includeSelf: false,
	localOnly: false,
	requireDetails: false,
	excludeUserIds: () => [],
});

const computedLocalOnly = computed(() => props.localOnly || instance.federation === 'none');
// 有候选或最近联系人时先浏览列表；只有纯查找入口才需要立即输入。
const searchOnly = props.candidates == null && store.s.recentlyUsedUsers.length === 0;

const username = ref('');
const host = ref('');
const composing = ref(false);
const active = ref(true);
const searchState = useUserSearch(username, computed(() => computedLocalOnly.value ? '.' : host.value || undefined), computed(() => active.value && !composing.value && props.candidates == null && (username.value.trim() !== '' || host.value.trim() !== '')));
const users = searchState.items;
const recentUsers = ref<Misskey.entities.UserLite[]>([]);
const loadingRecent = ref(props.candidates == null && !searchOnly);
const excludedIds = computed(() => new Set(props.excludeUserIds));
const candidateIds = computed(() => props.candidates == null ? null : new Set(props.candidates.map(user => user.id)));
const selected = ref<Misskey.entities.UserLite | null>(null);
const displayedUsers = computed(() => {
	if (props.candidates == null) return users.value.filter(allowed);
	const query = username.value.replace(/^[\s@]+/, '').trim().toLowerCase();
	const matching = props.candidates.filter(user => allowed(user) && (
		query === '' || user.username.toLowerCase().includes(query) || (user.name ?? '').toLowerCase().includes(query)
	));
	return [...new Map(matching.map(user => [user.id, user])).values()];
});
const displayedRecentUsers = computed(() => [...new Map(recentUsers.value.filter(allowed).map(user => [user.id, user])).values()]);
const submitting = ref(false);
const searching = searchState.fetching;
const dialogEl = useTemplateRef('dialogEl');
const recentController = new AbortController();
let disposed = false;
let canceled = false;
let completed = false;
onBeforeUnmount(() => { disposed = true; recentController.abort(); active.value = false; searchState.cancel(); });

function cancelSearch() {
	recentController.abort();
	searchState.cancel({ preserveState: true });
}

function allowed(user: Misskey.entities.UserLite) {
	return (props.includeSelf || user.id !== $i?.id) && (!computedLocalOnly.value || user.host == null) && !excludedIds.value.has(user.id) && (candidateIds.value == null || candidateIds.value.has(user.id));
}

function choose(user: Misskey.entities.UserLite) {
	if (submitting.value || canceled || disposed || !allowed(user)) return;
	selected.value = user;
	void ok();
}

async function ok() {
	if (submitting.value || completed || canceled || disposed || selected.value == null || !allowed(selected.value)) return;
	const chosen = selected.value;
	const id = chosen.id;
	submitting.value = true;
	try {
		// 身份信息足够时复用搜索结果；确实需要完整资料的调用方仍可重试查询。
		const user = props.requireDetails ? await misskeyApiWithErrorToast('users/show', { userId: id }) : chosen;
		if (disposed || canceled || !allowed(user)) return;
		completed = true;
		cancelSearch();
		emit('ok', user);
		dialogEl.value?.close();
		rememberUser(id);
	} catch {
		// 获取资料失败后保留选择，允许重试。
	} finally {
		if (!completed) submitting.value = false;
	}
}

function cancel() {
	if (canceled || completed) return;
	canceled = true;
	cancelSearch();
	emit('cancel');
	dialogEl.value?.close();
}

onMounted(() => {
	if (props.candidates != null) return;
	getRecentUsers(recentController.signal).then(foundUsers => {
		if (!disposed && !canceled && !completed) recentUsers.value = foundUsers;
	}).catch(() => { /* 最近联系人失败不影响搜索和已选用户。 */ }).finally(() => { if (!disposed && !canceled && !completed) loadingRecent.value = false; });
});
</script>

<style lang="scss" module>
@use '../styles/search.scss' as search;

.form {
	padding: var(--MI-cardPadding, 18px);
}

.result,
.recent {
	display: flex;
	flex-direction: column;

	&.result.hit {
		padding: 0;
	}

	&.recent {
		padding: 0;
	}
}

.users {
	display: flex;
	flex-direction: column;
	gap: 1px;
}

.user {
	display: flex;
	width: 100%;
	box-sizing: border-box;
	text-align: left;
	align-items: center;
	gap: 8px;
	padding: 8px var(--MI-cardPadding, 18px);
	font-size: 14px;

	&:hover {
		background: var(--MI_THEME-buttonHoverBg);
	}

	&.selected {
		background: var(--MI_THEME-buttonHoverBg);
		color: var(--MI_THEME-fg);
	}
}

.userBody {
	flex: 1;
	min-width: 0;
}

.avatar {
	flex-shrink: 0;
	width: 34px;
	height: 34px;
}

.userName {
	display: flex;
	align-items: center;
	font-weight: normal;
}

.userAcct {
	color: var(--MI_THEME-fgTransparentWeak);
}

.empty {
	@include search.previewState;
	min-height: 0;
}
</style>

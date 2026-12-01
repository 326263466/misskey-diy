<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<MkModalWindow ref="dialogEl" :width="400" :height="480" :loading="paginator.total.value == null && !paginator.error.value" closeButtonRight @close="close" @esc="close" @closed="emit('closed')">
	<template #header>{{ title }}</template>
	<div v-if="sessionValid && permitted" :class="$style.content">
		<MkPagination :paginator="paginator" :pullToRefresh="false" :paged="false" compactLoadMore>
			<template #loading></template>
			<template #empty><MkResult type="empty" :text="i18n.ts.noUsers" :class="$style.empty" static/></template>
			<template #default="{ items }">
				<div :class="$style.users">
					<div v-for="person in listedUsers(items)" :key="person.id" :class="$style.user">
						<MkA :to="userPage(person)" :class="$style.identity" @click="close">
							<MkAvatar :user="person" :class="$style.avatar" imageOnly :link="false" :preview="false"/>
							<div :class="$style.names">
								<MkUserName :user="person" :class="$style.name"/>
								<div :class="$style.sub">
									<Mfm v-if="descriptionOf(person)" :text="descriptionOf(person)" :plain="true" :nowrap="true" :author="person"/>
									<MkAcct v-else :user="person"/>
								</div>
							</div>
						</MkA>
						<MkFollowButton v-if="$i && person.id !== $i.id" :user="person" :class="$style.follow" @update:user="updateUser" @unfollow="onUnfollow"/>
					</div>
				</div>
			</template>
		</MkPagination>
	</div>
</MkModalWindow>
</template>

<script lang="ts" setup>
import { computed, markRaw, onBeforeUnmount, onMounted, ref, useTemplateRef, watch } from 'vue';
import type * as Misskey from 'misskey-js';
import MkModalWindow from '@/components/MkModalWindow.vue';
import MkPagination from '@/components/MkPagination.vue';
import MkFollowButton from '@/components/MkFollowButton.vue';
import { PagedPaginator } from '@/utility/paged-paginator.js';
import { misskeyApi } from '@/utility/misskey-api.js';
import { isFollowingVisibleForMe, isFollowersVisibleForMe } from '@/utility/isFfVisibleForMe.js';
import { userPage } from '@@/js/user.js';
import { i18n } from '@/i18n.js';
import { $i } from '@/i.js';
import { miLocalStorage } from '@/local-storage.js';

const props = defineProps<{
	user: Misskey.entities.UserDetailed;
	type: 'following' | 'followers';
}>();
const emit = defineEmits<{ (event: 'closed'): void }>();
const dialogEl = useTemplateRef('dialogEl');
const active = ref(true);
const sessionValid = ref(true);
const account = { id: $i?.id, token: $i?.token };
const target = { id: props.user.id, type: props.type };
const title = computed(() => {
	if ($i?.id === props.user.id) return props.type === 'following' ? i18n.ts._userFollowDialog.myFollowing : i18n.ts._userFollowDialog.myFollowers;
	return props.type === 'following' ? i18n.ts._userFollowDialog.following : i18n.ts._userFollowDialog.followers;
});
const permitted = computed(() => props.type === 'following' ? isFollowingVisibleForMe(props.user) : isFollowersVisibleForMe(props.user));
const endpoint = props.type === 'following' ? 'users/following' : 'users/followers';
type FollowEntry = Misskey.Endpoints[typeof endpoint]['res']['items'][number];

function hasCurrentSession(): boolean {
	if (!permitted.value || props.user.id !== target.id || props.type !== target.type || $i?.id !== account.id || $i?.token !== account.token) return false;
	try {
		const saved = miLocalStorage.getItemAsJson('account');
		return saved?.id === account.id && saved?.token === account.token;
	} catch {
		return false;
	}
}

function isCurrent(): boolean { return active.value && hasCurrentSession(); }

// Bind every page to the opening session, including a same-tab account switch before reload.
const paginator = markRaw(new class extends PagedPaginator<typeof endpoint> {
	protected async fetchPage(params: Misskey.Endpoints[typeof endpoint]['req'] & { page: number; pageSize: number }, signal: AbortSignal) {
		if (!isCurrent()) { checkSession(); close(); throw new DOMException('Inactive account session', 'AbortError'); }
		const result = await misskeyApi(endpoint, { userId: target.id, page: params.page, pageSize: params.pageSize }, account.token ?? null, signal);
		if (!isCurrent()) { checkSession(); close(); throw new DOMException('Inactive account session', 'AbortError'); }
		return result;
	}
}(endpoint, { pageSize: 20, params: { userId: target.id } }));

function listedUsers(items: FollowEntry[]): Misskey.entities.UserDetailed[] {
	return items.flatMap(item => {
		const person = props.type === 'following' ? item.followee : item.follower;
		return person ? [person] : [];
	});
}

function descriptionOf(user: Misskey.entities.UserDetailed): string {
	return user.description?.split('\n').find(line => line.trim() !== '')?.trim() ?? '';
}

function updateUser(user: Misskey.entities.UserDetailed): void {
	if (!isCurrent()) { checkSession(); close(); return; }
	const field = props.type === 'following' ? 'followee' : 'follower';
	paginator.items.value = paginator.items.value.map(item => item[field]?.id === user.id ? { ...item, [field]: user } : item);
}

function onUnfollow(userId: string): void {
	if (!isCurrent()) { checkSession(); close(); return; }
	if (target.id !== account.id || target.type !== 'following') return;
	if (paginator.items.value.some(item => item.followee?.id === userId)) void paginator.reset();
}

function close(): void {
	if (!active.value) return;
	dialogEl.value?.close();
	active.value = false;
	paginator.invalidate({ preserveState: true });
}

function checkSession(): void {
	if (!hasCurrentSession()) {
		sessionValid.value = false;
		close();
	}
}

function onStorage(event: StorageEvent): void { if (event.key === 'account' || event.key === null) checkSession(); }

watch([() => $i?.id, () => $i?.token, () => props.user.id, () => props.type, permitted], checkSession, { flush: 'sync' });
window.addEventListener('storage', onStorage);
onMounted(() => {
	if (!active.value) dialogEl.value?.close();
	else checkSession();
});
onBeforeUnmount(() => {
	active.value = false;
	paginator.invalidate();
	paginator.items.value = [];
	paginator.response.value = null;
	window.removeEventListener('storage', onStorage);
});
</script>

<style lang="scss" module>
.content { padding: calc(var(--MI-marginHalf) * 1.5) var(--MI-cardPadding); }
.empty {
	box-sizing: border-box;
	justify-content: center;
	padding: var(--MI-marginHalf) 0;
}
.users { display: flex; flex-direction: column; }
.user {
	display: flex;
	align-items: center;
	gap: var(--MI-marginHalf);
	min-width: 0;
	padding-block: calc(var(--MI-marginHalf) * 1.25);
	border-bottom: var(--MI-divider);
	&:first-child { padding-top: 0; }
	&:last-child { padding-bottom: 0; border-bottom: 0; }
}
.identity {
	display: flex;
	align-items: center;
	gap: var(--MI-marginHalf);
	flex: 1;
	min-width: 0;
	text-decoration: none;
	&:hover .name { color: var(--MI_THEME-link); }
}
.avatar { flex: none; width: 36px; height: 36px; }
.names { display: flex; flex-direction: column; gap: .15em; min-width: 0; }
.name { font-weight: bold; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
.sub { color: var(--MI_THEME-fgTransparentWeak); font-size: calc(1em - 2px); overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
.follow { flex-shrink: 0; }
</style>

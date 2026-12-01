<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<MkModalWindow ref="dialogEl" :width="400" :height="480" :loading="paginator.total.value == null && !paginator.error.value" closeButtonRight @close="close" @esc="close" @closed="emit('closed')">
	<template #header>{{ count == null ? i18n.ts._likes.title : i18n.tsx._likes.titleWithCount({ n: count }) }}</template>
	<div :class="$style.content">
		<MkPagination :paginator="paginator" :pullToRefresh="false" :paged="false" compactLoadMore>
			<template #loading></template>
			<template #empty><MkResult type="empty" :text="i18n.ts.noUsers" :class="$style.empty" static/></template>
			<template #default="{ items }">
				<div :class="$style.users">
					<div v-for="like in items" :key="like.id" :class="$style.user">
						<MkA :to="userPage(like.user)" :class="$style.identity" @click="close">
							<MkAvatar :user="like.user" :class="$style.avatar" imageOnly/>
							<div :class="$style.names">
								<MkUserName :user="like.user" :class="$style.name"/>
								<div :class="$style.sub">
									<Mfm v-if="descriptionOf(like.user) !== ''" :text="descriptionOf(like.user)" :plain="true" :nowrap="true" :author="like.user"/>
									<MkAcct v-else :user="like.user"/>
								</div>
							</div>
						</MkA>
						<MkFollowButton v-if="$i != null && like.user.id !== $i.id" v-model:user="like.user" :class="$style.follow"/>
					</div>
				</div>
			</template>
		</MkPagination>
	</div>
</MkModalWindow>
</template>

<script lang="ts" setup>
import { markRaw, useTemplateRef } from 'vue';
import type * as Misskey from 'misskey-js';
import { i18n } from '@/i18n.js';
import { $i } from '@/i.js';
import { userPage } from '@@/js/user.js';
import { PagedPaginator } from '@/utility/paged-paginator.js';
import MkModalWindow from '@/components/MkModalWindow.vue';
import MkPagination from '@/components/MkPagination.vue';
import MkFollowButton from '@/components/MkFollowButton.vue';

const props = defineProps<{
	noteId: Misskey.entities.Note['id'];
	count?: number;
}>();
const emit = defineEmits<{ (event: 'closed'): void }>();
const dialogEl = useTemplateRef('dialogEl');
const paginator = markRaw(new PagedPaginator('notes/likes', { params: { noteId: props.noteId } }));

// 副标题显示个人简介首行，空的才退回 @handle
function descriptionOf(user: Misskey.entities.UserDetailed): string {
	return user.description?.split('\n').find(line => line.trim() !== '')?.trim() ?? '';
}

function close(): void {
	dialogEl.value?.close();
	paginator.invalidate({ preserveState: true });
}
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
	padding: calc(var(--MI-marginHalf) * 1.25) 0;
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
.avatar { flex-shrink: 0; width: 36px; height: 36px; }
.names { display: flex; flex-direction: column; min-width: 0; gap: 2px; }
.name { font-weight: bold; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
.sub {
	font-size: calc(1em - 2px);
	color: var(--MI_THEME-fgTransparentWeak);
	overflow: hidden;
	white-space: nowrap;
	text-overflow: ellipsis;
}
.follow { flex-shrink: 0; }
</style>

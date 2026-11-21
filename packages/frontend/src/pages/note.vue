<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<div v-if="unavailable" class="_pageBody">
	<MkResult type="notFound" :text="i18n.ts.notFoundDescription" page/>
</div>
<PageWithHeader v-else hideHeader :pageScroll="!inWindow">
	<div class="_pageBody" :class="[$style.reader, { [$style.inWindow]: inWindow }]">
		<div :class="$style.main">
			<template v-if="note">
				<MkRemoteCaution v-if="appearNote!.user.host != null" :href="appearNote!.url ?? appearNote!.uri"/>
				<MkNoteDetailed :key="note.id" :note="note" standalone/>
			</template>
			<MkError v-else-if="error" page @retry="fetchNote"/>
			<MkLoading v-else page fillHeight data-content-loading/>
		</div>
		<aside v-if="!inWindow" ref="sidebarEl" :class="$style.sidebar">
			<template v-if="sidebarVisible && active && pageActive">
				<MkUserCardMini v-if="appearNote" :user="appearNote.user" :withChart="false" :cachePath="`/notes/${appearNote.id}`" author/>
				<MkNoteRecommendations v-if="note || error" :excludeId="appearNote?.id"/>
			</template>
		</aside>
	</div>
</PageWithHeader>
</template>

<script lang="ts" setup>
import { computed, inject, onActivated, onBeforeUnmount, onDeactivated, ref, useTemplateRef, watch } from 'vue';
import type * as Misskey from 'misskey-js';
import { host } from '@@/js/config.js';
import MkNoteDetailed from '@/components/MkNoteDetailed.vue';
import MkRemoteCaution from '@/components/MkRemoteCaution.vue';
import MkNoteRecommendations from '@/components/MkNoteRecommendations.vue';
import MkUserCardMini from '@/components/MkUserCardMini.vue';
import { misskeyApi } from '@/utility/misskey-api.js';
import { definePage } from '@/page.js';
import { i18n } from '@/i18n.js';
import { dateString } from '@/filters/date.js';
import { pleaseLogin } from '@/utility/please-login.js';
import { getAppearNote } from '@/utility/get-appear-note.js';
import { serverContext, assertServerContext } from '@/server-context.js';
import { $i } from '@/i.js';
import { DI } from '@/di.js';
import { useGlobalEvent } from '@/events.js';

// 服务端预取的帖子只代表未登录视角，登录后重新获取。
const CTX_NOTE = !$i && assertServerContext(serverContext, 'note') ? serverContext.note : null;
const SIGNIN_REQUIRED_ERRORS = ['fbcc002d-37d9-4944-a6b0-d9e29f2d33ab', '145f88d2-b03d-4087-8143-a78928883c4b'];
const NOTE_UNAVAILABLE_ERROR = 'NO_SUCH_NOTE';

const props = defineProps<{
	noteId: string;
}>();

const inWindow = inject<boolean>('inWindow', false);
const pageActive = inject(DI.pageActive, ref(true));
const active = ref(true);
const note = ref<Misskey.entities.Note | null>(null);
const appearNote = computed(() => note.value == null ? null : getAppearNote(note.value) ?? note.value);
const error = ref<unknown>(null);
// 不存在、已删除和因拉黑不可见的帖子都由 notes/show 返回 NO_SUCH_NOTE。
const unavailable = computed(() => (error.value as { code?: string } | null)?.code === NOTE_UNAVAILABLE_ERROR);
let request = 0;

async function fetchNote(): Promise<void> {
	const current = ++request;
	note.value = null;
	error.value = null;
	// 服务端已确认 404，首屏直接显示结果，省掉重复请求。
	if (serverContext?.notFound?.noteId === props.noteId) {
		delete serverContext.notFound;
		error.value = { code: NOTE_UNAVAILABLE_ERROR };
		return;
	}
	try {
		const result = CTX_NOTE?.id === props.noteId ? CTX_NOTE : await misskeyApi('notes/show', { noteId: props.noteId });
		if (current !== request) return;
		if (result.isDeleted) {
			error.value = { code: NOTE_UNAVAILABLE_ERROR };
			return;
		}
		note.value = result;
	} catch (err) {
		if (current !== request) return;
		error.value = err;
	}
}

useGlobalEvent('noteDeleted', noteId => {
	if (noteId !== props.noteId) return;
	request++;
	note.value = null;
	error.value = { code: NOTE_UNAVAILABLE_ERROR };
});

watch(() => props.noteId, fetchNote, { immediate: true });
onActivated(() => { active.value = true; });
onDeactivated(() => { active.value = false; });
onBeforeUnmount(() => { request++; });

// 缓存中的后台页面不弹登录框，回到该页面时再提示。
watch([error, active, pageActive], ([err, isActive, isPageActive]) => {
	if (!isActive || !isPageActive) return;
	const id = (err as { id?: string } | null)?.id;
	if (id == null || !SIGNIN_REQUIRED_ERRORS.includes(id)) return;
	pleaseLogin({
		path: '/',
		message: id === SIGNIN_REQUIRED_ERRORS[0] ? i18n.ts.thisContentsAreMarkedAsSigninRequiredByAuthor : i18n.ts.signinOrContinueOnRemote,
		openOnRemote: { type: 'lookup', url: `https://${host}/notes/${props.noteId}` },
	});
});

const sidebarEl = useTemplateRef('sidebarEl');
const sidebarVisible = ref(false);
watch(sidebarEl, (element, _previous, onCleanup) => {
	sidebarVisible.value = false;
	if (!element) return;
	const update = () => { sidebarVisible.value = element.getBoundingClientRect().width > 0; };
	const observer = new ResizeObserver(update);
	observer.observe(element);
	update();
	onCleanup(() => observer.disconnect());
}, { flush: 'post' });

definePage(() => unavailable.value ? {
	title: '404',
	icon: 'ti ti-alert-triangle',
} : {
	title: i18n.ts.noteDetails,
	...note.value ? {
		subtitle: dateString(note.value.createdAt),
		avatar: note.value.user,
		path: `/notes/${note.value.id}`,
		share: {
			title: i18n.tsx.noteOf({ user: note.value.user.name ?? note.value.user.username }),
			text: note.value.text,
		},
	} : {},
});
</script>

<style lang="scss" module>
@use '@/styles/layout.scss';

// 列宽和右栏显示取外壳的全局详情页变量，首屏即按最终宽度排布。
.reader {
	display: grid;
	grid-template-columns: var(--MI-detailColumns, minmax(0, 1fr));
	column-gap: var(--MI-detailColumnGap, 0px);
	align-items: stretch;

	&.inWindow { grid-template-columns: minmax(0, 1fr); }
}

.main {
	display: flex;
	flex-direction: column;
	gap: var(--MI-cardGap);
	min-width: 0;
}

// 作者卡和推荐区整栏吸顶，只在右栏内滚动。
.sidebar {
	display: var(--MI-detailSidebarDisplay, none);
	flex-direction: column;
	gap: var(--MI-cardGap);
	min-width: 0;
	align-self: start;
	@include layout.pageColumnScroll(var(--MI-stickyTop, 0px));

	> * { flex-shrink: 0; }
}

</style>

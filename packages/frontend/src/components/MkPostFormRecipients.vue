<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<div v-if="!readOnly || recipients.length" :class="$style.root" role="group" :aria-label="i18n.ts.recipient" @focusout="onFocusOut" @keydown="onKeydown">
	<div :class="$style.field">
		<span v-for="user in recipients" :key="user.id" :class="$style.chip">
			<MkAvatar :user="user" :class="$style.avatar" imageOnly/>
			<MkAcct :user="user" :class="$style.account" :title="`@${acct.toString(user)}`"/>
			<button v-if="!readOnly" type="button" class="_button" :class="$style.remove" :disabled="disabled" :aria-label="`${i18n.ts.remove}: @${acct.toString(user)}`" :title="i18n.ts.remove" @click="remove(user.id)"><i class="ti ti-x" aria-hidden="true"></i></button>
		</span>
		<label v-if="!readOnly" :class="$style.search">
			<i class="ti ti-user-plus" aria-hidden="true"></i>
			<input ref="input" v-model="query" type="text" role="combobox" aria-autocomplete="list" :aria-expanded="expanded" :aria-controls="expanded ? listId : undefined" :aria-activedescendant="activeIndex >= 0 && expanded ? `${listId}-${activeIndex}` : undefined" :placeholder="i18n.ts.searchUser" :aria-label="i18n.ts.searchUser" :disabled="disabled" autocomplete="off" autocapitalize="off" spellcheck="false" @focus="open = true" @click="open = true" @input="open = true" @compositionstart="composing = true" @compositionend="composing = false">
		</label>
	</div>
	<div v-if="expanded" :class="$style.suggestions">
		<div v-if="!hasQuery" :class="$style.status">{{ i18n.ts.recentUsed }}</div>
		<div :id="listId" role="listbox" :aria-label="i18n.ts.selectUser" :aria-busy="fetching">
			<button v-for="(user, index) in options" :id="`${listId}-${index}`" :key="user.id" type="button" class="_button" :class="$style.option" role="option" :aria-selected="index === activeIndex" tabindex="-1" @mousedown.prevent @click="choose(user)">
				<MkAvatar :user="user" :class="$style.optionAvatar" imageOnly/>
				<span :class="$style.identity"><MkUserName :user="user"/><MkAcct :user="user" :class="$style.optionAccount"/></span>
			</button>
		</div>
		<div v-if="fetching || failed || !options.length" :class="$style.status" role="status">
			<MkLoading v-if="fetching" inline em/>
			<template v-else-if="failed">{{ i18n.ts.error }} <button type="button" class="_textButton" @click="input?.focus(); retry()">{{ i18n.ts.retry }}</button></template>
			<template v-else>{{ i18n.ts.noUsers }}</template>
		</div>
		<button v-if="nextOffset != null && !fetching && !failed" type="button" class="_textButton" :class="$style.status" @click="input?.focus(); loadMore()">{{ i18n.ts.loadMore }}</button>
	</div>
</div>
</template>

<script lang="ts" setup>
import { computed, ref, shallowRef, useId, useTemplateRef, watch } from 'vue';
import { acct } from 'misskey-js';
import type { entities } from 'misskey-js';
import { useUserSearch } from '@/composables/use-user-search.js';
import { $i } from '@/i.js';
import { i18n } from '@/i18n.js';
import { instance } from '@/instance.js';
import { getRecentUsers, rememberUser } from '@/utility/user-suggestions.js';

const recipients = defineModel<entities.UserLite[]>({ required: true });
const props = defineProps<{ readOnly?: boolean; disabled?: boolean }>();
const editable = computed(() => !props.disabled && !props.readOnly);
const input = useTemplateRef('input');
const listId = useId();
const open = ref(false);
const composing = ref(false);
const query = ref('');
const account = computed(() => acct.parse(query.value.trim()));
const hasQuery = computed(() => Boolean(account.value.username || account.value.host));
const localOnly = computed(() => instance.federation === 'none');
const browsing = computed(() => open.value && editable.value && !composing.value);
const { items, fetching, failed, nextOffset, retry, loadMore } = useUserSearch(
	computed(() => account.value.username),
	computed(() => account.value.host ?? (localOnly.value ? '.' : undefined)),
	computed(() => browsing.value && hasQuery.value),
);
const recentUsers = shallowRef<entities.UserLite[]>([]);
const options = computed(() => {
	const excluded = new Set(recipients.value.map(user => user.id));
	return (hasQuery.value ? items.value : recentUsers.value).filter(user => user.id !== $i?.id && !excluded.has(user.id) && (!localOnly.value || user.host == null));
});
const expanded = computed(() => browsing.value && (hasQuery.value || options.value.length > 0));
const activeId = ref<string>();
const activeIndex = computed(() => options.value.findIndex(user => user.id === activeId.value));

watch(() => browsing.value && !hasQuery.value, (showRecent, _, onCleanup) => {
	if (!showRecent) return;
	const controller = new AbortController();
	onCleanup(() => controller.abort());
	void getRecentUsers(controller.signal).then(users => {
		if (!controller.signal.aborted) recentUsers.value = users;
	}).catch(() => {});
});
watch(query, () => { activeId.value = undefined; });
watch(editable, enabled => { if (!enabled) dismiss(); });

function dismiss() {
	open.value = false;
	query.value = '';
	activeId.value = undefined;
}

function onFocusOut(event: FocusEvent) {
	if (!(event.relatedTarget instanceof Node) || !(event.currentTarget as HTMLElement).contains(event.relatedTarget)) dismiss();
}

function choose(user: entities.UserLite) {
	if (!expanded.value || !options.value.some(option => option.id === user.id)) return;
	recipients.value = [...recipients.value, user];
	rememberUser(user.id);
	input.value?.focus({ preventScroll: true });
	dismiss();
}

function remove(id: string) {
	if (!editable.value) return;
	recipients.value = recipients.value.filter(user => user.id !== id);
	input.value?.focus({ preventScroll: true });
	dismiss();
}

function onKeydown(event: KeyboardEvent) {
	if (!editable.value || event.isComposing || composing.value || event.keyCode === 229) return;
	if (event.key === 'Escape' && expanded.value) {
		event.preventDefault();
		event.stopPropagation();
		input.value?.focus({ preventScroll: true });
		dismiss();
	} else if (event.target === input.value && (event.key === 'ArrowDown' || event.key === 'ArrowUp')) {
		event.preventDefault();
		open.value = true;
		const count = options.value.length;
		if (!count) return;
		const index = event.key === 'ArrowDown' ? (activeIndex.value + 1) % count : (activeIndex.value <= 0 ? count : activeIndex.value) - 1;
		activeId.value = options.value[index].id;
		window.document.getElementById(`${listId}-${index}`)?.scrollIntoView({ block: 'nearest' });
	} else if (event.target === input.value && event.key === 'Enter') {
		event.preventDefault();
		const user = options.value[activeIndex.value] ?? (hasQuery.value && options.value.length === 1 ? options.value[0] : undefined);
		if (user) choose(user);
	}
}
</script>

<style lang="scss" module>
@use '@/styles/search.scss' as search;

.root { min-width: 0; margin-bottom: var(--MI-postForm-gap, 8px); font-size: .9em; }
.field { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; min-width: 0; }
.chip {
	display: inline-flex;
	align-items: center;
	gap: var(--MI-userIdentityGap, 4px);
	box-sizing: border-box;
	max-width: 100%;
	min-width: 0;
	min-height: 30px;
	padding: 2px 6px;
	border: 1px solid color-mix(in srgb, var(--MI_THEME-fg) 12%, transparent);
	border-radius: 999px;
	background: color-mix(in srgb, var(--MI_THEME-fg) 3%, transparent);
	color: var(--MI_THEME-fg);
}
.avatar, .optionAvatar { flex: none; width: 22px; height: 22px; }
.account { min-width: 0; overflow-wrap: anywhere; }
.remove { @include search.clear; width: 24px; height: 24px; margin-inline-end: -3px; }
.search {
	display: flex;
	align-items: center;
	gap: var(--MI-iconTextGap, 6px);
	flex: 1 1 9em;
	box-sizing: border-box;
	min-width: 0;
	min-height: 34px;
	padding-inline: 6px;
	border-radius: calc(var(--MI-radius) / 2);
	color: var(--MI_THEME-fgTransparentWeak);
	cursor: text;
	&:focus-within { outline: 2px solid var(--MI_THEME-focus); outline-offset: -2px; }
	input { @include search.input; }
}
.suggestions { max-height: min(12rem, 28dvh); margin-top: 4px; overflow-y: auto; overscroll-behavior: contain; border-block-start: var(--MI-divider); }
.option {
	display: flex;
	align-items: center;
	gap: 8px;
	width: 100%;
	min-height: 44px;
	padding: 4px 8px;
	border-radius: calc(var(--MI-radius) / 2);
	text-align: start;
	&:hover, &[aria-selected='true'] { background: var(--MI_THEME-accentedBg); }
}
.optionAvatar { width: 30px; height: 30px; }
.identity { display: grid; min-width: 0; }
.optionAccount { color: var(--MI_THEME-fgTransparentWeak); font-size: .9em; overflow-wrap: anywhere; }
.status { padding: 6px 8px; font-size: .9em; }
@media (pointer: coarse) {
	.search, .remove { min-height: var(--MI-mobileTouchTarget); }
	.remove { width: var(--MI-mobileTouchTarget); }
}
</style>

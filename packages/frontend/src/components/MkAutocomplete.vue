<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<div ref="rootEl" :class="$style.root" class="_popup _shadow" :style="{ zIndex }" @contextmenu.prevent="() => {}">
	<ol v-if="type === 'user' && users.length > 0" :id="listId" ref="suggests" :class="$style.list" role="listbox" :aria-label="i18n.ts.searchUser" :aria-busy="userSearch.fetching.value" @scroll.passive="onUserScroll">
		<li v-for="(user, index) in users" :id="`${listId}-${index}`" :key="user.id" tabindex="-1" role="option" :aria-selected="select === index" :class="$style.item" @click="complete(type, user)" @keydown="onKeydown">
			<img :class="$style.avatar" :src="getUserAvatar(user).avatarUrl" alt=""/>
			<span :class="$style.userName">
				<MkUserName :key="user.id" :user="user"/>
			</span>
			<span>@{{ acct(user) }}</span>
		</li>
	</ol>
	<ol v-else-if="type === 'hashtag' && hashtags.length > 0" ref="suggests" :class="$style.list">
		<li v-for="hashtag in hashtags" tabindex="-1" :class="$style.item" @click="complete(type, hashtag)" @keydown="onKeydown">
			<span class="name">{{ hashtag }}</span>
		</li>
	</ol>
	<ol v-else-if="type === 'emoji' || type === 'emojiComplete' && emojis.length > 0" ref="suggests" :class="$style.list">
		<li v-for="emoji in emojis" :key="emoji.emoji" :class="$style.item" tabindex="-1" @click="complete(type, emoji.emoji)" @keydown="onKeydown">
			<MkCustomEmoji v-if="'isCustomEmoji' in emoji && emoji.isCustomEmoji" :name="emoji.emoji" :class="$style.emoji" :fallbackToImage="true"/>
			<MkEmoji v-else :emoji="emoji.emoji" :class="$style.emoji"/>
			<span v-if="q != null && typeof q === 'string'" :class="$style.emojiName" v-html="sanitizeHtml(emoji.name.replace(q, `<b>${q}</b>`))"></span>
			<span v-else v-text="emoji.name"></span>
			<span v-if="emoji.aliasOf" :class="$style.emojiAlias">({{ emoji.aliasOf }})</span>
		</li>
	</ol>
	<ol v-else-if="type === 'mfmTag' && mfmTags.length > 0" ref="suggests" :class="$style.list">
		<li v-for="tag in mfmTags" tabindex="-1" :class="$style.item" @click="complete(type, tag)" @keydown="onKeydown">
			<span>{{ mfmFunctionLabel(tag) }}</span>
		</li>
	</ol>
	<ol v-else-if="type === 'mfmParam' && mfmParams.length > 0" ref="suggests" :class="$style.list">
		<li v-for="param in mfmParams" tabindex="-1" :class="$style.item" @click="completeMfmParam(param)" @keydown="onKeydown">
			<span>{{ mfmParameterLabel(param) }}</span>
		</li>
	</ol>
	<div v-if="type === 'user' && (userQuery || userHost) || type === 'hashtag' && q" ref="statusEl" :class="$style.state" role="status" aria-live="polite">
		<MkLoading v-if="type === 'user' ? userSearch.fetching.value : fetching" inline em/>
		<template v-else-if="type === 'user' ? userSearch.failed.value : searchFailed">
			{{ i18n.ts.error }} <button type="button" class="_textButton" @click="type === 'user' ? userSearch.retry() : exec()">{{ i18n.ts.retry }}</button>
		</template>
		<button v-else-if="type === 'user' && userSearch.nextOffset.value != null" type="button" class="_textButton" @click="userSearch.loadMore()">{{ i18n.ts.loadMore }}</button>
		<template v-else-if="type === 'user' ? users.length === 0 : hashtags.length === 0">{{ type === 'user' ? i18n.ts.noUsers : i18n.ts.notFound }}</template>
	</div>
</div>
</template>

<script lang="ts">
import { markRaw, ref, useTemplateRef, useId, computed, onUpdated, onMounted, onBeforeUnmount, watch } from 'vue';
import * as Misskey from 'misskey-js';
import sanitizeHtml from 'sanitize-html';
import { emojilist, getEmojiName } from '@@/js/emojilist.js';
import { MFM_TAGS, MFM_PARAMS } from '@@/js/const.js';
import type { EmojiDef } from '@/utility/search-emoji.js';
import { elementContains } from '@/utility/element-contains.js';
import { acct } from '@@/js/user.js';
import * as os from '@/os.js';
import { misskeyApi } from '@/utility/misskey-api.js';
import { store } from '@/store.js';
import { miLocalStorage } from '@/local-storage.js';
import { customEmojis } from '@/custom-emojis.js';
import { searchEmoji, searchEmojiExact } from '@/utility/search-emoji.js';
import { getUserAvatar } from '@/utility/get-user-avatar.js';
import { i18n } from '@/i18n.js';
import { $i } from '@/i.js';
import { createSearchCache } from '@/utility/search-cache.js';
import { useUserSearch } from '@/composables/use-user-search.js';
import { REMOTE_SEARCH_DELAY } from '@/composables/use-search-query.js';

export const hashtagSearchCache = createSearchCache<string[]>();

export type CompleteInfo = {
	user: {
		payload: Misskey.entities.User;
		query: string | null;
	},
	hashtag: {
		payload: string;
		query: string;
	},
	// `:emo` -> `:emoji:` or some unicode emoji
	emoji: {
		payload: string;
		query: string;
	},
	// like emoji but for `:emoji:` -> unicode emoji
	emojiComplete: {
		payload: string;
		query: string;
	},
	mfmTag: {
		payload: string;
		query: string;
	},
	mfmParam: {
		payload: string;
		query: {
			tag: string;
			params: string[];
		};
	},
};

const lib = emojilist.filter(x => x.category !== 'flags');

const unicodeEmojiDB = computed(() => {
	//#region Unicode Emoji
	const unicodeEmojiDB: EmojiDef[] = lib.map(x => ({
		emoji: x.char,
		name: x.name,
	}));

	for (const index of Object.values(store.s.additionalUnicodeEmojiIndexes)) {
		for (const [emoji, keywords] of Object.entries(index)) {
			for (const k of keywords) {
				unicodeEmojiDB.push({
					emoji: emoji,
					name: k,
					aliasOf: getEmojiName(emoji),
				});
			}
		}
	}

	unicodeEmojiDB.sort((a, b) => a.name.length - b.name.length);

	return unicodeEmojiDB;
});

const emojiDb = computed(() => {
	//#region Unicode Emoji
	//#endregion

	//#region Custom Emoji
	const customEmojiDB: EmojiDef[] = [];

	for (const x of customEmojis.value) {
		customEmojiDB.push({
			name: x.name,
			emoji: `:${x.name}:`,
			isCustomEmoji: true,
		});

		if (x.aliases) {
			for (const alias of x.aliases) {
				customEmojiDB.push({
					name: alias,
					aliasOf: x.name,
					emoji: `:${x.name}:`,
					isCustomEmoji: true,
				});
			}
		}
	}

	customEmojiDB.sort((a, b) => a.name.length - b.name.length);
	//#endregion

	return markRaw([...customEmojiDB, ...unicodeEmojiDB.value]);
});

export default {
	emojiDb,
	emojilist,
};
</script>

<script lang="ts" setup generic="T extends keyof CompleteInfo">
function mfmFunctionLabel(tag: string): string {
	return `${tag} (${i18n.ts._mfm._functions[tag as keyof typeof i18n.ts._mfm._functions]})`;
}

function mfmParameterLabel(param: string): string {
	const name = param.replace(/=$/, '') as keyof typeof i18n.ts._mfm._parameters;
	return `${param} (${i18n.ts._mfm._parameters[name]})`;
}

type PropsType<T extends keyof CompleteInfo> = {
	type: T;
	q: CompleteInfo[T]['query'];
	// なぜかわからないけど HTMLTextAreaElement | HTMLInputElement だと addEventListener/removeEventListenerがエラー
	textarea: (HTMLTextAreaElement | HTMLInputElement) & HTMLElement;
	close: () => void;
	x: number;
	y: number;
};
//const props = defineProps<PropsType<keyof CompleteInfo>>();
// ↑と同じだけど↓にしないとdiscriminated unionにならない。
// https://www.typescriptlang.org/docs/handbook/typescript-in-5-minutes-func.html#discriminated-unions
const props = defineProps<PropsType<'user'> | PropsType<'hashtag'> | PropsType<'emoji'> | PropsType<'emojiComplete'> | PropsType<'mfmTag'> | PropsType<'mfmParam'>>();

const emit = defineEmits<{
	<T extends keyof CompleteInfo>(event: 'done', value: { type: T; value: CompleteInfo[T]['payload'] }): void;
	(event: 'closed'): void;
}>();

const suggests = ref<Element>();
const rootEl = useTemplateRef('rootEl');
const statusEl = useTemplateRef('statusEl');
const listId = `mention-${useId()}`;
const inputAttributes = ['aria-controls', 'aria-autocomplete', 'aria-activedescendant', 'aria-haspopup'];
const originalInputAttributes = new Map(inputAttributes.map(name => [name, props.textarea.getAttribute(name)]));

const fetching = ref(true);
const searchFailed = ref(false);
const userQuery = computed(() => props.type === 'user' ? (props.q ?? '').split('@')[0] : '');
const userHost = computed(() => props.type === 'user' ? (props.q ?? '').split('@')[1] : undefined);
const userSearch = useUserSearch(userQuery, userHost, computed(() => props.type === 'user'));
const users = userSearch.items;
const hashtags = ref<string[]>([]);
const emojis = ref<EmojiDef[]>([]);
const items = ref<Element[] | HTMLCollection>([]);
const mfmTags = ref<string[]>([]);
const mfmParams = ref<string[]>([]);
const select = ref(-1);
const zIndex = os.claimZIndex('high');
let searchTimer: number | undefined;
let searchController: AbortController | null = null;

function cancelSearch() {
	window.clearTimeout(searchTimer);
	searchTimer = undefined;
	searchController?.abort();
	searchController = null;
}

function searchRemote<Result>(request: (signal: AbortSignal) => Promise<Result>, apply: (result: Result) => void) {
	const controller = new AbortController();
	searchController = controller;
	fetching.value = true;
	searchFailed.value = false;
	searchTimer = window.setTimeout(() => {
		searchTimer = undefined;
		void request(controller.signal).then(result => {
			if (controller.signal.aborted) return;
			apply(result);
		}).catch(() => {
			if (!controller.signal.aborted) searchFailed.value = true;
		}).finally(() => {
			if (searchController === controller) {
				searchController = null;
				fetching.value = false;
			}
		});
	}, REMOTE_SEARCH_DELAY);
}

function completeMfmParam(param: string) {
	if (props.type !== 'mfmParam') throw new Error('Invalid type');
	complete('mfmParam', props.q.params.toSpliced(-1, 1, param).join(','));
}

function complete<T extends keyof CompleteInfo>(type: T, value: CompleteInfo[T]['payload']) {
	emit('done', { type, value });
	emit('closed');
	if (type === 'emoji' || type === 'emojiComplete') {
		let recents = store.s.recentlyUsedEmojis;
		recents = recents.filter((emoji) => emoji !== value);
		recents.unshift(value as string);
		store.set('recentlyUsedEmojis', recents.splice(0, 32));
	}
}

function setPosition() {
	if (!rootEl.value) return;

	const width = rootEl.value.offsetWidth;
	const statusHeight = statusEl.value?.offsetHeight ?? 0;
	const height = Math.min(suggests.value?.scrollHeight || rootEl.value.offsetHeight - statusHeight, 198) + statusHeight;

	let left = props.x;
	if (left + width > window.innerWidth) left = window.innerWidth - width;
	if (left < 0) left = 0;
	rootEl.value.style.left = `${left}px`;

	const marginTop = Number.parseFloat(window.getComputedStyle(rootEl.value).fontSize) + 8;
	const spaceAbove = Math.max(0, props.y);
	const spaceBelow = Math.max(0, window.innerHeight - props.y - marginTop);
	const opensAbove = height > spaceBelow && spaceAbove > spaceBelow;
	const availableHeight = opensAbove ? spaceAbove : spaceBelow;
	rootEl.value.style.setProperty('--MI-autocomplete-max-height', `${Math.max(0, Math.min(198, availableHeight - statusHeight))}px`);
	rootEl.value.style.maxHeight = `${availableHeight}px`;
	if (opensAbove) {
		rootEl.value.style.top = (props.y - Math.min(height, availableHeight)) + 'px';
		rootEl.value.style.marginTop = '0';
	} else {
		rootEl.value.style.top = props.y + 'px';
		rootEl.value.style.marginTop = 'calc(1em + 8px)';
	}
}

function exec() {
	cancelSearch();
	searchFailed.value = false;
	select.value = -1;
	if (suggests.value) {
		for (const el of Array.from(items.value)) {
			el.removeAttribute('data-selected');
		}
	}
	if (props.type === 'user') {
		fetching.value = false;
	} else if (props.type === 'hashtag') {
		if (!props.q || props.q === '') {
			hashtags.value = JSON.parse(miLocalStorage.getItem('hashtags') ?? '[]');
			fetching.value = false;
		} else {
			hashtags.value = [];
			const cacheKey = JSON.stringify([$i?.id ?? null, props.q.trim().toLowerCase()]);
			const cache = hashtagSearchCache.get(cacheKey);
			if (cache) {
				hashtags.value = cache;
				fetching.value = false;
			} else {
				const query = props.q;
				searchRemote(signal => hashtagSearchCache.fetch(cacheKey, requestSignal => misskeyApi('hashtags/search', {
					query,
					limit: 30,
				}, undefined, requestSignal), signal), searchedHashtags => {
					hashtags.value = searchedHashtags;
				});
			}
		}
	} else if (props.type === 'emoji') {
		if (!props.q || props.q === '') {
			// 最近使った絵文字をサジェスト
			emojis.value = store.s.recentlyUsedEmojis.map(emoji => emojiDb.value.find(dbEmoji => dbEmoji.emoji === emoji)).filter(x => x) as EmojiDef[];
			return;
		}

		emojis.value = searchEmoji(props.q, emojiDb.value);
	} else if (props.type === 'emojiComplete') {
		emojis.value = searchEmojiExact(props.q, unicodeEmojiDB.value);
	} else if (props.type === 'mfmTag') {
		if (!props.q || props.q === '') {
			mfmTags.value = MFM_TAGS;
			return;
		}

		mfmTags.value = MFM_TAGS.filter(tag => tag.startsWith(props.q ?? ''));
	} else if (props.type === 'mfmParam') {
		const params = MFM_PARAMS[props.q.tag] ?? [];
		mfmParams.value = params.filter(param => param.startsWith(props.q.params.at(-1) ?? ''));
	}
}

function onMousedown(event: MouseEvent) {
	if (!elementContains(rootEl.value, event.target as Element) && (rootEl.value !== event.target)) props.close();
}

function onKeydown(event: KeyboardEvent) {
	if (event.isComposing || event.key === 'Process' || event.keyCode === 229) return;
	const cancel = () => {
		event.preventDefault();
		event.stopPropagation();
	};

	switch (event.key) {
		case 'Enter':
			if (select.value !== -1) {
				cancel();
				(items.value[select.value] as any).click();
			} else {
				props.close();
			}
			break;

		case 'Escape':
			cancel();
			props.close();
			break;

		case 'ArrowUp':
			if (select.value !== -1) {
				cancel();
				selectPrev();
			} else {
				props.close();
			}
			break;

		case 'ArrowDown':
			cancel();
			selectNext();
			break;

		case 'Tab':
			if (event.shiftKey) {
				if (select.value !== -1) {
					cancel();
					selectPrev();
				} else {
					props.close();
				}
			} else {
				cancel();
				selectNext();
			}
			break;

		default:
			event.stopPropagation();
			props.textarea.focus();
	}
}

function selectNext() {
	if (props.type === 'user' && select.value === items.value.length - 1 && userSearch.nextOffset.value != null) {
		userSearch.loadMore();
		return;
	}
	if (++select.value >= items.value.length) select.value = 0;
	if (items.value.length === 0) select.value = -1;
	applySelect();
}

function selectPrev() {
	if (--select.value < 0) select.value = items.value.length - 1;
	applySelect();
}

function applySelect(focus = true) {
	for (const el of Array.from(items.value)) {
		el.removeAttribute('data-selected');
	}

	if (select.value !== -1) {
		items.value[select.value].setAttribute('data-selected', 'true');
		if (props.type === 'user') props.textarea.setAttribute('aria-activedescendant', items.value[select.value].id);
		if (focus) (items.value[select.value] as HTMLElement).focus();
	} else if (props.type === 'user') {
		props.textarea.removeAttribute('aria-activedescendant');
	}
}

onUpdated(() => {
	setPosition();
	items.value = suggests.value?.children ?? [];
	if (props.type === 'user') {
		if (users.value.length) props.textarea.setAttribute('aria-controls', listId);
		else props.textarea.removeAttribute('aria-controls');
	}
});

watch(() => [props.type, props.q], exec);

watch(users, (current, previous) => {
	if (props.type !== 'user') return;
	items.value = suggests.value?.children ?? [];
	const appended = previous.length > 0 && current.length > previous.length && current[0].id === previous[0].id;
	select.value = current.length > 0 ? appended && select.value >= 0 ? select.value : 0 : -1;
	// Keep typing in the input while Enter accepts the first mention suggestion.
	applySelect(false);
}, { flush: 'post' });

function onUserScroll(event: Event) {
	const list = event.target as HTMLElement;
	if (list.scrollTop > 0 && list.scrollHeight - list.clientHeight - list.scrollTop < 24) userSearch.loadMore();
}

onMounted(() => {
	setPosition();
	window.addEventListener('resize', setPosition);

	props.textarea.addEventListener('keydown', onKeydown);

	window.document.body.addEventListener('mousedown', onMousedown);

	exec();
	if (props.type === 'user') {
		props.textarea.setAttribute('aria-autocomplete', 'list');
		props.textarea.setAttribute('aria-haspopup', 'listbox');
		if (users.value.length) props.textarea.setAttribute('aria-controls', listId);
	}
	if (props.type === 'user' && users.value.length > 0) {
		items.value = suggests.value?.children ?? [];
		select.value = 0;
		applySelect(false);
	}
});

onBeforeUnmount(() => {
	cancelSearch();
	window.removeEventListener('resize', setPosition);
	props.textarea.removeEventListener('keydown', onKeydown);

	window.document.body.removeEventListener('mousedown', onMousedown);
	if (props.type === 'user') {
		for (const [name, value] of originalInputAttributes) {
			if (value == null) props.textarea.removeAttribute(name);
			else props.textarea.setAttribute(name, value);
		}
	}
});
</script>

<style lang="scss" module>
@use '../styles/search.scss' as search;

.state {
	@include search.previewState;
	min-height: 0;
	padding: 8px 12px;
	&:empty { display: none; }
}
.root {
	position: fixed;
	max-width: 100%;
	margin-top: calc(1em + 8px);
	overflow: auto;
	transition: top 0.1s ease, left 0.1s ease;
}

.list {
	display: block;
	box-sizing: border-box;
	margin: 0;
	padding: 4px 0;
	max-height: var(--MI-autocomplete-max-height, 198px);
	max-width: 500px;
	overflow: auto;
	list-style: none;
}

.item {
	display: flex;
	align-items: center;
	padding: 4px 12px;
	white-space: nowrap;
	overflow: clip;
	font-size: 0.9em;
	cursor: default;
	user-select: none;
	overflow: hidden;
	text-overflow: ellipsis;

	&:hover {
		background: light-dark(rgba(0, 0, 0, 0.05), rgba(255, 255, 255, 0.05));
	}

	&[data-selected='true'] {
		background: var(--MI_THEME-accent);
		color: var(--MI_THEME-fgOnAccent) !important;
	}

	&:active {
		background: hsl(from var(--MI_THEME-accent) h s calc(l - 10));
		color: var(--MI_THEME-fgOnAccent) !important;
	}
}

.avatar {
	min-width: 28px;
	min-height: 28px;
	max-width: 28px;
	max-height: 28px;
	margin: 0 8px 0 0;
	border-radius: 100%;
	object-fit: cover;
}

.userName {
	margin: 0 8px 0 0;
}

.emoji {
	flex-shrink: 0 !important;
	display: flex !important;
	margin: 0 4px 0 0 !important;
	height: 24px !important;
	width: 24px !important;
	justify-content: center !important;
	align-items: center !important;
	font-size: 20px !important;
	pointer-events: none !important;
}

.emojiImg {
	height: 24px;
	width: 24px;
	object-fit: scale-down;
}

.emojiName {
	flex-shrink: 1;
}

.emojiAlias {
	flex-shrink: 9999999;
	margin: 0 0 0 8px;
}
</style>

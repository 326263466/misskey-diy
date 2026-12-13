/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { shallowReactive, shallowRef, computed, markRaw, watch } from 'vue';
import type { EmojiSimple } from 'misskey-js/entities.js';
import { misskeyApi, misskeyApiGet } from '@/utility/misskey-api.js';
import { get, set } from '@/utility/idb-proxy.js';

const storageCache = await get('emojis');
export const customEmojis = shallowRef<EmojiSimple[]>(Array.isArray(storageCache) ? storageCache : []);
export const customEmojiCategories = computed<[ ...string[], null ]>(() => {
	const categories = new Set<string>();
	for (const emoji of customEmojis.value) {
		if (emoji.category && emoji.category !== 'null') {
			categories.add(emoji.category);
		}
	}
	return markRaw([...Array.from(categories), null]);
});

export const customEmojisMap = shallowReactive(new Map<string, EmojiSimple>());
watch(customEmojis, emojis => {
	customEmojisMap.clear();
	for (const emoji of emojis) {
		customEmojisMap.set(emoji.name, emoji);
	}
}, { immediate: true });

type EmojiChange = (current: EmojiSimple[]) => EmojiSimple[];
let pendingChanges: EmojiChange[] | null = null;

function saveEmojis(emojis: EmojiSimple[]) {
	customEmojis.value = emojis;
	void set('emojis', emojis);
}

function applyChange(change: EmojiChange) {
	pendingChanges?.push(change);
	saveEmojis(change(customEmojis.value));
}

export function addCustomEmoji(emoji: EmojiSimple) {
	applyChange(current => [emoji, ...current.filter(item => item.name !== emoji.name)]);
}

export function updateCustomEmojis(emojis: EmojiSimple[]) {
	applyChange(current => {
		const byName = new Map(current.map(item => [item.name, item]));
		for (const emoji of emojis) byName.set(emoji.name, emoji);
		return [...byName.values()];
	});
}

export function removeCustomEmojis(emojis: EmojiSimple[]) {
	const names = new Set(emojis.map(emoji => emoji.name));
	applyChange(current => current.filter(item => !names.has(item.name)));
}

export async function fetchCustomEmojis(force = false) {
	const now = Date.now();
	const changes: EmojiChange[] = [];
	pendingChanges = changes;
	try {
		const lastFetchedAt = force ? null : await get('lastEmojisFetchedAt');
		if (lastFetchedAt && (now - lastFetchedAt) < 1000 * 60 * 60) return;
		const { emojis } = force ? await misskeyApi('emojis', {}) : await misskeyApiGet('emojis', {});
		if (pendingChanges !== changes) return;
		saveEmojis(changes.reduce((current, change) => change(current), emojis));
		void set('lastEmojisFetchedAt', now);
	} finally {
		if (pendingChanges === changes) pendingChanges = null;
	}
}

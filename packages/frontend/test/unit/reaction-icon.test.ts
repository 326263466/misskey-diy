/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { afterEach, expect, test, vi } from 'vitest';
import { cleanup, render } from '@testing-library/vue';
import { nextTick } from 'vue';
import MkReactionIcon from '@/components/MkReactionIcon.vue';
import MkEmoji from '@/components/global/MkEmoji.vue';
import MkCustomEmoji from '@/components/global/MkCustomEmoji.vue';
import { addCustomEmoji, customEmojis, customEmojisMap, fetchCustomEmojis, removeCustomEmojis, updateCustomEmojis } from '@/custom-emojis.js';
import { prefer } from '@/preferences.js';
import { set } from '@/utility/idb-proxy.js';

const getEmojis = vi.hoisted(() => vi.fn());
vi.mock('@/preferences.js', async () => {
	const { reactive, ref } = await import('vue');
	return { prefer: { s: reactive({ emojiStyle: 'twemoji' }), r: { mutingEmojis: ref([]) } } };
});
vi.mock('@/utility/idb-proxy.js', () => ({ get: vi.fn(), set: vi.fn() }));
vi.mock('@/utility/misskey-api.js', () => ({ misskeyApiGet: getEmojis }));
vi.mock('@/utility/media-proxy.js', () => ({ getProxiedImageUrl: (url: string) => url }));
vi.mock('@/composables/use-tooltip.js', () => ({ useTooltip: vi.fn() }));
vi.mock('@/os.js', () => ({ popup: vi.fn() }));

afterEach(() => {
	cleanup();
	customEmojis.value = [];
	vi.clearAllMocks();
});

test('updates emoji style without remounting', async () => {
	const view = render(MkReactionIcon, { props: { reaction: '😀' }, global: { components: { MkEmoji, MkCustomEmoji } } });
	for (const [style, src] of [['twemoji', '/twemoji/1f600.svg'], ['fluentEmoji', '/fluent-emoji/1f600.png']] as const) {
		prefer.s.emojiStyle = style;
		await nextTick();
		expect(view.container.querySelector('img')?.getAttribute('src')).toBe(src);
	}
	prefer.s.emojiStyle = 'native';
	await nextTick();
	expect(view.container.querySelector('img')).toBeNull();
	expect(view.container.textContent).toContain('😀');
});

test('updates an already rendered custom reaction after the initial fetch and later changes', async () => {
	const emoji = { name: 'cat', url: '/cat.png', aliases: [], category: null };
	getEmojis.mockResolvedValueOnce({ emojis: [emoji] });
	const view = render(MkReactionIcon, { props: { reaction: ':cat:' }, global: { components: { MkEmoji, MkCustomEmoji } } });
	const imageSource = () => view.getByAltText(':cat:').getAttribute('src');
	expect(imageSource()).toMatch(/\/dummy\.png$/);
	await fetchCustomEmojis();
	await nextTick();
	expect(imageSource()).toBe(emoji.url);
	updateCustomEmojis([{ ...emoji, url: '/new-cat.png' }]);
	await nextTick();
	expect(imageSource()).toBe('/new-cat.png');
	removeCustomEmojis([emoji]);
	await nextTick();
	expect(imageSource()).toMatch(/\/dummy\.png$/);
});

test('merges stream changes into the initial snapshot without duplicates or resurrecting deleted emoji', async () => {
	const cat = { name: 'cat', url: '/cat.png', aliases: [], category: null };
	const dog = { ...cat, name: 'dog', url: '/dog.png' };
	const bird = { ...cat, name: 'bird', url: '/bird.png' };
	const fish = { ...cat, name: 'fish', url: '/fish.png' };
	const snapshot = Promise.withResolvers<{ emojis: typeof cat[] }>();
	getEmojis.mockReturnValueOnce(snapshot.promise);
	const loading = fetchCustomEmojis();
	await Promise.resolve();
	expect(getEmojis).toHaveBeenCalledOnce();
	removeCustomEmojis([dog]);
	updateCustomEmojis([{ ...cat, url: '/new-cat.png' }]);
	addCustomEmoji(bird);
	addCustomEmoji(bird);
	expect(customEmojis.value.filter(emoji => emoji.name === bird.name)).toHaveLength(1);
	snapshot.resolve({ emojis: [cat, dog, bird, fish] });
	await loading;
	await nextTick();
	expect(customEmojis.value).toEqual([bird, { ...cat, url: '/new-cat.png' }, fish]);
	expect(customEmojisMap.get('cat')?.url).toBe('/new-cat.png');
	expect(customEmojisMap.has('dog')).toBe(false);
	expect(vi.mocked(set).mock.calls.filter(([key]) => key === 'emojis').at(-1)?.[1]).toEqual(customEmojis.value);
});

test('discards pending stream operations when the initial fetch fails', async () => {
	const cat = { name: 'cat', url: '/cat.png', aliases: [], category: null };
	getEmojis.mockRejectedValueOnce(new Error('offline'));
	const loading = fetchCustomEmojis();
	addCustomEmoji(cat);
	await expect(loading).rejects.toThrow('offline');
	expect(customEmojis.value).toEqual([cat]);
	getEmojis.mockResolvedValueOnce({ emojis: [] });
	await fetchCustomEmojis();
	expect(customEmojis.value).toEqual([]);
});

test('does not render arbitrary text as an emoji', () => {
	const view = render(MkReactionIcon, { props: { reaction: 'old text 😀' }, global: { components: { MkEmoji, MkCustomEmoji } } });
	expect(view.container.textContent).toBe('');
	expect(view.container.querySelector('img')).toBeNull();
});

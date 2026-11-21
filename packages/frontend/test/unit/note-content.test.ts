/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { afterEach, describe, expect, test } from 'vitest';
import { cleanup, render } from '@testing-library/vue';
import { defineComponent, nextTick, reactive } from 'vue';
import type * as Misskey from 'misskey-js';
import { useNoteContent } from '@/composables/use-note-content.js';
import { globalEvents } from '@/events.js';

const source = {
	id: 'note', text: 'Original', fileIds: ['old'], files: [{ id: 'old' }],
	tags: ['old'], emojis: {}, reactions: { heart: 7 }, likeCount: 5, repliesCount: 3,
	poll: { choices: [{ text: 'One', votes: 2 }], multiple: false, expiresAt: null },
} as unknown as Misskey.entities.Note;

function mountContent(original = source) {
	let note!: Misskey.entities.Note;
	render(defineComponent({
		setup() { note = useNoteContent(original); return { note }; },
		template: '<p>{{ note.text }} {{ note.files?.map(file => file.id).join(",") }}</p>',
	}));
	return note;
}

describe('edited note content', () => {
	afterEach(cleanup);

	test('updates attachment previews while preserving counters and the published poll', async () => {
		const note = mountContent();
		globalEvents.emit('noteEdited', note.id, { text: 'Updated', fileIds: ['new'], files: [{ id: 'new' }] as Misskey.entities.DriveFile[], tags: ['new'], reactionAcceptance: 'likeOnly' });
		await nextTick();
		expect(note.fileIds).toEqual(['new']);
		expect(note.files?.map(file => file.id)).toEqual(['new']);
		expect(note.poll).toEqual(source.poll);
		expect(note.likeCount).toBe(5);
		expect(note.reactions).toEqual({ heart: 7 });
		expect(source.fileIds).toEqual(['old']);
	});

	test('clears attachments explicitly and preserves them when partial edits omit those fields', () => {
		const note = mountContent();
		globalEvents.emit('noteEdited', note.id, { text: 'Text only edit' });
		expect(note.fileIds).toEqual(['old']);
		globalEvents.emit('noteEdited', note.id, { text: 'Remove media', fileIds: [], files: [] });
		expect(note.files).toEqual([]);
		expect(note.fileIds).toEqual([]);
	});

	test('moves and detaches a channel without losing interaction counts or changing the source', () => {
		const original = { ...source, channelId: 'old', channel: { id: 'old', name: 'Old' }, visibility: 'public', localOnly: true } as Misskey.entities.Note;
		const note = mountContent(original);
		const channel = { id: 'new', name: 'New' } as NonNullable<Misskey.entities.Note['channel']>;
		globalEvents.emit('noteEdited', note.id, { text: source.text, channelId: channel.id, channel, visibility: 'public', localOnly: true });
		expect(note.channelId).toBe('new');
		expect(note.channel).toEqual(channel);
		globalEvents.emit('noteEdited', note.id, { text: 'Text edit', channel: undefined });
		expect(note.channelId).toBe('new');
		expect(note.channel).toEqual(channel);
		globalEvents.emit('noteEdited', note.id, { text: 'Detached', channelId: null, channel: null });
		expect(note.channelId).toBeNull();
		expect(note.channel).toBeNull();
		expect(note.reactions).toEqual(source.reactions);
		expect(note.repliesCount).toBe(source.repliesCount);
		expect(note.likeCount).toBe(source.likeCount);
		expect(original.channelId).toBe('old');
	});

	test('tracks refreshed channel props without letting an unrelated text refresh restore an old channel', async () => {
		const original = reactive({ ...source, channelId: 'old', channel: { id: 'old', name: 'Old' }, localOnly: true }) as Misskey.entities.Note;
		const note = mountContent(original);
		globalEvents.emit('noteEdited', note.id, { text: source.text, channelId: 'new', channel: { id: 'new', name: 'New' } as NonNullable<Misskey.entities.Note['channel']> });
		original.text = 'Text refreshed';
		await nextTick();
		expect(note.channelId).toBe('new');
		original.channelId = null;
		original.channel = null;
		await nextTick();
		expect(note.channelId).toBeNull();
		expect(note.channel).toBeNull();
		expect(note.localOnly).toBe(true);
	});

	test('ignores a late save event for an already deleted note', () => {
		const note = mountContent();
		globalEvents.emit('noteDeleted', note.id);
		globalEvents.emit('noteEdited', note.id, { text: 'Late text', fileIds: ['late'] });
		expect(note.text).toBe(source.text);
		expect(note.fileIds).toEqual(['old']);
	});
});

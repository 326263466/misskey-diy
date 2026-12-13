/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { beforeEach, describe, expect, test, vi } from 'vitest';
import { mock } from 'vitest-mock-extended';
import { In } from 'typeorm';
import { ChannelEntityService } from '@/core/entities/ChannelEntityService.js';
import type { ChannelFavoritesRepository, ChannelFollowingsRepository, ChannelMutingRepository, ChannelsRepository, DriveFilesRepository, MiChannel, MiNote, NotesRepository } from '@/models/_.js';
import type { DriveFileEntityService } from '@/core/entities/DriveFileEntityService.js';
import type { NoteEntityService } from '@/core/entities/NoteEntityService.js';
import type { IdService } from '@/core/IdService.js';
import type { QueryService } from '@/core/QueryService.js';

describe('ChannelEntityService pinned notes', () => {
	const pinIds = Array.from({ length: 50 }, (_, i) => `note${i}`);
	const channel = mock<MiChannel>({ id: 'channel1', listingType: 'free', bannerId: null, lastNotedAt: null, pinnedNoteIds: [...pinIds, 'extra'] });
	const firstNote = mock<MiNote>({ id: pinIds[0], channelId: channel.id });
	const lastNote = mock<MiNote>({ id: pinIds[49], channelId: channel.id });

	let notes: ReturnType<typeof mock<NotesRepository>>;
	let noteEntities: ReturnType<typeof mock<NoteEntityService>>;
	let service: ChannelEntityService;

	beforeEach(() => {
		notes = mock<NotesRepository>();
		notes.findBy.mockResolvedValue([lastNote, firstNote]);
		notes.find.mockResolvedValue([lastNote, firstNote]);

		noteEntities = mock<NoteEntityService>();
		type PackedNote = Awaited<ReturnType<NoteEntityService['packMany']>>[number];
		noteEntities.packMany.mockImplementation(async entries => entries.map(note => mock<PackedNote>({ id: note.id })));

		const channels = mock<ChannelsRepository>();
		channels.find.mockResolvedValue([]);
		const driveFiles = mock<DriveFilesRepository>();
		driveFiles.findBy.mockResolvedValue([]);
		const ids = mock<IdService>();
		ids.parse.mockReturnValue({ date: new Date(0) });

		service = new ChannelEntityService(
			channels, mock<ChannelFollowingsRepository>(), mock<ChannelFavoritesRepository>(),
			mock<ChannelMutingRepository>(), notes, driveFiles, noteEntities, mock<DriveFileEntityService>(), ids, mock<QueryService>(),
		);
		vi.spyOn(service, 'countStats').mockImplementation(async channelIds => new Map(channelIds.map(id => [id, { usersCount: 0, notesCount: 0 }])));
	});

	test('queries and returns only the allowed prefix of stored pins', async () => {
		const result = await service.pack(channel, null, true);

		expect(notes.findBy).toHaveBeenCalledWith({ id: In(pinIds) });
		expect(result.pinnedNoteIds).toEqual(pinIds);
		expect(result.pinnedNotes?.map(note => note.id)).toEqual([firstNote.id, lastNote.id]);
	});

	test('bounds detailed batch loading and keeps the first occurrence of each pin', async () => {
		const otherNote = mock<MiNote>({ id: 'secondChannelNote', channelId: 'channel2' });
		const duplicatePins = mock<MiChannel>({ id: 'channel2', listingType: 'free', bannerId: null, lastNotedAt: null, pinnedNoteIds: [otherNote.id, firstNote.id, otherNote.id] });
		notes.find.mockResolvedValue([lastNote, otherNote, firstNote]);
		const [result, duplicateResult] = await service.packMany([channel, duplicatePins], null, true);

		expect(notes.find).toHaveBeenCalledWith({ where: { id: In([...pinIds, otherNote.id]) } });
		expect(result.pinnedNotes?.map(note => note.id)).toEqual([firstNote.id, lastNote.id]);
		expect(duplicateResult.pinnedNoteIds).toEqual([otherNote.id, firstNote.id]);
		expect(duplicateResult.pinnedNotes?.map(note => note.id)).toEqual([otherNote.id]);
	});

	test('does not load paid channel pins for a guest', async () => {
		const restricted = mock<MiChannel>({ id: 'paid', listingType: 'paid', bannerId: null, lastNotedAt: null, pinnedNoteIds: [firstNote.id] });
		const [packed] = await service.packMany([restricted], null, true);
		expect(packed.pinnedNoteIds).toEqual([]);
		expect(packed.pinnedNotes).toEqual([]);
		expect(notes.find).not.toHaveBeenCalled();
		expect(notes.findBy).not.toHaveBeenCalled();
	});

	test('skips fetching pins for summaries', async () => {
		const result = await service.pack(channel);
		const [batchResult] = await service.packMany([channel]);

		expect(notes.findBy).not.toHaveBeenCalled();
		expect(notes.find).not.toHaveBeenCalled();
		expect(noteEntities.packMany).not.toHaveBeenCalled();
		expect(result.pinnedNoteIds).toEqual(pinIds);
		expect(batchResult.pinnedNoteIds).toEqual(pinIds);
		expect(result.pinnedNotes).toBeUndefined();
		expect(batchResult.pinnedNotes).toBeUndefined();
	});
});

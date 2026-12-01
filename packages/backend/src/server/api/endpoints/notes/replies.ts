/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { Inject, Injectable } from '@nestjs/common';
import type { NotesRepository } from '@/models/_.js';
import { Endpoint } from '@/server/api/endpoint-base.js';
import { QueryService } from '@/core/QueryService.js';
import { NoteEntityService } from '@/core/entities/NoteEntityService.js';
import { DI } from '@/di-symbols.js';
import { paginationParams, paginationResponse } from '@/server/api/pagination-response.js';
import { paginateNoteComments } from '@/server/api/note-comment-pagination.js';

const response = paginationResponse({
	type: 'array',
	optional: false, nullable: false,
	items: { type: 'object', optional: false, nullable: false, ref: 'Note' },
});

export const meta = {
	tags: ['notes'],

	requireCredential: false,

	res: {
		...response,
		properties: {
			...response.properties,
			commentsCount: { type: 'integer', minimum: 0, optional: false, nullable: false, description: 'Total visible reply descendants, including all nested replies.' },
		},
	},
} as const;

export const paramDef = {
	type: 'object',
	properties: {
		noteId: { type: 'string', format: 'misskey:id' },
		...paginationParams,
		sort: { type: 'string', enum: ['newest', 'oldest', 'hot'], default: 'newest', description: 'Hot sorts by likes plus distinct reacting users, then newest first.' },
		recursive: { type: 'boolean', default: false, description: 'Return all visible descendants as one flat page, without traversing invisible parents.' },
		anchorId: { type: 'string', format: 'misskey:id' },
	},
	required: ['noteId'],
} as const;

@Injectable()
export default class extends Endpoint<typeof meta, typeof paramDef> { // eslint-disable-line import/no-default-export
	constructor(
		@Inject(DI.notesRepository)
		private notesRepository: NotesRepository,

		private noteEntityService: NoteEntityService,
		private queryService: QueryService,
	) {
		super(meta, paramDef, (ps, me) => paginateNoteComments(this.notesRepository, this.queryService, this.noteEntityService, me, ps));
	}
}

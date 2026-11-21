/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { Injectable } from '@nestjs/common';
import { Endpoint } from '@/server/api/endpoint-base.js';
import { ChatService } from '@/core/ChatService.js';
import { ChatEntityService } from '@/core/entities/ChatEntityService.js';
import { paginationParams, paginationResponse } from '@/server/api/pagination-response.js';
import { paginationControlParams } from '@/server/api/pagination-query.js';

export const meta = {
	tags: ['chat'],

	requireCredential: true,

	kind: 'read:chat',

	res: paginationResponse({
		type: 'array',
		optional: false, nullable: false,
		items: {
			type: 'object',
			optional: false, nullable: false,
			ref: 'ChatRoomInvitation',
		},
	}),

	errors: {
	},
} as const;

export const paramDef = {
	type: 'object',
	properties: {
		...paginationParams,
		...paginationControlParams,
	},
} as const;

@Injectable()
export default class extends Endpoint<typeof meta, typeof paramDef> { // eslint-disable-line import/no-default-export
	constructor(
		private chatEntityService: ChatEntityService,
		private chatService: ChatService,
	) {
		super(meta, paramDef, async (ps, me) => {
			await this.chatService.checkChatAvailability(me.id, 'read');

			const result = await this.chatService.getReceivedRoomInvitationsWithPagination(me.id, ps);
			return { ...result, items: await this.chatEntityService.packRoomInvitations(result.items, me) };
		});
	}
}

/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { Inject, Injectable } from '@nestjs/common';
import { CONTENT_LIMITS } from 'misskey-js';
import { contentTooLongError, isContentTooLong } from '@/misc/content-limits.js';
import { Endpoint } from '@/server/api/endpoint-base.js';
import type { ChannelsRepository } from '@/models/_.js';
import { MiDriveFile } from '@/models/DriveFile.js';
import { MiChannel } from '@/models/Channel.js';
import { getParticipatingChannelIds } from '@/misc/channel-membership.js';
import { channelListingTypes } from '@/models/json-schema/channel.js';
import { ChannelEntityService } from '@/core/entities/ChannelEntityService.js';
import { DI } from '@/di-symbols.js';
import { RoleService } from '@/core/RoleService.js';
import { MAX_CHANNEL_PINNED_NOTES } from '@/const.js';
import { ApiError } from '../../error.js';

export const meta = {
	tags: ['channels'],

	requireCredential: true,

	kind: 'write:channels',

	res: {
		type: 'object',
		optional: false, nullable: false,
		ref: 'Channel',
	},

	errors: {
		priceRequired: { message: 'Set an admission price for a paid channel.', code: 'CHANNEL_PRICE_REQUIRED', id: '72bd4d91-f714-4ec3-8b8c-eae2bd7747e5' },
		contentTooLong: { ...contentTooLongError, id: 'e734f495-c609-49af-af61-57b47a4847a8' },
		noSuchChannel: {
			message: 'No such channel.',
			code: 'NO_SUCH_CHANNEL',
			id: 'f9c5467f-d492-4c3c-9a8d-a70dacc86512',
		},

		accessDenied: {
			message: 'You do not have edit privilege of the channel.',
			code: 'ACCESS_DENIED',
			id: '1fb7cb09-d46a-4fdf-b8df-057788cce513',
		},

		noSuchFile: {
			message: 'No such file.',
			code: 'NO_SUCH_FILE',
			id: 'e86c14a4-0da2-4032-8df3-e737a04c7f3b',
		},
	},
} as const;

export const paramDef = {
	type: 'object',
	properties: {
		channelId: { type: 'string', format: 'misskey:id' },
		listingType: { type: 'string', enum: channelListingTypes },
		admissionPrice: { type: 'integer', minimum: 1, maximum: 1000000, nullable: true },
		name: { type: 'string', minLength: 1, maxLength: 128 },
		description: { type: 'string', nullable: true, maxLength: 2048 },
		bannerId: { type: 'string', format: 'misskey:id', nullable: true },
		isArchived: { type: 'boolean', nullable: true },
		pinnedNoteIds: {
			type: 'array',
			maxItems: MAX_CHANNEL_PINNED_NOTES,
			uniqueItems: true,
			items: {
				type: 'string', format: 'misskey:id',
			},
		},
		color: { type: 'string', minLength: 1, maxLength: 16 },
		isSensitive: { type: 'boolean', nullable: true },
		allowRenoteToExternal: { type: 'boolean', nullable: true },
	},
	required: ['channelId'],
} as const;

@Injectable()
export default class extends Endpoint<typeof meta, typeof paramDef> { // eslint-disable-line import/no-default-export
	constructor(
		@Inject(DI.channelsRepository)
		private channelsRepository: ChannelsRepository,

		private channelEntityService: ChannelEntityService,

		private roleService: RoleService,
	) {
		super(meta, paramDef, async (ps, me) => {
			const moderator = await this.roleService.isModerator(me);
			await this.channelsRepository.manager.transaction(async manager => {
				const channel = await manager.findOne(MiChannel, { where: { id: ps.channelId }, lock: { mode: 'pessimistic_write' } });
				if (!channel) throw new ApiError(meta.errors.noSuchChannel);
				if (channel.userId !== me.id) {
					if (!moderator) throw new ApiError(meta.errors.accessDenied);
					if ((ps.listingType !== undefined && ps.listingType !== channel.listingType) ||
						(ps.admissionPrice !== undefined && ps.admissionPrice !== channel.admissionPrice)) throw new ApiError(meta.errors.accessDenied);
					if (ps.pinnedNoteIds !== undefined && !(await getParticipatingChannelIds(manager, [channel], me.id)).has(channel.id)) {
						throw new ApiError(meta.errors.accessDenied);
					}
				}
				if (isContentTooLong(ps.name, CONTENT_LIMITS.channelName, channel.name) ||
					isContentTooLong(ps.description, CONTENT_LIMITS.channelDescription, channel.description)) throw new ApiError(meta.errors.contentTooLong);
				if (ps.bannerId != null && !await manager.existsBy(MiDriveFile, { id: ps.bannerId, userId: me.id })) throw new ApiError(meta.errors.noSuchFile);

				const listingType = ps.listingType ?? channel.listingType;
				const admissionPrice = listingType === 'paid' ? (ps.admissionPrice === undefined ? channel.admissionPrice : ps.admissionPrice) : null;
				if (listingType === 'paid' && admissionPrice == null && (ps.listingType !== undefined || ps.admissionPrice !== undefined)) throw new ApiError(meta.errors.priceRequired);
				await manager.update(MiChannel, channel.id, {
					listingType, admissionPrice, name: ps.name, description: ps.description, pinnedNoteIds: ps.pinnedNoteIds,
					color: ps.color, bannerId: ps.bannerId, isArchived: ps.isArchived ?? undefined, isSensitive: ps.isSensitive ?? undefined,
					allowRenoteToExternal: ps.allowRenoteToExternal ?? undefined,
				});
			});

			return await this.channelEntityService.pack(ps.channelId, me);
		});
	}
}

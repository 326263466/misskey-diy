/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { Inject, Injectable } from '@nestjs/common';
import { DataSource, IsNull } from 'typeorm';
import { DI } from '@/di-symbols.js';
import { MiChannel } from '@/models/Channel.js';
import { MiChannelMembership } from '@/models/ChannelMembership.js';
import { MiUser } from '@/models/User.js';
import { Endpoint } from '@/server/api/endpoint-base.js';
import { ApiError } from '@/server/api/error.js';

export const meta = {
	tags: ['channels'], requireCredential: true, kind: 'write:channels', prohibitMoved: true,
	limit: { duration: 60000, max: 30 },
	errors: {
		accessDenied: { message: 'Only the owner of an exclusive channel can manage invitations.', code: 'ACCESS_DENIED', kind: 'permission', id: '851ff039-d5f0-4913-8db6-9e59f180be41' },
		noSuchUser: { message: 'Choose an active local user other than the owner.', code: 'NO_SUCH_USER', id: 'a84fdff9-b063-43e3-9d53-30114baace70' },
	},
} as const;

export const paramDef = {
	type: 'object',
	properties: {
		channelId: { type: 'string', format: 'misskey:id' },
		userId: { type: 'string', format: 'misskey:id' },
		revoke: { type: 'boolean', default: false },
	},
	required: ['channelId', 'userId'],
} as const;

@Injectable()
export default class extends Endpoint<typeof meta, typeof paramDef> { // eslint-disable-line import/no-default-export
	constructor(@Inject(DI.db) db: DataSource) {
		super(meta, paramDef, async (ps, me) => {
			await db.transaction(async manager => {
				// Membership writes, purchases and posts all lock the user before the circle.
				const member = ps.revoke ? null : await manager.findOne(MiUser, {
					where: { id: ps.userId, host: IsNull(), isDeleted: false, isSuspended: false, movedToUri: IsNull() },
					select: { id: true }, lock: { mode: 'pessimistic_read' },
				});
				const channel = await manager.findOne(MiChannel, { where: { id: ps.channelId }, lock: { mode: 'pessimistic_write' } });
				if (!channel || channel.userId !== me.id || channel.listingType !== 'exclusive' || (channel.isArchived && !ps.revoke)) throw new ApiError(meta.errors.accessDenied);
				const membership = { channelId: channel.id, userId: ps.userId, listingType: 'exclusive' as const };
				if (ps.revoke) {
					await manager.delete(MiChannelMembership, membership);
					return;
				}
				if (me.id === ps.userId || !member) throw new ApiError(meta.errors.noSuchUser);
				await manager.createQueryBuilder().insert().into(MiChannelMembership).values(membership).orIgnore().execute();
			});
		});
	}
}

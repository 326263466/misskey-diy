/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { Inject, Injectable } from '@nestjs/common';
import { DataSource, In } from 'typeorm';
import { DI } from '@/di-symbols.js';
import { MiChannel } from '@/models/Channel.js';
import { MiChannelMembership } from '@/models/ChannelMembership.js';
import { MiUser } from '@/models/User.js';
import { WalletService } from '@/core/WalletService.js';
import { canTrade } from '@/core/commerce/types.js';
import { Endpoint } from '@/server/api/endpoint-base.js';
import { ApiError } from '@/server/api/error.js';

export const meta = {
	tags: ['channels'], requireCredential: true, secure: true, prohibitMoved: true,
	limit: { duration: 60000, max: 20 },
	res: {
		type: 'object', optional: false, nullable: false,
		properties: {
			purchased: { type: 'boolean', optional: false, nullable: false, description: 'Whether this request charged for a new membership.' },
			amount: { type: 'integer', minimum: 0, optional: false, nullable: false, description: 'Points charged by this request, or zero for an existing membership.' },
			balance: { type: 'number', optional: false, nullable: false, description: 'The buyer wallet balance after this request.' },
		},
	},
	errors: {
		unavailable: { message: 'This channel is unavailable for purchase.', code: 'CHANNEL_PURCHASE_UNAVAILABLE', id: '69e9916e-23ee-4190-90f6-5a457c438f27' },
		priceChanged: { message: 'The admission price has changed.', code: 'CHANNEL_PRICE_CHANGED', id: 'ee2728dc-e49d-446f-b170-38c33e35a19b' },
		insufficientPoints: { message: 'Not enough points.', code: 'INSUFFICIENT_POINTS', id: '78b6840d-e7f7-4a8b-9940-dfba09760bbf' },
		balanceLimit: { message: 'The recipient balance would exceed the limit.', code: 'BALANCE_LIMIT_EXCEEDED', id: '8cadc5a4-85ae-41d2-a50e-61c521905965' },
	},
} as const;

export const paramDef = {
	type: 'object',
	properties: {
		channelId: { type: 'string', format: 'misskey:id' },
		expectedPrice: { type: 'integer', minimum: 1, maximum: 1000000 },
	},
	required: ['channelId', 'expectedPrice'],
} as const;

@Injectable()
export default class extends Endpoint<typeof meta, typeof paramDef> { // eslint-disable-line import/no-default-export
	constructor(@Inject(DI.db) db: DataSource, walletService: WalletService) {
		super(meta, paramDef, async (ps, me) => {
			const unavailable = () => new ApiError(meta.errors.unavailable);
			try {
				return await db.transaction(async manager => {
					const initial = await manager.findOneBy(MiChannel, { id: ps.channelId });
					if (!initial?.userId || initial.userId === me.id) throw unavailable();
					// All wallet paths lock users in ID order. Posting also locks the author before the channel.
					const participants = [me.id, initial.userId];
					await walletService.lockWalletsInTransaction(manager, participants);
					const channel = await manager.findOne(MiChannel, { where: { id: ps.channelId }, lock: { mode: 'pessimistic_write' } });
					if (!channel || channel.userId !== initial.userId || channel.listingType !== 'paid') throw unavailable();
					const membership = { channelId: channel.id, userId: me.id, listingType: 'paid' as const };
					if (await manager.existsBy(MiChannelMembership, membership)) {
						return { purchased: false, amount: 0, balance: await walletService.getBalanceInTransaction(manager, me.id) };
					}
					if (channel.isArchived || channel.admissionPrice == null) throw unavailable();
					if (channel.admissionPrice !== ps.expectedPrice) throw new ApiError(meta.errors.priceChanged);
					const users = await manager.findBy(MiUser, { id: In(participants) });
					if (users.length !== 2 || !users.every(canTrade)) throw unavailable();
					const entry = { relatedId: channel.id, description: channel.name };
					const balance = await walletService.changePointsInTransaction(manager, me.id, -channel.admissionPrice, { ...entry, type: 'channelAdmissionPayment', actorId: initial.userId });
					await walletService.changePointsInTransaction(manager, initial.userId, channel.admissionPrice, { ...entry, type: 'channelAdmissionIncome', actorId: me.id });
					await manager.insert(MiChannelMembership, membership);
					return { purchased: true, amount: channel.admissionPrice, balance };
				});
			} catch (error) {
				if (error instanceof WalletService.InsufficientPointsError) throw new ApiError(meta.errors.insufficientPoints);
				if (error instanceof WalletService.BalanceLimitError) throw new ApiError(meta.errors.balanceLimit);
				if (error instanceof WalletService.NoSuchUserError || error instanceof WalletService.NotAllowedError) throw unavailable();
				throw error;
			}
		});
	}
}

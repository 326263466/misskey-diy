/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { Inject, Injectable } from '@nestjs/common';
import { Endpoint } from '@/server/api/endpoint-base.js';
import { IdService } from '@/core/IdService.js';
import { GlobalEventService } from '@/core/GlobalEventService.js';
import type { UserRemarksRepository } from '@/models/_.js';
import { DI } from '@/di-symbols.js';
import { GetterService } from '@/server/api/GetterService.js';
import { emojiRegex } from '@/misc/emoji-regex.js';
import { ApiError } from '../../error.js';

export const meta = {
	tags: ['account'],
	requireCredential: true,
	kind: 'write:account',
	// Private preferences remain editable after an account moves.
	prohibitMoved: false,
	limit: { duration: 60 * 1000, max: 60 },
	res: {
		type: 'object',
		optional: false, nullable: false,
		properties: {
			userId: { type: 'string', optional: false, nullable: false, format: 'id' },
			remarkName: { type: 'string', optional: false, nullable: true, maxLength: 64 },
		},
	},
	errors: {
		noSuchUser: {
			message: 'No such user.',
			code: 'NO_SUCH_USER',
			id: '085d9e96-5721-4af3-8611-dc6c77158bf9',
		},
		invalidRemarkName: {
			message: 'Remark names cannot contain line breaks, control characters or invisible formatting characters.',
			code: 'INVALID_REMARK_NAME',
			id: 'cbee2ad8-58f4-4dcf-89e7-82109c0371fb',
		},
	},
} as const;

export const paramDef = {
	type: 'object',
	properties: {
		userId: { type: 'string', format: 'misskey:id' },
		remarkName: { type: 'string', nullable: true, maxLength: 12 },
	},
	required: ['userId', 'remarkName'],
} as const;

@Injectable()
export default class extends Endpoint<typeof meta, typeof paramDef> { // eslint-disable-line import/no-default-export
	constructor(
		@Inject(DI.userRemarksRepository)
		private userRemarksRepository: UserRemarksRepository,
		private getterService: GetterService,
		private idService: IdService,
		private globalEventService: GlobalEventService,
	) {
		super(meta, paramDef, async (ps, me) => {
			// Validate before trimming so leading/trailing line breaks cannot disappear.
			// Complete emoji may legitimately contain joiners, selectors or flag tags.
			const nonEmojiText = ps.remarkName?.replace(new RegExp(emojiRegex.source, 'g'), emoji => /\p{Emoji}/u.test(emoji) ? '' : emoji);
			if (nonEmojiText != null && /[\p{Cc}\p{Cf}\p{Cs}\p{Zl}\p{Zp}\p{Default_Ignorable_Code_Point}\u2800]/u.test(nonEmojiText)) {
				throw new ApiError(meta.errors.invalidRemarkName);
			}
			const target = await this.getterService.getUser(ps.userId).catch(err => {
				if (err.id === '15348ddd-432d-49c2-8a5a-8069753becff') throw new ApiError(meta.errors.noSuchUser);
				throw err;
			});
			if (target.isDeleted) throw new ApiError(meta.errors.noSuchUser);
			const remarkName = ps.remarkName?.trim() || null;
			if (remarkName == null) {
				await this.userRemarksRepository.delete({ userId: me.id, targetUserId: target.id });
			} else {
				// Keep the original cursor ID on conflict; only the private display name changes.
				await this.userRemarksRepository.createQueryBuilder().insert().values({
					id: this.idService.gen(), userId: me.id, targetUserId: target.id, remarkName,
				}).orUpdate(['remarkName'], ['userId', 'targetUserId']).execute();
			}
			const result = { userId: target.id, remarkName };
			this.globalEventService.publishMainStream(me.id, 'userRemarkUpdated', result);
			return result;
		});
	}
}

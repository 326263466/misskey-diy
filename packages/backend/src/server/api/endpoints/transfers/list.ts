/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { Injectable } from '@nestjs/common';
import { Endpoint } from '@/server/api/endpoint-base.js';
import { TransferService } from '@/core/TransferService.js';
import { packedTransferSchema } from '@/models/json-schema/transfer.js';
import { transferApiErrors, throwTransferApiError } from '@/server/api/transfer-errors.js';
import { paginationParams, paginationResponse } from '@/server/api/pagination-response.js';

export const meta = {
	tags: ['transfers'], requireCredential: true, secure: true,
	limit: { duration: 60_000, max: 120 },
	res: paginationResponse({ type: 'array', optional: false, nullable: false, items: packedTransferSchema }),
	errors: transferApiErrors,
} as const;

export const paramDef = {
	type: 'object',
	properties: {
		...paginationParams,
		direction: { type: 'string', enum: ['sent', 'received'] },
	},
	required: [],
} as const;

@Injectable()
export default class extends Endpoint<typeof meta, typeof paramDef> { // eslint-disable-line import/no-default-export
	constructor(private transferService: TransferService) {
		super(meta, paramDef, async (ps, me) => {
			return this.transferService.list(me.id, ps.page, ps.pageSize, ps.direction).catch(throwTransferApiError);
		});
	}
}

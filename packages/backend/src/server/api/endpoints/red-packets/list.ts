/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { Injectable } from '@nestjs/common';
import { Endpoint } from '@/server/api/endpoint-base.js';
import { RedPacketService } from '@/core/RedPacketService.js';
import { redPacketApiErrors, throwRedPacketApiError } from '@/server/api/red-packet-errors.js';
import { packedRedPacketSummarySchema } from '@/models/json-schema/red-packet.js';
import { paginationParams, paginationResponse } from '@/server/api/pagination-response.js';

export const meta = {
	tags: ['red-packets'],
	requireCredential: true,
	secure: true,
	errors: redPacketApiErrors,
	limit: { duration: 60_000, max: 120 },
	res: paginationResponse({ type: 'array', optional: false, nullable: false, items: packedRedPacketSummarySchema }),
} as const;

export const paramDef = {
	type: 'object',
	properties: {
		...paginationParams,
		scope: { type: 'string', enum: ['sent', 'received', 'claimable'], default: 'sent' },
	},
	required: [],
} as const;

@Injectable()
export default class extends Endpoint<typeof meta, typeof paramDef> { // eslint-disable-line import/no-default-export
	constructor(private redPacketService: RedPacketService) {
		super(meta, paramDef, async (ps, me) => this.redPacketService.list(me, ps.page, ps.pageSize, ps.scope).catch(throwRedPacketApiError));
	}
}

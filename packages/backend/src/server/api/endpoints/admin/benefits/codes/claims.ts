/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { Injectable } from '@nestjs/common';
import { BENEFIT_REWARD_TYPES } from '@/models/BenefitRedemptionCode.js';
import { BenefitRedemptionService } from '@/core/BenefitRedemptionService.js';
import { Endpoint } from '@/server/api/endpoint-base.js';
import { paginationParams, paginationResponse } from '@/server/api/pagination-response.js';

export const meta = {
	tags: ['admin'], requireCredential: true, requireAdmin: true, kind: 'read:admin:show-user',
	limit: { duration: 60000, max: 60 },
	res: paginationResponse({
		type: 'array', optional: false, nullable: false,
		items: {
			type: 'object', optional: false, nullable: false,
			properties: {
				id: { type: 'string', optional: false, nullable: false },
				createdAt: { type: 'string', format: 'date-time', optional: false, nullable: false },
				userId: { type: 'string', optional: false, nullable: false },
				user: { type: 'object', ref: 'UserLite', optional: false, nullable: true },
				rewardType: { type: 'string', enum: BENEFIT_REWARD_TYPES, optional: false, nullable: false },
				amount: { type: 'integer', optional: false, nullable: false },
			},
		},
	}),
} as const;

export const paramDef = {
	type: 'object',
	properties: {
		...paginationParams,
		codeId: { type: 'string', format: 'misskey:id' },
	},
	required: ['codeId'],
} as const;

@Injectable()
export default class extends Endpoint<typeof meta, typeof paramDef> { // eslint-disable-line import/no-default-export
	constructor(private benefitRedemptionService: BenefitRedemptionService) {
		super(meta, paramDef, async (ps, me) => this.benefitRedemptionService.claims(ps.codeId, ps.page, ps.pageSize, me));
	}
}

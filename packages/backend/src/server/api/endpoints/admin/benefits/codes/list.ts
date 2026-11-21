/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { Injectable } from '@nestjs/common';
import { BenefitRedemptionService } from '@/core/BenefitRedemptionService.js';
import { benefitRedemptionCodeSchema } from '@/models/json-schema/benefit-redemption.js';
import { Endpoint } from '@/server/api/endpoint-base.js';
import { paginationParams, paginationResponse } from '@/server/api/pagination-response.js';

export const meta = {
	tags: ['admin'], requireCredential: true, requireAdmin: true, kind: 'read:admin:show-user',
	limit: { duration: 60000, max: 60 },
	res: paginationResponse({ type: 'array', optional: false, nullable: false, items: benefitRedemptionCodeSchema }),
} as const;

export const paramDef = {
	type: 'object',
	properties: {
		...paginationParams,
	},
	required: [],
} as const;

@Injectable()
export default class extends Endpoint<typeof meta, typeof paramDef> { // eslint-disable-line import/no-default-export
	constructor(private benefitRedemptionService: BenefitRedemptionService) {
		super(meta, paramDef, async ps => this.benefitRedemptionService.list(ps.page, ps.pageSize));
	}
}

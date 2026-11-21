/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { Inject, Injectable } from '@nestjs/common';
import { In, LessThanOrEqual } from 'typeorm';
import type { MutingsRepository, MiMuting } from '@/models/_.js';
import { IdService } from '@/core/IdService.js';
import type { MiUser } from '@/models/User.js';
import { DI } from '@/di-symbols.js';
import { bindThis } from '@/decorators.js';
import { CacheService } from '@/core/CacheService.js';
import { GlobalEventService } from '@/core/GlobalEventService.js';

@Injectable()
export class UserMutingService {
	constructor(
		@Inject(DI.mutingsRepository)
		private mutingsRepository: MutingsRepository,

		private idService: IdService,
		private cacheService: CacheService,
		private globalEventService: GlobalEventService,
	) {
	}

	@bindThis
	public async mute(user: MiUser, target: MiUser, expiresAt: Date | null = null): Promise<void> {
		// An expired row still participates in the unique (muterId, muteeId) index
		// until the periodic cleanup job runs. Remove it before creating a new mute.
		await this.mutingsRepository.delete({
			muterId: user.id,
			muteeId: target.id,
			expiresAt: LessThanOrEqual(new Date()),
		});

		await this.mutingsRepository.insert({
			id: this.idService.gen(),
			expiresAt: expiresAt ?? null,
			muterId: user.id,
			muteeId: target.id,
		});

		await this.cacheService.userMutingsCache.refresh(user.id);
		this.globalEventService.publishInternalEvent('mute', { muterId: user.id, muteeId: target.id });
	}

	@bindThis
	public async unmute(mutings: MiMuting[]): Promise<void> {
		if (mutings.length === 0) return;

		await this.mutingsRepository.delete({
			id: In(mutings.map(m => m.id)),
		});

		const muterIds = [...new Set(mutings.map(m => m.muterId))];
		for (const muterId of muterIds) {
			await this.cacheService.userMutingsCache.refresh(muterId);
		}
		for (const muting of mutings) {
			this.globalEventService.publishInternalEvent('unmute', { muterId: muting.muterId, muteeId: muting.muteeId });
		}
	}
}

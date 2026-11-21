/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { Inject, Injectable, Scope } from '@nestjs/common';
import { REQUEST } from '@nestjs/core';
import { ArticleService } from '@/core/ArticleService.js';
import { PageEntityService } from '@/core/entities/PageEntityService.js';
import { bindThis } from '@/decorators.js';
import type { JsonObject } from '@/misc/json-value.js';
import Channel, { type ChannelRequest } from '../channel.js';

@Injectable({ scope: Scope.TRANSIENT })
export class ArticleTimelineChannel extends Channel {
	public readonly chName = 'articleTimeline';
	public static shouldShare = false;
	public static requireCredential = false as const;
	private filters: { categoryId?: string; tag?: string; following?: boolean } = {};
	private disposed = false;
	private pending = Promise.resolve();

	constructor(
		@Inject(REQUEST) request: ChannelRequest,
		private articleService: ArticleService,
		private pageEntityService: PageEntityService,
	) {
		super(request);
	}

	@bindThis
	public async init(params: JsonObject): Promise<boolean> {
		if (params.following != null && typeof params.following !== 'boolean') return false;
		if (params.following && !this.user) return false;
		for (const key of ['categoryId', 'tag'] as const) {
			if (params[key] != null && (typeof params[key] !== 'string' || params[key].length > 256)) return false;
		}
		this.filters = {
			categoryId: typeof params.categoryId === 'string' ? params.categoryId : undefined,
			tag: typeof params.tag === 'string' ? params.tag : undefined,
			following: params.following === true,
		};
		this.subscriber.on('articlesStream', this.onArticle);
		this.send('ready', null);
		return true;
	}

	@bindThis
	private onArticle({ id }: { id: string }): void {
		// 串行打包，避免较慢的旧文章排到新文章前面。
		this.pending = this.pending.then(async () => {
			if (this.disposed) return;
			// 与列表共用可见性、屏蔽和筛选查询，不直接广播发布者的打包结果。
			const article = await this.articleService.createTimelineQuery(this.user ?? null, this.filters)
				.andWhere('page.id = :id', { id }).getOne();
			if (!article || this.disposed) return;
			const packed = await this.pageEntityService.pack(article, this.user);
			if (!this.disposed) this.send('article', packed);
		}).catch(() => {
			if (!this.disposed) this.send('ready', null);
		});
	}

	@bindThis
	public dispose(): void {
		this.disposed = true;
		this.subscriber.off('articlesStream', this.onArticle);
	}
}

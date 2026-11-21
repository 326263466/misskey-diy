/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { Inject, Injectable, Scope } from '@nestjs/common';
import { REQUEST } from '@nestjs/core';
import { DI } from '@/di-symbols.js';
import type { MiMeta } from '@/models/Meta.js';
import { ArticleService } from '@/core/ArticleService.js';
import { PageEntityService } from '@/core/entities/PageEntityService.js';
import { bindThis } from '@/decorators.js';
import { isJsonObject, type JsonObject, type JsonValue } from '@/misc/json-value.js';
import Channel, { type ChannelRequest } from '../channel.js';

@Injectable({ scope: Scope.TRANSIENT })
export class ArticleChannel extends Channel {
	public readonly chName = 'article';
	public static shouldShare = true;
	public static requireCredential = false as const;
	private articleIds = new Set<string>();
	private disposed = false;
	private pending = new Set<string>();
	private dirty = new Set<string>();

	constructor(
		@Inject(REQUEST) request: ChannelRequest,
		@Inject(DI.meta) private meta: MiMeta,
		private articleService: ArticleService,
		private pageEntityService: PageEntityService,
	) {
		super(request);
	}

	@bindThis
	public init(_params: JsonObject): void {
		this.send('ready', null);
	}

	@bindThis
	public onMessage(type: string, body: JsonValue): void {
		if (!isJsonObject(body) || typeof body.id !== 'string' || !/^[a-zA-Z0-9]{1,32}$/.test(body.id)) return;
		const id = body.id;
		if (type === 'subscribe') {
			if (this.articleIds.has(id) || this.articleIds.size >= 256) return;
			this.articleIds.add(id);
			this.subscriber.on(`articleStream:${id}`, this.onUpdated);
			// 初次订阅和重连都同步当前版本，补齐离线期间的编辑和删除。
			void this.onUpdated({ id });
		} else if (type === 'unsubscribe') {
			this.articleIds.delete(id);
			this.dirty.delete(id);
			this.subscriber.off(`articleStream:${id}`, this.onUpdated);
		} else if (type === 'refresh' && this.articleIds.has(id)) {
			void this.onUpdated({ id });
		}
	}

	@bindThis
	private async onUpdated({ id }: { id: string }): Promise<void> {
		if (this.disposed || !this.articleIds.has(id)) return;
		this.dirty.add(id);
		if (this.pending.has(id)) return;
		this.pending.add(id);
		try {
			while (!this.disposed && this.articleIds.has(id) && this.dirty.delete(id)) {
				try {
					if (!this.user && this.meta.loginRequired) throw new ArticleService.NoSuchArticleError();
					const article = await this.articleService.getArticle(id, this.user ?? null);
					const packed = await this.pageEntityService.pack(article, this.user);
					if (!this.disposed && this.articleIds.has(id)) this.send('updated', packed);
				} catch (error) {
					// 删除与不可读使用相同响应，不向订阅者泄露内容是否存在。
					if (!this.disposed && this.articleIds.has(id)) this.send(error instanceof ArticleService.NoSuchArticleError ? 'unavailable' : 'retry', { id });
				}
			}
		} finally {
			this.pending.delete(id);
		}
	}

	@bindThis
	public dispose(): void {
		this.disposed = true;
		for (const id of this.articleIds) this.subscriber.off(`articleStream:${id}`, this.onUpdated);
		this.articleIds.clear();
		this.dirty.clear();
	}
}

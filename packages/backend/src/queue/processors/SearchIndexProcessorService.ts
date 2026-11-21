/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { Inject, Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';
import type { QueryRunner } from 'typeorm';
import type { Notification, PoolClient } from 'pg';
import { DI } from '@/di-symbols.js';
import { SearchIndexService } from '@/core/SearchIndexService.js';
import { LoggerService } from '@/core/LoggerService.js';
import type { SearchIndexQueue } from '@/core/QueueModule.js';
import type Logger from '@/logger.js';

type Listener = {
	runner: QueryRunner;
	connection: PoolClient;
	onNotification: (notification: Notification) => void;
	onDisconnect: () => void;
};

export function searchIndexBackoff(attemptsMade: number): number {
	const delay = Math.min(300000, 30000 * (2 ** Math.min(4, Math.max(0, attemptsMade - 1))));
	return Math.round(delay * (0.8 + Math.random() * 0.2));
}

@Injectable()
export class SearchIndexProcessorService {
	private readonly logger: Logger;
	private listener: Listener | null = null;
	private connecting: Promise<void> | null = null;
	private wakeup: NodeJS.Timeout | null = null;
	private stopped = false;

	constructor(
		@Inject(DI.db) private db: DataSource,
		@Inject('queue:searchIndex') private searchIndexQueue: SearchIndexQueue | null,
		private searchIndexService: SearchIndexService,
		loggerService: LoggerService,
	) {
		this.logger = loggerService.getLogger('search-index');
	}

	public async start(): Promise<void> {
		this.stopped = false;
		if (this.searchIndexService.provider !== 'meilisearch') {
			// 切回数据库搜索时只关闭一次旧 outbox，不启动监听或周期同步。
			await this.searchIndexService.process();
			return;
		}
		await this.check();
	}

	public async check(): Promise<void> {
		if (this.stopped || this.searchIndexService.provider !== 'meilisearch') return;
		if (!this.listener) {
			this.connecting ??= this.connectListener().finally(() => { this.connecting = null; });
			try {
				await this.connecting;
			} catch (error) {
				this.logger.warn('搜索变更监听暂不可用，将通过定期检查补齐。', { error });
			}
		}
		// 先订阅再检查，覆盖启动、断线重连和通知丢失的窗口。
		await this.request();
	}

	public async request(): Promise<void> {
		if (this.stopped || this.searchIndexService.provider !== 'meilisearch' || !this.searchIndexQueue) return;
		await this.searchIndexQueue.add('syncSearchIndex', {}, {
			delay: 1000,
			deduplication: { id: 'search-index-sync', keepLastIfActive: true },
			attempts: 12,
			backoff: { type: 'searchIndex' },
			removeOnComplete: true,
			removeOnFail: { age: 3600 * 24 * 7 },
		});
	}

	public async process(): Promise<void> {
		if (this.searchIndexService.provider !== 'meilisearch') {
			await this.searchIndexService.process();
			return;
		}
		if (await this.searchIndexService.process()) await this.request();
	}

	private async connectListener(): Promise<void> {
		const runner = this.db.createQueryRunner('master');
		let listener: Listener | null = null;
		try {
			const connection: PoolClient = await runner.connect();
			listener = {
				runner,
				connection,
				onNotification: notification => {
					if (notification.channel !== 'misskey_search_index' || this.stopped || this.wakeup) return;
					// 合并一小段时间内的提交，避免每条通知都访问 Redis。
					this.wakeup = setTimeout(() => {
						this.wakeup = null;
						void this.request().catch(error => this.logger.warn('搜索同步入队失败，将通过定期检查重试。', { error }));
					}, 100);
					this.wakeup.unref();
				},
				onDisconnect: () => {
					void this.disconnect(listener!, false).catch(error => this.logger.warn('释放搜索监听连接失败。', { error }));
				},
			};
			this.listener = listener;
			connection.on('notification', listener.onNotification);
			connection.on('error', listener.onDisconnect);
			connection.on('end', listener.onDisconnect);
			await runner.query('LISTEN misskey_search_index');
		} catch (error) {
			if (listener) await this.disconnect(listener, false);
			else await runner.release();
			throw error;
		}
	}

	private async disconnect(listener: Listener, unlisten: boolean): Promise<void> {
		if (this.listener === listener) this.listener = null;
		const { connection, runner } = listener;
		connection.off('notification', listener.onNotification);
		connection.off('error', listener.onDisconnect);
		connection.off('end', listener.onDisconnect);
		try {
			if (unlisten && !runner.isReleased) await runner.query('UNLISTEN misskey_search_index');
		} finally {
			await runner.release();
		}
	}

	public async stop(): Promise<void> {
		this.stopped = true;
		if (this.wakeup) clearTimeout(this.wakeup);
		this.wakeup = null;
		await this.connecting?.catch(() => {});
		if (this.listener) await this.disconnect(this.listener, true);
	}
}

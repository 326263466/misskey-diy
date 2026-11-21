/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { ref } from 'vue';

export class Cache<T> {
	private cachedAt: number | null = null;
	public value = ref<T | undefined>();
	private lifetime: number;
	private fetcher: () => Promise<T>;
	private generation = 0;
	private pending: Promise<T> | null = null;

	constructor(lifetime: Cache<never>['lifetime'], fetcher: () => Promise<T>) {
		this.lifetime = lifetime;
		this.fetcher = fetcher;
	}

	public set(value: T): void {
		this.generation++;
		this.pending = null;
		this.cachedAt = Date.now();
		this.value.value = value;
	}

	private get(): T | undefined {
		if (this.cachedAt == null) return undefined;
		if ((Date.now() - this.cachedAt) > this.lifetime) {
			this.delete();
			this.value.value = undefined;
			return undefined;
		}
		return this.value.value;
	}

	public delete() {
		this.generation++;
		this.pending = null;
		this.cachedAt = null;
	}

	/**
	 * キャッシュがあればそれを返し、無ければfetcherを呼び出して結果をキャッシュ&返します
	 */
	public fetch(): Promise<T> {
		const cachedValue = this.get();
		if (cachedValue !== undefined) {
			// Cache HIT
			return Promise.resolve(cachedValue);
		}
		if (this.pending) return this.pending;

		// Cache MISS
		const generation = this.generation;
		const request = Promise.resolve().then(() => this.fetcher()).then(value => {
			// 旧调用仍收到自己的结果，但不能覆盖 set/delete 后的新缓存。
			if (this.generation === generation) {
				this.cachedAt = Date.now();
				this.value.value = value;
			}
			return value;
		}).finally(() => {
			if (this.pending === request) this.pending = null;
		});
		this.pending = request;
		return request;
	}
}

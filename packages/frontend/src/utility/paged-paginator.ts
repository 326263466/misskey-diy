/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { computed, ref, shallowRef } from 'vue';
import type { ComputedRef, Ref, ShallowRef } from 'vue';
import type * as Misskey from 'misskey-js';
import { misskeyApi } from '@/utility/misskey-api.js';
import { deepEqual } from '@/utility/deep-equal.js';

export type PageResponse<T> = { items: T[]; total: number; page: number; pageSize: number };
type PageRequest = 'reload' | 'page' | 'append';
export type PagedEndpoint = {
	[E in keyof Misskey.Endpoints]: Misskey.Endpoints[E]['res'] extends PageResponse<unknown> ? E : never
}[keyof Misskey.Endpoints];

export interface IPagedPaginator<T = unknown> {
	readonly kind: 'page';
	controls: { order: Ref<'newest' | 'oldest'>; date: Ref<number | null> } | null;
	items: ShallowRef<T[]>;
	total: Ref<number | null>;
	page: Ref<number>;
	pageSize: Ref<number>;
	fetching: Ref<boolean>;
	pendingAction?: Readonly<Ref<PageRequest | null>>;
	error: Ref<boolean>;
	refreshError?: Ref<boolean>;
	loadMoreError: Ref<boolean>;
	hasMore: Ref<boolean>;
	errorMessage?: Ref<string | null>;
	computedParams: ComputedRef<unknown> | null;
	reload(): Promise<void>;
	reset(): Promise<void>;
	setPage(page: number): Promise<void>;
	setPageSize(pageSize: number): Promise<void>;
	loadMore(): Promise<void>;
	invalidate(options?: { preserveState?: boolean }): void;
}

export class PagedPaginator<E extends PagedEndpoint> implements IPagedPaginator<Misskey.Endpoints[E]['res']['items'][number]> {
	public readonly kind = 'page' as const;
	public items = shallowRef<Misskey.Endpoints[E]['res']['items']>([]);
	public response = shallowRef<Misskey.Endpoints[E]['res'] | null>(null);
	public total = ref<number | null>(null);
	public page = ref(1);
	public pageSize: Ref<number>;
	public pendingAction = ref<PageRequest | null>(null);
	public fetching = computed(() => this.pendingAction.value !== null);
	public error = ref(false);
	public refreshError = ref(false);
	public loadMoreError = ref(false);
	public hasMore = ref(false);
	public errorMessage = ref<string | null>(null);
	public computedParams: ComputedRef<Misskey.Endpoints[E]['req'] | null | undefined> | null;
	public controls: IPagedPaginator['controls'];
	private params: Misskey.Endpoints[E]['req'];
	private revision = 0;
	private controller: AbortController | null = null;
	private appended = false;
	private failedRequest: { page: number; pageSize: number } | null = null;
	private getErrorMessage: (error: unknown) => string | null;

	constructor(private endpoint: E, options: {
		pageSize?: number;
		withControl?: boolean;
		getErrorMessage?: (error: unknown) => string | null;
		params?: Misskey.Endpoints[E]['req'];
		computedParams?: ComputedRef<Misskey.Endpoints[E]['req'] | null | undefined>;
	} = {}) {
		this.pageSize = ref(options.pageSize ?? 20);
		this.params = options.params ?? {} as Misskey.Endpoints[E]['req'];
		this.computedParams = options.computedParams ?? null;
		this.controls = options.withControl ? { order: ref('newest'), date: ref(null) } : null;
		this.getErrorMessage = options.getErrorMessage ?? (() => null);
		this.reload = this.reload.bind(this);
		this.reset = this.reset.bind(this);
		this.setPage = this.setPage.bind(this);
		this.setPageSize = this.setPageSize.bind(this);
		this.loadMore = this.loadMore.bind(this);
		this.invalidate = this.invalidate.bind(this);
	}

	protected fetchPage(params: Misskey.Endpoints[E]['req'] & { page: number; pageSize: number; i?: string | null }, signal: AbortSignal) {
		return misskeyApi<Misskey.Endpoints[E]['res'], E, Misskey.Endpoints[E]['req'], Misskey.Endpoints[E]['res']>(this.endpoint, params, undefined, signal);
	}

	private async fetch(page: number, action: PageRequest, pageSize = this.pageSize.value) {
		this.controller?.abort();
		this.controller = new AbortController();
		const revision = ++this.revision;
		this.pendingAction.value = action;
		this.error.value = false;
		this.refreshError.value = false;
		this.loadMoreError.value = false;
		this.errorMessage.value = null;
		try {
			const params = {
				...this.params,
				...this.computedParams?.value,
				...(this.controls ? {
					sort: this.controls.order.value,
					date: this.controls.date.value == null ? undefined : new Date(this.controls.date.value).setDate(new Date(this.controls.date.value).getDate() + 1),
				} : {}),
				page,
				pageSize,
			} as Misskey.Endpoints[E]['req'] & { page: number; pageSize: number };
			const result = await this.fetchPage(params, this.controller.signal);
			if (revision !== this.revision) return;
			this.failedRequest = null;
			this.response.value = result;
			if (action === 'append') {
				// 列表变化可能使页边界前移；已显示的记录不重复追加。
				if (result.page === page) {
					const ids = new Set(this.items.value.flatMap((item: Misskey.Endpoints[E]['res']['items'][number]) => typeof item === 'object' && item != null && 'id' in item ? [item.id] : []));
					this.items.value = [...this.items.value, ...result.items.filter((item: Misskey.Endpoints[E]['res']['items'][number]) => {
						if (typeof item !== 'object' || item == null || !('id' in item)) return true;
						if (ids.has(item.id)) return false;
						ids.add(item.id);
						return true;
					})];
				}
			} else {
				const previousItems = new Map(this.items.value.flatMap((item: Misskey.Endpoints[E]['res']['items'][number]) => typeof item === 'object' && item != null && 'id' in item ? [[item.id, item] as const] : []));
				this.items.value = result.items.map((item: Misskey.Endpoints[E]['res']['items'][number]) => {
					const previous = typeof item === 'object' && item != null && 'id' in item ? previousItems.get(item.id) : undefined;
					return previous && deepEqual(previous as Parameters<typeof deepEqual>[0], item as Parameters<typeof deepEqual>[0]) ? previous : item;
				});
				this.appended = false;
			}
			this.total.value = result.total;
			this.page.value = result.page;
			this.pageSize.value = result.pageSize;
			this.hasMore.value = result.items.length > 0 && result.page * result.pageSize < result.total;
		} catch (error) {
			if (revision === this.revision) {
				if (action === 'append') this.loadMoreError.value = true;
				else {
					this.error.value = this.items.value.length === 0;
					this.refreshError.value = !this.error.value;
					this.failedRequest = { page, pageSize };
				}
				this.errorMessage.value = this.getErrorMessage(error);
			}
		} finally {
			if (revision === this.revision) this.pendingAction.value = null;
		}
	}

	public reload() {
		const page = this.failedRequest?.page ?? (this.appended ? 1 : this.page.value);
		return this.fetch(page, 'reload', this.failedRequest?.pageSize);
	}

	public reset() {
		this.appended = false;
		this.failedRequest = null;
		this.page.value = 1;
		this.items.value = [];
		this.total.value = null;
		this.response.value = null;
		this.hasMore.value = false;
		return this.reload();
	}

	public setPage(page: number) {
		return this.fetch(page, 'page');
	}

	public setPageSize(pageSize: number) {
		return this.fetch(1, 'page', pageSize);
	}

	public async loadMore() {
		if (this.fetching.value || !this.hasMore.value) return;
		this.appended = true;
		await this.fetch(this.page.value + 1, 'append');
	}

	public invalidate(options: { preserveState?: boolean } = {}) {
		this.revision++;
		this.controller?.abort();
		if (!options.preserveState) this.pendingAction.value = null;
	}
}

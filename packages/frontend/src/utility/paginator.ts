/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { ref, shallowRef, triggerRef } from 'vue';
import * as Misskey from 'misskey-js';
import type { ComputedRef, Ref, ShallowRef, UnwrapRef } from 'vue';
import { misskeyApi } from '@/utility/misskey-api.js';
import { deepEqual } from '@/utility/deep-equal.js';

const MAX_ITEMS = 30;
const MAX_QUEUE_ITEMS = 100;
const DEFAULT_PAGE_SIZE = 15;

export type MisskeyEntity = {
	id: string;
	createdAt: string;
	_shouldInsertAd_?: boolean;
};

export type PaginatorPage<T> = {
	items: T[];
	hasMore?: boolean;
	firstCursor?: string | null;
	nextCursor?: string | null;
};

type AbsEndpointType = {
	req: unknown;
	res: unknown;
};

type FilterByEpRes<E extends Record<string, AbsEndpointType>> = {
	[K in keyof E]: E[K]['res'] extends Array<{ id: string }> ? K : never
}[keyof E];
export type PaginatorCompatibleEndpointPaths = FilterByEpRes<Misskey.Endpoints>;
export type PaginatorCompatibleEndpoints = {
	[K in PaginatorCompatibleEndpointPaths]: Misskey.Endpoints[K];
};

export type ExtractorFunction<P extends { items: Ref<unknown[]> }, T> = (item: UnwrapRef<P['items']>[number]) => T;

export interface IPaginator<T = unknown, _T = T & MisskeyEntity> {
	readonly kind: 'feed';
	/**
	 * 外部から直接操作しないでください
	 */
	items: Ref<_T[]> | ShallowRef<_T[]>;
	queuedAheadItemsCount: Ref<number>;
	fetching: Ref<boolean>;
	fetchingOlder: Ref<boolean>;
	fetchingNewer: Ref<boolean>;
	olderError: Ref<boolean>;
	newerError: Ref<boolean>;
	canFetchOlder: Ref<boolean>;
	canFetchNewer: Ref<boolean>;
	canSearch: boolean;
	error: Ref<boolean>;
	refreshError?: Ref<boolean>;
	errorMessage?: Ref<string | null>;
	computedParams: ComputedRef<Misskey.Endpoints[PaginatorCompatibleEndpointPaths]['req'] | null | undefined> | null;
	initialId: MisskeyEntity['id'] | null;
	initialDate: number | null;
	initialDirection: 'newer' | 'older';
	noPaging: boolean;
	searchQuery: Ref<null | string>;
	order: Ref<'newest' | 'oldest'>;

	init(): Promise<void>;
	reload(): Promise<void>;
	fetchOlder(): Promise<void>;
	fetchNewer(options?: { toQueue?: boolean }): Promise<void>;
	trim(trigger?: boolean): void;
	unshiftItems(newItems: (_T)[]): void;
	pushItems(oldItems: (_T)[]): void;
	prepend(item: _T): void;
	enqueue(item: _T): void;
	releaseQueue(): void;
	removeItem(id: string): void;
	updateItem(id: string, updater: (item: _T) => _T): void;
}

export class Paginator<
	Endpoint extends PaginatorCompatibleEndpointPaths,
	E extends PaginatorCompatibleEndpoints[Endpoint] = PaginatorCompatibleEndpoints[Endpoint],
	T extends E['res'][number] & MisskeyEntity = E['res'][number] & MisskeyEntity,
	SRef extends boolean = false,
> implements IPaginator {
	public readonly kind = 'feed' as const;
	/**
	 * 外部から直接操作しないでください
	 */
	public items: SRef extends true ? ShallowRef<T[]> : Ref<T[]>;

	public queuedAheadItemsCount = ref(0);
	public fetching = ref(true);
	public fetchingOlder = ref(false);
	public fetchingNewer = ref(false);
	public olderError = ref(false);
	public newerError = ref(false);
	public canFetchOlder = ref(false);
	public canFetchNewer = ref(false);
	public canSearch = false;
	public error = ref(false);
	public refreshError = ref(false);
	public errorMessage = ref<string | null>(null);
	private getErrorMessage: (error: unknown) => string | null;
	private beforeFetch: (() => Promise<void>) | undefined;
	private endpoint: Endpoint;
	protected readonly limit: number;
	private params: E['req'] | (() => E['req']);
	public computedParams: ComputedRef<E['req'] | null | undefined> | null;
	public initialId: MisskeyEntity['id'] | null = null;
	public initialDate: number | null = null;

	// 初回読み込み時、initialIdを基準にそれより新しいものを取得するか古いものを取得するか
	// newer: initialIdより新しいものを取得する
	// older: initialIdより古いものを取得する (default)
	public initialDirection: 'newer' | 'older';

	private offsetMode: boolean;
	public noPaging: boolean;
	public searchQuery = ref<null | string>('');
	private searchParamName: keyof E['req'] | 'search';
	private canFetchDetection: 'safe' | 'limit' | null = null;
	protected aheadQueue: T[] = [];
	private useShallowRef: SRef;
	private requestId = 0;
	private nextOffset = 0;
	private retainOnInit = false;
	private lastInitScope: string | null = null;
	private removedDuringInit = new Set<string>();

	// 配列内の要素をどのような順序で並べるか
	// newest: 新しいものが先頭 (default)
	// oldest: 古いものが先頭
	// NOTE: このようなプロパティを用意してこっち側で並びを管理せずに、Setで持っておき参照者側が好きに並び変えるような設計の方がすっきりしそうなものの、Vueのレンダリングのたびに並び替え処理が発生することになったりしそうでパフォーマンス上の懸念がある
	public order: Ref<'newest' | 'oldest'>;

	constructor(endpoint: Endpoint, props: {
		limit?: number;
		params?: E['req'] | (() => E['req']);
		getErrorMessage?: (error: unknown) => string | null;
		beforeFetch?: () => Promise<void>;
		computedParams?: ComputedRef<E['req'] | null | undefined>;

		/**
		 * 検索APIのような、ページング不可なエンドポイントを利用する場合
		 * (そのようなAPIをこの関数で使うのは若干矛盾してるけど)
		 */
		noPaging?: boolean;

		offsetMode?: boolean;

		initialId?: MisskeyEntity['id'];
		initialDate?: number | null;
		initialDirection?: 'newer' | 'older';

		order?: 'newest' | 'oldest';

		// 一部のAPIはさらに遡れる場合でもパフォーマンス上の理由でlimit以下の結果を返す場合があり、その場合はsafe、それ以外はlimitにすることを推奨
		canFetchDetection?: 'safe' | 'limit';

		useShallowRef?: SRef;

		canSearch?: boolean;
		searchParamName?: keyof E['req'];
	}) {
		this.endpoint = endpoint;
		this.getErrorMessage = props.getErrorMessage ?? (() => null);
		this.beforeFetch = props.beforeFetch;
		this.useShallowRef = (props.useShallowRef ?? false) as SRef;
		if (this.useShallowRef) {
			this.items = shallowRef<T[]>([]);
		} else {
			this.items = ref<T[]>([]) as Ref<T[]>;
		}

		this.limit = props.limit ?? DEFAULT_PAGE_SIZE;
		this.params = props.params ?? {};
		this.computedParams = props.computedParams ?? null;
		this.order = ref(props.order ?? 'newest');
		this.initialId = props.initialId ?? null;
		this.initialDate = props.initialDate ?? null;
		this.initialDirection = props.initialDirection ?? 'older';
		this.canFetchDetection = props.canFetchDetection ?? null;
		this.noPaging = props.noPaging ?? false;
		this.offsetMode = props.offsetMode ?? false;
		this.canSearch = props.canSearch ?? false;
		this.searchParamName = props.searchParamName ?? 'search';

		this.getNewestId = this.getNewestId.bind(this);
		this.getOldestId = this.getOldestId.bind(this);
		this.init = this.init.bind(this);
		this.reload = this.reload.bind(this);
		this.fetchOlder = this.fetchOlder.bind(this);
		this.fetchNewer = this.fetchNewer.bind(this);
		this.unshiftItems = this.unshiftItems.bind(this);
		this.pushItems = this.pushItems.bind(this);
		this.prepend = this.prepend.bind(this);
		this.enqueue = this.enqueue.bind(this);
		this.releaseQueue = this.releaseQueue.bind(this);
		this.removeItem = this.removeItem.bind(this);
		this.updateItem = this.updateItem.bind(this);
	}

	private getNewestId(): string | null | undefined {
		// 様々な要因により並び順は保証されないのでソートが必要
		if (this.aheadQueue.length > 0) {
			return this.aheadQueue.map(x => x.id).sort().at(-1);
		}
		return this.items.value.map(x => x.id).sort().at(-1);
	}

	private getOldestId(): string | null | undefined {
		// 様々な要因により並び順は保証されないのでソートが必要
		return this.items.value.map(x => x.id).sort().at(0);
	}

	protected getRequestCursor(direction: 'older' | 'newer'): string | null | undefined {
		return direction === 'older' ? this.getOldestId() : this.getNewestId();
	}

	protected async fetchPage(data: E['req'], _direction: 'older' | 'newer', _limit: number): Promise<PaginatorPage<T>> {
		const items = await misskeyApi<T[], Endpoint, E['req']>(this.endpoint, data);
		return { items };
	}

	protected commitPage(_page: PaginatorPage<T>, _direction: 'older' | 'newer', _initial: boolean): void {
	}

	protected getInitialScope(data: E['req']): string {
		return JSON.stringify({ ...data, recommendationId: undefined, order: this.order.value });
	}

	protected trimQueue(): void {
		this.aheadQueue = this.aheadQueue.slice(0, MAX_QUEUE_ITEMS);
	}

	private pageHasProgress(page: PaginatorPage<T>, cursor: string | null | undefined, direction: 'older' | 'newer'): boolean {
		if (page.nextCursor !== undefined) {
			// 服务端游标的顺序不一定等于字符串顺序，只检查是否变化。
			return page.nextCursor != null && page.nextCursor !== cursor;
		}
		return this.offsetMode || page.items.some(item => cursor == null || (direction === 'older' ? item.id < cursor : item.id > cursor));
	}

	private async hasMore(data: E['req'], items: T[], direction: 'older' | 'newer', limit: number): Promise<boolean> {
		if (this.noPaging || items.length === 0) return false;
		if (items.length >= limit) return true;
		if (this.canFetchDetection === 'limit') return false;

		// 部分接口会提前返回少量结果，额外确认一条，避免误报下一页或漏掉后续内容。
		const ids = items.map(item => item.id).sort();
		const nextRequest = {
			...data,
			limit: 1,
			allowPartial: false,
			sinceId: undefined,
			untilId: undefined,
			sinceDate: undefined,
			untilDate: undefined,
			...(this.offsetMode ? { offset: ((data as { offset?: number }).offset ?? 0) + items.length } : direction === 'older' ? { untilId: ids[0] } : { sinceId: ids.at(-1) }),
		} as E['req'];
		const nextItems = await misskeyApi<T[], Endpoint, E['req']>(this.endpoint, nextRequest).catch(() => null) as T[] | null;
		return nextItems == null || nextItems.length > 0;
	}

	public async init(): Promise<void> {
		const requestId = ++this.requestId;
		const direction = this.initialDirection;
		const order = this.order.value;
		const data: E['req'] = {
			...(typeof this.params === 'function' ? this.params() : this.params),
			...(this.computedParams ? this.computedParams.value : {}),
			...(this.searchQuery.value != null && this.searchQuery.value.trim() !== '' ? { [this.searchParamName]: this.searchQuery.value } : {}),
			limit: this.limit,
			allowPartial: false,
			...((this.initialId == null && this.initialDate == null) && this.initialDirection === 'newer' ? {
				sinceId: '0',
			} : this.initialDirection === 'newer' ? {
				sinceId: this.initialId ?? undefined,
				sinceDate: this.initialDate ?? undefined,
			} : (this.initialId || this.initialDate) && this.initialDirection === 'older' ? {
				untilId: this.initialId ?? undefined,
				untilDate: this.initialDate ?? undefined,
			} : {}),
		};
		// 推荐编号每次刷新都会改变，但查询范围未变时仍保留旧内容等待替换。
		const scope = this.getInitialScope(data);
		const retainItems = this.retainOnInit && this.lastInitScope === scope && this.items.value.length > 0;
		const previousQueue = retainItems ? this.aheadQueue : [];
		this.retainOnInit = false;
		this.removedDuringInit.clear();
		this.fetching.value = true;
		this.refreshError.value = false;
		this.errorMessage.value = null;
		if (!retainItems) {
			this.nextOffset = 0;
			this.items.value = [];
			this.canFetchOlder.value = false;
			this.canFetchNewer.value = false;
		}
		this.aheadQueue = [];
		this.queuedAheadItemsCount.value = 0;
		this.fetchingOlder.value = false;
		this.fetchingNewer.value = false;
		this.olderError.value = false;
		this.newerError.value = false;

		const page = await (async () => {
			if (this.beforeFetch) await this.beforeFetch();
			if (requestId !== this.requestId) return null;
			return await this.fetchPage(data, direction, this.limit);
		})().catch(error => {
			if (requestId !== this.requestId) return null;
			this.errorMessage.value = this.getErrorMessage(error);
			this.error.value = !retainItems;
			this.refreshError.value = retainItems;
			const seen = new Set(this.aheadQueue.map(item => item.id));
			this.aheadQueue.push(...previousQueue.filter(item => !seen.has(item.id) && !this.removedDuringInit.has(item.id)));
			this.trimQueue();
			this.queuedAheadItemsCount.value = this.aheadQueue.length;
			this.fetching.value = false;
			return null;
		});

		if (requestId !== this.requestId || page == null) {
			return;
		}
		const apiRes = page.items;

		// 游标方向决定接口返回顺序，展示顺序可能与它相反。
		if ((direction === 'newer') !== (order === 'oldest')) {
			apiRes.reverse();
		}

		for (let i = 0; i < apiRes.length; i++) {
			const item = apiRes[i];
			if (i === 3) item._shouldInsertAd_ = true;
		}

		const canFetchMore = page.hasMore ?? await this.hasMore(data, apiRes, direction, this.limit);
		if (requestId !== this.requestId) return;
		const previousItems = new Map(this.items.value.map(item => [item.id, item]));
		const remainingItems = apiRes.filter(item => !this.removedDuringInit.has(item.id));
		const nextItems = remainingItems.map(item => {
			const previous = previousItems.get(item.id);
			return previous && deepEqual(previous as Parameters<typeof deepEqual>[0], item as Parameters<typeof deepEqual>[0]) ? previous : item;
		});
		// 校验分页后一次替换，未变化的条目复用原引用，避免刷新时先卸载整张列表。
		this.commitPage(page, direction, true);
		this.replaceItems(nextItems, apiRes);
		this.lastInitScope = scope;
		this.nextOffset = 0;
		if (this.offsetMode) this.nextOffset = ((data as { offset?: number }).offset ?? 0) + remainingItems.length;
		this.canFetchOlder.value = false;
		this.canFetchNewer.value = false;
		(direction === 'older' ? this.canFetchOlder : this.canFetchNewer).value = canFetchMore;

		this.error.value = false;
		this.fetching.value = false;
	}

	public reload(): Promise<void> {
		this.retainOnInit = true;
		return this.init();
	}

	protected replaceItems(items: T[], _fetchedItems: T[]): void {
		const seen = new Set<string>();
		this.items.value = items.filter(item => {
			if (seen.has(item.id)) return false;
			seen.add(item.id);
			return true;
		});
	}

	public async fetchOlder(): Promise<void> {
		if (!this.canFetchOlder.value || this.fetching.value || this.fetchingOlder.value) return;
		const requestId = this.requestId;
		const oldestId = this.getRequestCursor('older');
		if (oldestId == null && (!this.offsetMode || this.items.value.length === 0)) return;
		const offset = this.nextOffset;
		this.fetchingOlder.value = true;
		this.olderError.value = false;

		const data: E['req'] = {
			...(typeof this.params === 'function' ? this.params() : this.params),
			...(this.computedParams ? this.computedParams.value : {}),
			...(this.searchQuery.value != null && this.searchQuery.value.trim() !== '' ? { [this.searchParamName]: this.searchQuery.value } : {}),
			limit: this.limit,
			allowPartial: false,
			...(this.offsetMode ? {
				offset,
			} : {
				untilId: oldestId,
			}),
		};

		this.errorMessage.value = null;
		const page = await this.fetchPage(data, 'older', this.limit).catch(error => {
			if (requestId === this.requestId) this.errorMessage.value = this.getErrorMessage(error);
			return null;
		});

		if (requestId !== this.requestId) return;
		if (page == null) {
			this.olderError.value = true;
			this.fetchingOlder.value = false;
			return;
		}
		const apiRes = page.items;

		for (let i = 0; i < apiRes.length; i++) {
			const item = apiRes[i];
			if (i === 10) item._shouldInsertAd_ = true;
		}

		const hasMore = page.hasMore ?? await this.hasMore(data, apiRes, 'older', this.limit);
		if (requestId !== this.requestId) return;
		const canFetchMore = hasMore && this.pageHasProgress(page, oldestId, 'older');
		this.commitPage(page, 'older', false);
		// offset 按原始响应推进，避免去重或展示裁剪造成重复请求。
		if (this.offsetMode) this.nextOffset = Math.max(this.nextOffset, offset + apiRes.length);
		if (this.order.value === 'oldest') {
			this.unshiftItems(apiRes.toReversed(), false);
		} else {
			this.pushItems(apiRes);
		}

		// ID 游标必须前进；offset 即使遇到重复页也已消费原始结果。
		this.canFetchOlder.value = canFetchMore;
		this.fetchingOlder.value = false;
	}

	public async fetchNewer(options: {
		toQueue?: boolean;
	} = {}): Promise<void> {
		if (this.noPaging || this.fetching.value || this.fetchingNewer.value) return;
		const requestId = this.requestId;
		const newestId = this.getRequestCursor('newer');
		const fromEmpty = newestId == null && !this.offsetMode;
		const direction = fromEmpty ? 'older' : 'newer';
		const offset = this.nextOffset;
		this.fetchingNewer.value = true;
		this.newerError.value = false;

		const data: E['req'] = {
			...(typeof this.params === 'function' ? this.params() : this.params),
			...(this.computedParams ? this.computedParams.value : {}),
			...(this.searchQuery.value != null && this.searchQuery.value.trim() !== '' ? { [this.searchParamName]: this.searchQuery.value } : {}),
			limit: this.limit,
			allowPartial: false,
			...(this.offsetMode ? {
				offset,
			} : {
				sinceId: newestId,
			}),
		};

		this.errorMessage.value = null;
		const page = await this.fetchPage(data, direction, this.limit).catch(error => {
			if (requestId === this.requestId) this.errorMessage.value = this.getErrorMessage(error);
			return null;
		});

		if (requestId !== this.requestId) return;
		if (page == null) {
			this.newerError.value = true;
			this.fetchingNewer.value = false;
			return;
		}
		const apiRes = page.items;

		if (apiRes.length === 0) {
			this.commitPage(page, direction, fromEmpty);
			const canFetchMore = page.hasMore === true && this.pageHasProgress(page, newestId, direction);
			this.fetchingNewer.value = false;
			if (fromEmpty) this.canFetchOlder.value = canFetchMore;
			this.canFetchNewer.value = !fromEmpty && canFetchMore;
			// 余計なre-renderを防止するためここで終了
			return;
		}

		// 空列表没有 sinceId，接口返回最新一批的倒序，需同时恢复向旧内容翻页的能力。
		const hasMore = page.hasMore ?? await this.hasMore(data, apiRes, direction, this.limit);
		if (requestId !== this.requestId) return;
		const canFetchMore = hasMore && this.pageHasProgress(page, newestId, direction);
		this.commitPage(page, direction, fromEmpty);
		if (this.offsetMode) this.nextOffset = Math.max(this.nextOffset, offset + apiRes.length);
		const newestFirst = fromEmpty ? apiRes : apiRes.toReversed();
		if (options.toQueue) {
			this.aheadQueue.unshift(...newestFirst);
			this.trimQueue();
			this.queuedAheadItemsCount.value = this.aheadQueue.length;
		} else {
			if (this.order.value === 'oldest') {
				this.pushItems(newestFirst.toReversed());
			} else {
				this.unshiftItems(newestFirst, false);
			}
		}

		if (fromEmpty) this.canFetchOlder.value = canFetchMore;
		this.canFetchNewer.value = !fromEmpty && canFetchMore;
		this.fetchingNewer.value = false;
	}

	public trim(trigger = true): void {
		if (this.items.value.length >= MAX_ITEMS) this.canFetchOlder.value = true;
		this.items.value = this.items.value.slice(0, MAX_ITEMS);
		if (this.useShallowRef && trigger) triggerRef(this.items);
	}

	public unshiftItems(newItems: T[], trim = true): void {
		if (newItems.length === 0) return; // これやらないと余計なre-renderが走る
		const seen = new Set(this.items.value.map(item => item.id));
		this.items.value.unshift(...newItems.filter(item => {
			if (seen.has(item.id)) return false;
			seen.add(item.id);
			return true;
		}));
		if (trim) this.trim(true);
		if (this.useShallowRef) triggerRef(this.items);
	}

	public pushItems(oldItems: T[]): void {
		if (oldItems.length === 0) return; // これやらないと余計なre-renderが走る
		const seen = new Set(this.items.value.map(item => item.id));
		this.items.value.push(...oldItems.filter(item => {
			if (seen.has(item.id)) return false;
			seen.add(item.id);
			return true;
		}));
		if (this.useShallowRef) triggerRef(this.items);
	}

	public prepend(item: T): void {
		if (this.items.value.some(x => x.id === item.id)) return;
		this.items.value.unshift(item);
		this.trim(false);
		if (this.useShallowRef) triggerRef(this.items);
	}

	public enqueue(item: T, options: { sortById?: boolean } = {}): void {
		if (options.sortById) {
			if (this.items.value.some(existing => existing.id === item.id)) return;
			this.aheadQueue = this.aheadQueue.filter(existing => existing.id !== item.id);
		}
		this.aheadQueue.unshift(item);
		if (options.sortById) this.aheadQueue.sort((a, b) => a.id < b.id ? 1 : a.id > b.id ? -1 : 0);
		this.trimQueue();
		this.queuedAheadItemsCount.value = this.aheadQueue.length;
	}

	public releaseQueue(options: { sortById?: boolean } = {}): void {
		if (this.aheadQueue.length === 0) return; // これやらないと余計なre-renderが走る
		this.unshiftItems(this.aheadQueue, false);
		if (options.sortById) this.items.value.sort((a, b) => a.id < b.id ? 1 : a.id > b.id ? -1 : 0);
		this.trim();
		this.aheadQueue = [];
		this.queuedAheadItemsCount.value = 0;
	}

	public removeItem(id: string): void {
		if (this.fetching.value) this.removedDuringInit.add(id);
		const queueLength = this.aheadQueue.length;
		this.aheadQueue = this.aheadQueue.filter(item => item.id !== id);
		if (this.aheadQueue.length !== queueLength) this.queuedAheadItemsCount.value = this.aheadQueue.length;

		const index = this.items.value.findIndex(x => x.id === id);
		let reloadAfterRemoval = false;
		if (this.offsetMode && (index !== -1 || this.aheadQueue.length !== queueLength)) {
			reloadAfterRemoval = this.fetchingOlder.value || this.fetchingNewer.value;
			// 删除已消费记录后，服务端 offset 结果会前移；重复删除不再次回退。
			this.nextOffset = Math.max(0, this.nextOffset - 1);
		}
		if (index !== -1) {
			this.items.value.splice(index, 1);
			if (this.useShallowRef) triggerRef(this.items);
		}
		if (reloadAfterRemoval) {
			// 在途请求仍使用删除前的 offset；先移除条目，再刷新并防止旧响应将它带回。
			void this.reload();
			this.removedDuringInit.add(id);
		}
	}

	public updateItem(id: string, updater: (item: T) => T): void {
		const queueIndex = this.aheadQueue.findIndex(item => item.id === id);
		if (queueIndex !== -1) this.aheadQueue[queueIndex] = updater(this.aheadQueue[queueIndex]!);

		const index = this.items.value.findIndex(x => x.id === id);
		if (index !== -1) {
			const item = this.items.value[index]!;
			this.items.value[index] = updater(item);
			if (this.useShallowRef) triggerRef(this.items);
		}
	}
}

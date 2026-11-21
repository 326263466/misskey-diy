/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { ref } from 'vue';
import type { Endpoints } from 'misskey-js';
import { Paginator } from '@/utility/paginator.js';
import type { MisskeyEntity } from '@/utility/paginator.js';
import { misskeyApi } from '@/utility/misskey-api.js';

type RecommendationEndpoint = 'articles/list' | 'notes/recommended' | 'notes/featured';
type Filters<Endpoint extends RecommendationEndpoint> = Omit<Endpoints[Endpoint]['req'], 'limit' | 'recommendationId' | 'recommendationCursor'>;
type Item<Endpoint extends RecommendationEndpoint> = Endpoints[Endpoint]['res'][number] & MisskeyEntity;

export class RecommendationPaginator<Endpoint extends RecommendationEndpoint, SRef extends boolean = false> extends Paginator<Endpoint, Endpoints[Endpoint], Item<Endpoint>, SRef> {
	public loadError = ref<'expired' | 'failed' | null>(null);
	private session: { id: string; filters: Filters<Endpoint> };
	private recommendationEndpoint: Endpoint;
	private getFilters: () => Filters<Endpoint>;
	private cursor: string | undefined;
	private generation = 0;
	private committed: { session: { id: string; filters: Filters<Endpoint> }; cursor: string | undefined; loadError: 'expired' | 'failed' | null } | null = null;

	constructor(endpoint: Endpoint, props: {
		params: Filters<Endpoint> | (() => Filters<Endpoint>);
		limit?: number;
		useShallowRef?: SRef;
		beforeFetch?: () => Promise<void>;
	}) {
		const params = props.params;
		const getFilters = typeof params === 'function' ? params : () => params;
		const session = { id: '', filters: getFilters() };
		super(endpoint, {
			limit: props.limit ?? 20,
			canFetchDetection: 'limit',
			params: () => ({ ...session.filters, recommendationId: session.id }) as Endpoints[Endpoint]['req'],
			useShallowRef: props.useShallowRef,
			beforeFetch: props.beforeFetch,
		});
		this.session = session;
		this.recommendationEndpoint = endpoint;
		this.getFilters = getFilters;
		this.retry = this.retry.bind(this);
	}

	public override async init(): Promise<void> {
		const previous = this.committed;
		const generation = ++this.generation;
		this.session.id = crypto.randomUUID();
		this.session.filters = this.getFilters();
		this.cursor = undefined;
		this.loadError.value = null;
		await super.init();
		// 新推荐失败时继续使用旧会话的游标，不能把旧列表和新编号混用。
		if (generation !== this.generation) return;
		if (this.refreshError.value && previous) {
			Object.assign(this.session, previous.session);
			this.cursor = previous.cursor;
			this.loadError.value = previous.loadError;
		} else if (!this.error.value) {
			this.committed = { session: { ...this.session }, cursor: this.cursor, loadError: null };
		}
	}

	protected override replaceItems(items: Item<Endpoint>[], fetchedItems: Item<Endpoint>[]): void {
		this.cursor = fetchedItems.at(-1)?.id;
		super.replaceItems(items, fetchedItems);
	}

	public override pushItems(items: Item<Endpoint>[]): void {
		// 游标记录服务端返回位置，不跟随去重、删项或展示顺序变化。
		this.cursor = items.at(-1)?.id ?? this.cursor;
		if (this.committed?.session.id === this.session.id) this.committed.cursor = this.cursor;
		super.pushItems(items);
	}

	public override prepend(item: Item<Endpoint>): void {
		// 本人新发布的内容移到首位；保留已加载的尾部，避免快照游标越过被裁掉的内容。
		this.removeItem(item.id);
		this.unshiftItems([item], false);
	}

	public override async fetchOlder(): Promise<void> {
		if (!this.canFetchOlder.value || this.fetching.value || this.fetchingOlder.value || !this.cursor) return;
		const id = this.session.id;
		const generation = this.generation;
		this.fetchingOlder.value = true;
		this.loadError.value = null;
		try {
			const items = await misskeyApi<Item<Endpoint>[], Endpoint>(this.recommendationEndpoint, {
				...this.session.filters,
				recommendationId: id,
				recommendationCursor: this.cursor,
				limit: this.limit,
			} as Endpoints[Endpoint]['req']);
			if (this.session.id !== id || this.generation !== generation) return;
			if (items[10]) items[10]._shouldInsertAd_ = true;
			this.pushItems(items);
			if (this.committed?.session.id === id) this.committed.loadError = null;
			this.canFetchOlder.value = items.length === this.limit;
		} catch (error) {
			if (this.session.id !== id || this.generation !== generation) return;
			const code = (error as { code?: string } | null)?.code;
			this.loadError.value = code === 'RECOMMENDATION_EXPIRED' || code === 'INVALID_RECOMMENDATION_CURSOR' ? 'expired' : 'failed';
			if (this.committed?.session.id === id) this.committed.loadError = this.loadError.value;
			this.canFetchOlder.value = false;
		} finally {
			if (this.session.id === id && this.generation === generation) this.fetchingOlder.value = false;
		}
	}

	public override fetchNewer(): Promise<void> {
		return Promise.resolve();
	}

	public retry(): Promise<void> {
		if (this.loadError.value === 'expired') return this.reload();
		this.loadError.value = null;
		this.canFetchOlder.value = true;
		return this.fetchOlder();
	}
}

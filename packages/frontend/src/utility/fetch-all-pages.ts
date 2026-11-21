/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import type * as Misskey from 'misskey-js';
import type { PagedEndpoint } from '@/utility/paged-paginator.js';
import { misskeyApi } from '@/utility/misskey-api.js';

/** 选择器需要完整候选时，仍按公共协议分批读取。 */
export async function fetchAllPages<E extends PagedEndpoint>(endpoint: E, params: Misskey.Endpoints[E]['req'] = {} as Misskey.Endpoints[E]['req'], signal?: AbortSignal) {
	type Item = Misskey.Endpoints[E]['res']['items'][number];
	const items: Item[] = [];
	for (let page = 1; ; page++) {
		const request = { ...params, page, pageSize: 100 } as Misskey.Endpoints[E]['req'] & { i?: string | null };
		const result = await misskeyApi<Misskey.Endpoints[E]['res'], E, Misskey.Endpoints[E]['req'], Misskey.Endpoints[E]['res']>(endpoint, request, undefined, signal);
		items.push(...result.items);
		if (result.items.length === 0 || result.page * result.pageSize >= result.total) return items;
	}
}

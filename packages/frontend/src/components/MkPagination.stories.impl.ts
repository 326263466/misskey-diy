/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { ref, shallowRef } from 'vue';
import type { StoryObj } from '@storybook/vue3';
import MkPagination from './MkPagination.vue';
import type { IPagedPaginator } from '@/utility/paged-paginator.js';

export const Default = {
	render() {
		const paginator: IPagedPaginator<{ id: string }> = {
			kind: 'page',
			controls: null,
			items: shallowRef([{ id: '1' }, { id: '2' }]),
			total: ref(2), page: ref(1), pageSize: ref(20), fetching: ref(false), error: ref(false), loadMoreError: ref(false), hasMore: ref(false), computedParams: null,
			async reload() {}, async reset() {}, async setPage() {}, async setPageSize() {}, async loadMore() {}, invalidate() {},
		};
		return {
			components: { MkPagination },
			setup: () => ({ paginator }),
			template: '<MkPagination :paginator="paginator"><template #default="{items}"><div v-for="item in items" :key="item.id">{{item.id}}</div></template></MkPagination>',
		};
	},
} satisfies StoryObj<typeof MkPagination>;

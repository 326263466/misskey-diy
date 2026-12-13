/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { defineAsyncComponent, h, shallowRef } from 'vue';
import type { AsyncComponentLoader, Component } from 'vue';
import MkError from '@/components/global/MkError.vue';
import MkLoading from '@/components/global/MkLoading.vue';

export function defineAsyncSigninForm<T extends Component>(loader: AsyncComponentLoader<T>): T {
	const retryLoad = shallowRef<() => void>();
	return defineAsyncComponent({
		loader,
		suspensible: false,
		loadingComponent: () => retryLoad.value ? h(MkError, { onRetry: retryLoad.value }) : h(MkLoading),
		onError(_error, retry) {
			retryLoad.value = () => {
				retryLoad.value = undefined;
				retry();
			};
		},
	});
}

/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { formatPageTitle, getPageTitle } from 'i18n/const';
import { useHead } from '@unhead/vue';
import { instanceName } from '@@/js/config.js';
import { locale } from '@@/js/locale.js';
import * as Misskey from 'misskey-js';
import { inject, onActivated, onBeforeUnmount, provide, ref, toValue, watch } from 'vue';
import { DI } from './di.js';
import type { InjectionKey, MaybeRefOrGetter, Ref } from 'vue';
import type { Router } from '@/router.js';

export type PageMetadata = {
	title: string;
	subtitle?: string;
	icon?: string | null;
	avatar?: Misskey.entities.User | null;
	userName?: Misskey.entities.User | null;
	needWideArea?: boolean;
};

type PageMetadataGetter = () => PageMetadata;
type PageMetadataReceiver = (getter: PageMetadataGetter) => void;

const DOCUMENT_ROUTER_KEY: InjectionKey<Router> = Symbol('DocumentRouter');
const titleTemplate = (title: string | undefined) => formatPageTitle(title, instanceName);

const RECEIVER_KEY = Symbol('ReceiverKey');
const setReceiver = (v: PageMetadataReceiver): void => {
	provide<PageMetadataReceiver>(RECEIVER_KEY, v);
};
const getReceiver = (): PageMetadataReceiver | undefined => {
	return inject<PageMetadataReceiver>(RECEIVER_KEY);
};

const METADATA_KEY = Symbol('MetadataKey');
const setMetadata = (v: Ref<PageMetadata | null>): void => {
	provide<Ref<PageMetadata | null>>(METADATA_KEY, v);
};

export const definePage = (maybeRefOrGetterMetadata: MaybeRefOrGetter<PageMetadata>): void => {
	const metadataRef = ref(toValue(maybeRefOrGetterMetadata));
	const metadataGetter = () => metadataRef.value;
	const receiver = getReceiver();
	const active = inject(DI.pageActive, ref(true));
	const publish = () => { if (active.value) receiver?.(metadataGetter); };
	const router = inject(DI.router, null);
	const documentRouter = inject(DOCUMENT_ROUTER_KEY, null);
	const depth = inject(DI.routerCurrentDepth, 1);
	if (router && router === documentRouter) {
		// Inherit parent metadata; a child title wins regardless of KeepAlive activation order.
		useHead(() => active.value && metadataRef.value.title.trim()
			? { title: metadataRef.value.title, titleTemplate }
			: {}, { tagPriority: -depth });
	}

	// setup handler
	publish();

	// update handler
	onBeforeUnmount(watch(
		() => toValue(maybeRefOrGetterMetadata),
		(metadata) => {
			metadataRef.value = metadata;
			publish();
		},
		{ deep: true },
	));
	onActivated(publish);
	watch(active, value => { if (value) publish(); }, { flush: 'post' });

	provide(DI.pageMetadata, metadataRef);
};

export const provideMetadataReceiver = (receiver: PageMetadataReceiver): void => {
	setReceiver(receiver);
};

export const provideReactiveMetadata = (metadataRef: Ref<PageMetadata | null>): void => {
	setMetadata(metadataRef);
};

export function provideDocumentMetadata(current: Ref<PageMetadata | null>, router: Router): void {
	provide(DOCUMENT_ROUTER_KEY, router);
	// Every navigation starts with route metadata, even if its page has no definePage call.
	// Page metadata can then replace the label with a fetched content title.
	const defaultMetadata = (): PageMetadata => ({
		title: router.currentRef.value.route.notFound ? '404'
			: getPageTitle(router.currentRef.value._parsedRoute.fullPath, locale) ?? instanceName,
	});
	router.useListener('change', () => { current.value = defaultMetadata(); });
	provideMetadataReceiver(getMetadata => {
		current.value = getMetadata();
	});
	provideReactiveMetadata(current);
	// Keep the server title intact until metadata arrives; it already includes the site name.
	const serverTitle = window.document.title;
	const initialRoute = router.currentRef.value;
	current.value = defaultMetadata();
	useHead(() => {
		const keepServerTitle = router.currentRef.value === initialRoute && serverTitle.trim() && serverTitle !== instanceName;
		return {
			title: keepServerTitle ? serverTitle : defaultMetadata().title,
			titleTemplate: keepServerTitle ? null : titleTemplate,
		};
	}, { tagPriority: 'low' });
}

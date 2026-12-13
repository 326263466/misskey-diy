/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { formatPageTitle, getPageTitle } from 'i18n/const';
import { useHead } from '@unhead/vue';
import { instanceName } from '@@/js/config.js';
import { locale } from '@@/js/locale.js';
import * as Misskey from 'misskey-js';
import { computed, inject, onActivated, provide, ref, toValue, watch } from 'vue';
import { DI } from './di.js';
import { instance } from './instance.js';
import type { InjectionKey, MaybeRefOrGetter, Ref } from 'vue';
import type { Router } from '@/router.js';

export type PageMetadata = {
	title: string;
	documentTitle?: string | null;
	subtitle?: string;
	icon?: string | null;
	avatar?: Misskey.entities.User | null;
	userName?: Misskey.entities.User | null;
	needWideArea?: boolean;
};

type PageMetadataGetter = () => PageMetadata;
type PageMetadataReceiver = (getter: PageMetadataGetter, router: Router | null) => void;
const RECEIVER_KEY: InjectionKey<PageMetadataReceiver> = Symbol('ReceiverKey');

export function definePage(source: MaybeRefOrGetter<PageMetadata>): void {
	const metadata = computed(() => toValue(source));
	const receiver = inject(RECEIVER_KEY, null);
	const active = inject(DI.pageActive, ref(true));
	const router = inject(DI.router, null);
	const publish = () => { if (active.value) receiver?.(() => metadata.value, router); };
	watch([metadata, active], publish, { immediate: true, deep: true });
	onActivated(publish);
	provide(DI.pageMetadata, metadata);
}

export const provideMetadataReceiver = (receiver: PageMetadataReceiver): void => {
	provide(RECEIVER_KEY, receiver);
};

export const provideReactiveMetadata = (metadataRef: Ref<PageMetadata | null>): void => {
	provide(DI.pageMetadata, metadataRef);
};

export function provideDocumentMetadata(current: Ref<PageMetadata | null>, router: Router): void {
	const initial = window.document.querySelector<HTMLTitleElement>('title[data-page-title]');
	const initialPage = initial?.dataset.pageTitle;
	const initialTitle = initial?.textContent;
	const initialPath = window.location.pathname.replace(/\/+$/, '') || '/';
	const path = computed(() => router.currentRef.value._parsedRoute.fullPath.split(/[?#]/, 1)[0].replace(/\/+$/, '') || '/');
	const routeTitle = computed(() => {
		const route = router.currentRef.value;
		if (router.isNotFoundRoute()) return locale.notFound;
		if (route.route.name === 'guest-entry') return locale._authPage.welcomeTitle;
		if (initialPage != null && router.navigationRef.value.type === 'initial' && path.value === initialPath) return initialPage;
		return getPageTitle(path.value, locale, instance.articleCategories);
	});
	watch(() => {
		const route = router.currentRef.value;
		return route.route.name === 'user' ? `/@${route.props.get('acct')}` : path.value;
	}, () => {
		current.value = { title: routeTitle.value ?? '' };
	}, { immediate: true, flush: 'sync' });
	provideMetadataReceiver((getMetadata, owner) => {
		if (owner === router) current.value = getMetadata();
	});
	provideReactiveMetadata(current);
	useHead({
		title: () => router.isNotFoundRoute() ? locale.notFound : current.value?.documentTitle ?? routeTitle.value ?? current.value?.title,
		titleTemplate: title => title === initialPage && initialTitle ? initialTitle : formatPageTitle(title, instanceName),
	});
}

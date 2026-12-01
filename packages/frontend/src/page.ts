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
import { instance } from './instance.js';
import { getAccountSessionErrorReason } from '@/utility/account-session-error.js';
import { getApiErrorStatus } from '@/utility/misskey-api.js';
import type { InjectionKey, MaybeRefOrGetter, Ref } from 'vue';
import type { PathResolvedResult } from '@/lib/nirax.js';
import type { Router } from '@/router.js';

export type PageMetadata = {
	title: string;
	documentTitle?: string | null;
	standaloneTitle?: boolean;
	subtitle?: string;
	icon?: string | null;
	avatar?: Misskey.entities.User | null;
	userName?: Misskey.entities.User | null;
	needWideArea?: boolean;
};

export const notFoundPageMetadata: PageMetadata = {
	title: '404',
	standaloneTitle: true,
	icon: 'ti ti-alert-triangle',
};

type PageMetadataGetter = () => PageMetadata;
type PageMetadataReceiver = (getter: PageMetadataGetter) => void;

const DOCUMENT_ROUTER_KEY: InjectionKey<Router> = Symbol('DocumentRouter');
const initialDocumentTitle = window.document.querySelector('title')?.dataset.pageTitle;
const initialDocumentPath = window.location.pathname.replace(/\/+$/, '') || '/';

export function isNotFoundRoute(route: PathResolvedResult): boolean {
	return route.route.notFound === true || (route.child != null && isNotFoundRoute(route.child));
}

export function isStandaloneNotFoundRoute(route: PathResolvedResult): boolean {
	return !route.props.has('showLoginPopup') && isNotFoundRoute(route);
}

export function getPageResourceStatus(error: unknown, missingCode?: string | readonly string[]): number | undefined {
	if (error === 404) return 404;
	if (error == null || typeof error !== 'object') return;
	const code = 'code' in error && typeof error.code === 'string' ? error.code : '';
	// Session recovery and author/server sign-in prompts own their UI.
	if (getAccountSessionErrorReason(error) || ['LOGIN_REQUIRED', 'CREDENTIAL_REQUIRED', 'CONTENT_RESTRICTED_BY_USER', 'CONTENT_RESTRICTED_BY_SERVER'].includes(code)) return;
	const missing = missingCode == null ? code.startsWith('NO_SUCH_') : typeof missingCode === 'string' ? code === missingCode : missingCode.includes(code);
	if (missing) return 404;
	const status = getApiErrorStatus(error);
	return status != null && status >= 400 && status < 600 ? status : undefined;
}

export function usePageResourceError(source: MaybeRefOrGetter<unknown>, missingCode?: string | readonly string[]): void {
	const router = inject(DI.router, null);
	const report = inject(DI.reportPageStatus, null);
	const active = inject(DI.pageActive, null);
	if (!router || !report || !active) return;
	watch([() => toValue(source), active], ([value, visible]) => {
		const status = getPageResourceStatus(value, missingCode);
		if (visible && status != null) report(router, status);
	}, { immediate: true });
}

const RECEIVER_KEY = Symbol('ReceiverKey');
const setReceiver = (v: PageMetadataReceiver): void => {
	provide<PageMetadataReceiver>(RECEIVER_KEY, v);
};
const getReceiver = (): PageMetadataReceiver | undefined => {
	return inject<PageMetadataReceiver | undefined>(RECEIVER_KEY, undefined);
};

const METADATA_KEY = Symbol('MetadataKey');
const setMetadata = (v: Ref<PageMetadata | null>): void => {
	provide<Ref<PageMetadata | null>>(METADATA_KEY, v);
};

export const definePage = (maybeRefOrGetterMetadata: MaybeRefOrGetter<PageMetadata>, options: { titleForChildren?: boolean } = {}): void => {
	const metadataRef = ref(toValue(maybeRefOrGetterMetadata));
	const metadataGetter = () => metadataRef.value;
	const receiver = getReceiver();
	const active = inject(DI.pageActive, ref(true));
	const publish = () => { if (active.value) receiver?.(metadataGetter); };
	const router = inject(DI.router, null);
	const documentRouter = inject(DOCUMENT_ROUTER_KEY, null);
	const depth = inject(DI.routerCurrentDepth, 1);
	if (router && router === documentRouter) {
		let documentPath: string | undefined;
		let documentTitle: string | null | undefined;
		// A nested page owns its title; profile details inherit the user's name from their parent.
		useHead(() => {
			const metadata = metadataRef.value;
			if (!active.value) return {};
			if (!metadata.standaloneTitle && isNotFoundRoute(router.currentRef.value)) return {};
			const route = router.currentRef.value;
			let owner = route;
			for (let level = 1; level < depth && owner.child; level++) owner = owner.child;
			if (owner.child && !metadata.userName && !metadata.standaloneTitle && !options.titleForChildren) return {};
			const path = route._parsedRoute.fullPath.split('#')[0];
			if (path !== documentPath) {
				documentPath = path;
				documentTitle = undefined;
			}
			if (metadata.documentTitle !== undefined && metadata.documentTitle !== null) documentTitle = metadata.documentTitle;
			const title = metadata.documentTitle !== undefined ? documentTitle
				: metadata.standaloneTitle ? metadata.title
				: route.route.name === 'guest-entry' ? locale._authPage.welcomeTitle
				: getPageTitle(route._parsedRoute.fullPath, locale, instance.articleCategories) ?? metadata.title;
			if (title == null || (metadata.documentTitle === undefined && !title.trim())) return {};
			return { title };
		}, { tagPriority: -depth });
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
	const defaultMetadata = (): PageMetadata => {
		const route = router.currentRef.value;
		if (isNotFoundRoute(route)) return notFoundPageMetadata;
		if (route.route.name === 'guest-entry') return { title: locale._authPage.welcomeTitle };
		const path = route._parsedRoute.fullPath.split(/[?#]/, 1)[0].replace(/\/+$/, '') || '/';
		const initial = router.navigationRef.value.type === 'initial' && path === initialDocumentPath && initialDocumentTitle !== '404' ? initialDocumentTitle : undefined;
		return { title: initial ?? getPageTitle(path, locale, instance.articleCategories) ?? '' };
	};
	router.useListener('change', () => { current.value = defaultMetadata(); });
	provideMetadataReceiver(getMetadata => {
		current.value = getMetadata();
	});
	provideReactiveMetadata(current);
	current.value = defaultMetadata();
	useHead(() => {
		const metadata = defaultMetadata();
		const standalone = current.value?.standaloneTitle || metadata.standaloneTitle;
		return {
			title: metadata.title,
			titleTemplate: (title: string | undefined) => {
				if (standalone && title === '404') return '404';
				return formatPageTitle(title, instanceName);
			},
		};
	}, { tagPriority: 'low' });
}

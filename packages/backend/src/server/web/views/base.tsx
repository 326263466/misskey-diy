/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { formatPageTitle } from 'i18n/const';
import type { getPageTitleAudience } from 'i18n/const';
import { defaultDescription } from '@/server/web/views/_.js';
import { Splash } from '@/server/web/views/_splash.js';
import { resolveAppleTouchIcon, resolveBrandIcon } from '@/server/web/branding.js';
import type { CommonProps } from '@/server/web/views/_.js';
import type { PropsWithChildren, Children } from '@kitajs/html';

export function Layout(props: PropsWithChildren<CommonProps<{
	title?: string;
	notFound?: boolean;
	memberTitle?: { title: string; pageTitle?: string; audience?: ReturnType<typeof getPageTitleAudience> };
	noindex?: boolean;
	desc?: string;
	img?: string;
	serverErrorImageUrl?: string;
	infoImageUrl?: string;
	notFoundImageUrl?: string;
	metaJson?: string;
	clientCtxJson?: string;

	descSlot?: Children;
	metaSlot?: Children;
	ogSlot?: Children;
}>>) {
	const now = Date.now();

	// 変数名をsafeで始めることでエラーをスキップ
	const safeMetaJson = props.metaJson;
	const safeClientCtxJson = props.clientCtxJson;

	return (
		<>
			{'<!DOCTYPE html>'}
			<html lang={props.lang} data-page-language={props.lang}>
				<head>
					<meta charset="UTF-8" />
					<meta name="application-name" content={props.instanceName} />
					<meta name="referer" content="origin" />
					<meta name="theme-color" content={props.themeColor ?? '#86b300'} />
					<meta name="theme-color-orig" content={props.themeColor ?? '#86b300'} />
					<meta property="og:site_name" content={props.instanceName} />
					<meta property="instance_url" content={props.instanceUrl} />
					<meta name="viewport" content="width=device-width, initial-scale=1, minimum-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover" />
					<meta name="format-detection" content="telephone=no,date=no,address=no,email=no,url=no" />
					<link rel="icon" href={resolveBrandIcon(props.icon)} />
					<link rel="apple-touch-icon" href={resolveAppleTouchIcon(props.appleTouchIcon, props.icon)} />
					<link rel="manifest" href="/manifest.json" />
					<link rel="search" type="application/opensearchdescription+xml" title={props.instanceName} href={`${props.config.url}/opensearch.xml`} />
					{props.serverErrorImageUrl != null ? <link rel="prefetch" as="image" href={props.serverErrorImageUrl} /> : null}
					{props.infoImageUrl != null ? <link rel="prefetch" as="image" href={props.infoImageUrl} /> : null}
					{props.notFoundImageUrl != null ? <link rel="prefetch" as="image" href={props.notFoundImageUrl} /> : null}

					{props.frontendViteFiles == null ? <script type="module" src="/vite/@vite/client"></script> : null}

					{(props.frontendViteFiles?.css ?? []).map((href) => (
						<link rel="stylesheet" href={`/vite/${href}`} />
					))}

					<title safe data-page-title={props.notFound ? '404' : props.title ?? ''} data-member-title={props.memberTitle?.title} data-member-page-title={props.memberTitle?.pageTitle} data-audience={props.memberTitle?.audience}>{props.notFound ? '404' : formatPageTitle(props.title, props.instanceName)}</title>
					{props.memberTitle ? <script>{`
						try {
							const account = JSON.parse(localStorage.getItem('account'));
							if (account) {
								const title = document.querySelector('title');
								const audience = title.dataset.audience;
								const show = audience === 'moderator' ? account.isAdmin || account.isModerator
									: audience === 'admin' ? account.isAdmin
									: audience === 'emojis' ? account.isAdmin || account.policies?.canManageCustomEmojis
									: audience === 'decorations' ? account.isAdmin || account.policies?.canManageAvatarDecorations
									: audience === 'chat' ? account.policies?.chatAvailability !== 'unavailable' : true;
								const adminPage = location.pathname === '/admin' || location.pathname.startsWith('/admin/');
								const allowed = show && (!adminPage || account.isAdmin || account.isModerator);
								title.textContent = allowed ? title.dataset.memberTitle : '404';
								title.dataset.pageTitle = allowed ? title.dataset.memberPageTitle || '' : '404';
							}
						} catch {}
					`}</script> : null}

					{props.noindex ? <meta name="robots" content="noindex" /> : null}

					{props.descSlot ?? (props.desc != null ? <meta name="description" content={props.desc || defaultDescription} /> : null)}

					{props.metaSlot}

					{props.ogSlot ?? (
						<>
							<meta property="og:title" content={props.instanceName} />
							<meta property="og:description" content={props.desc || defaultDescription} />
							{props.img != null ? <meta property="og:image" content={props.img} /> : null}
							<meta property="twitter:card" content="summary" />
						</>
					)}

					{props.frontendBootloaderCss != null ? <style safe>{props.frontendBootloaderCss}</style> : <link rel="stylesheet" href="/vite/loader/style.css" />}

					<script>
						const VERSION = '{props.version}';
						const CLIENT_ENTRY = {JSON.stringify(props.frontendViteFiles?.entryJs ?? null)};
						const LANGS = {JSON.stringify(props.langs)};
					</script>

					{safeMetaJson != null ? <script type="application/json" id="misskey_meta" data-generated-at={now}>{safeMetaJson}</script> : null}
					{safeClientCtxJson != null ? <script type="application/json" id="misskey_clientCtx" data-generated-at={now}>{safeClientCtxJson}</script> : null}

					{props.frontendBootloaderJs != null ? <script>{props.frontendBootloaderJs}</script> : <script src="/vite/loader/boot.js"></script>}
				</head>
				<body>
					<noscript>
						<p>
							请启用 JavaScript<br />
							Please turn on your JavaScript
						</p>
					</noscript>
					<template id="splash-template"><Splash icon={props.icon} /></template>
					{props.children}
				</body>
			</html>
		</>
	);
}

export { Layout as BasePage };


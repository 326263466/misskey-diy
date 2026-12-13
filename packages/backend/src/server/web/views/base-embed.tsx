/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import locales from 'i18n';
import { DocumentTitle } from '@/server/web/views/_title.js';
import type { CommonProps } from '@/server/web/views/_.js';
import { DEFAULT_FAVICON_PNG_URL, DEFAULT_FAVICON_URL, resolveAppleTouchIcon, resolveBrandIcon } from '@/server/web/branding.js';
import type { PropsWithChildren, Children } from '@kitajs/html';

export function BaseEmbed(props: PropsWithChildren<CommonProps<{
	title?: string;
	noindex?: boolean;
	desc?: string;
	img?: string;
	serverErrorImageUrl?: string;
	infoImageUrl?: string;
	notFoundImageUrl?: string;
	metaJson?: string;
	embedCtxJson?: string;

	metaSlot?: Children;
}>>) {
	const now = Date.now();

	// 変数名をsafeで始めることでエラーをスキップ
	const safeMetaJson = props.metaJson;
	const safeEmbedCtxJson = props.embedCtxJson;

	return (
		<>
			{'<!DOCTYPE html>'}
			<html lang={props.lang}>
				<head>
					<meta charset="UTF-8" />
					<DocumentTitle pageTitle={props.title ?? locales[props.lang].notFound} siteName={props.instanceName} bootErrorTitle={locales[props.lang]._bootErrors.title} />
					<meta name="application-name" content={props.instanceName} />
					<meta name="referer" content="origin" />
					<meta name="theme-color" content={props.themeColor ?? '#1e80ff'} />
					<meta name="theme-color-orig" content={props.themeColor ?? '#1e80ff'} />
					<meta property="og:site_name" content={props.instanceName} />
					<meta property="instance_url" content={props.instanceUrl} />
					<meta name="viewport" content="width=device-width, initial-scale=1, minimum-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover" />
					<meta name="format-detection" content="telephone=no,date=no,address=no,email=no,url=no" />
					{props.icon?.trim() ? (
						<link rel="icon" href={resolveBrandIcon(props.icon)} />
					) : (
						<>
							<link rel="icon" href={DEFAULT_FAVICON_URL} sizes="any" />
							<link rel="icon" type="image/svg+xml" href={resolveBrandIcon(props.icon)} />
							<link rel="icon" type="image/png" sizes="64x64" href={DEFAULT_FAVICON_PNG_URL} />
						</>
					)}
					<link rel="apple-touch-icon" href={resolveAppleTouchIcon(props.appleTouchIcon, props.icon)} />

					{props.frontendEmbedViteFiles == null ? <script type="module" src="/embed_vite/@vite/client"></script> : null}

					{(props.frontendEmbedViteFiles?.css ?? []).map((href) => (
						<link rel="stylesheet" href={`/embed_vite/${href}`} />
					))}

					{props.metaSlot}

					<meta name="robots" content="noindex" />

					{props.frontendEmbedBootloaderCss != null ? <style safe>{props.frontendEmbedBootloaderCss}</style> : <link rel="stylesheet" href="/embed_vite/loader/style.css" />}

					<script>
						const VERSION = '{props.version}';
						const CLIENT_ENTRY = {JSON.stringify(props.frontendEmbedViteFiles?.entryJs ?? null)};
						const LANGS = {JSON.stringify(props.langs)};
					</script>

					{safeMetaJson != null ? <script type="application/json" id="misskey_meta" data-generated-at={now}>{safeMetaJson}</script> : null}
					{safeEmbedCtxJson != null ? <script type="application/json" id="misskey_embedCtx" data-generated-at={now}>{safeEmbedCtxJson}</script> : null}

					{props.frontendEmbedBootloaderJs != null ? <script>{props.frontendEmbedBootloaderJs}</script> : <script src="/embed_vite/loader/boot.js"></script>}
				</head>
				<body>
					<noscript>
						<p>
							请启用 JavaScript<br />
							Please turn on your JavaScript
						</p>
					</noscript>
					{props.children}
				</body>
			</html>
		</>
	);
}


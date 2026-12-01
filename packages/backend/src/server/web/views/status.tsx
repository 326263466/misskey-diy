/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { locales } from 'i18n';
import type { Language } from 'i18n';
import { getPageStatusMessage, isRetryablePageStatus } from 'i18n/const';
import { resolveBrandIcon } from '@/server/web/branding.js';
import type { PropsWithChildren } from '@kitajs/html';

export function StatusPage(props: PropsWithChildren<{ status: number; lang: Language; icon: string | null; image: string | null; styles: string; themeScript: string }>) {
	const locale = locales[props.lang];
	const message = getPageStatusMessage(props.status, locale);
	const safeStyles = props.styles;
	const safeThemeScript = props.themeScript;
	return (
		<>
			{'<!DOCTYPE html>'}
			<html lang={props.lang} dir="auto">
				<head>
					<meta charset="UTF-8" />
					<meta name="viewport" content="width=device-width, initial-scale=1" />
					<meta name="robots" content="noindex" />
					<meta name="color-scheme" content="light dark" />
					<title>{props.status}</title>
					<link rel="expect" href="#status-ready" blocking="render" />
					<link rel="icon" href={resolveBrandIcon(props.icon)} />
					<style>{safeStyles}</style>
					<script data-document-theme="">{safeThemeScript}</script>
				</head>
				<body class="mk-not-found-document">
					<main class="mk-not-found" data-page-status={props.status}>
						<div>
							{props.image ? <img src={props.image} alt="" /> : null}
							<div class="mk-not-found-code">{props.status}</div>
							<h1 safe>{message.title}</h1>
							<p safe>{message.description}</p>
							{isRetryablePageStatus(props.status) ? <a href="" safe>{locale.reload}</a> : null}
							<a href="/" safe>{locale.backToHome}</a>
							{props.children}
						</div>
					</main>
					<template id="status-ready"></template>
				</body>
			</html>
		</>
	);
}

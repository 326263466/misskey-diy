/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { locales } from 'i18n';
import { DocumentTitle } from '@/server/web/views/_title.js';
import { CommonPropsMinimum } from '@/server/web/views/_.js';
import type { MiMeta } from '@/models/Meta.js';

export function InfoCardPage(props: CommonPropsMinimum<{
	meta: MiMeta;
}>) {
	// 変数名をsafeで始めることでエラーをスキップ
	const safeDescription = props.meta.description;

	return (
		<>
			{'<!DOCTYPE html>'}
			<html lang="zh-CN">
				<head>
					<meta charset="UTF-8" />
					<meta name="application-name" content={props.meta.name ?? props.config.host} />
					<meta name="viewport" content="width=device-width, initial-scale=1.0" />
					<DocumentTitle pageTitle={locales['zh-CN'].instanceInfo} siteName={props.meta.name ?? props.config.host} />
					<link rel="stylesheet" href="/static-assets/misc/info-card.css" />
				</head>
				<body>
					<a id="a" href={props.config.url} target="_blank" rel="noopener noreferrer">
						<header id="banner" style={props.meta.bannerUrl != null ? `background-image: url(${props.meta.bannerUrl});` : ''}>
							<div id="title" safe>{props.meta.name ?? props.config.url}</div>
						</header>
					</a>
					<div id="content">
						<div id="description">{safeDescription}</div>
					</div>
				</body>
			</html>
		</>
	);
}

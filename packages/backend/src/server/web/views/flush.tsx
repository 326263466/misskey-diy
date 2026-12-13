/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { locales } from 'i18n';
import { DocumentTitle } from '@/server/web/views/_title.js';

export function FlushPage(props: { instanceName: string }) {
	return (
		<>
			{'<!DOCTYPE html>'}
			<html lang="zh-CN">
				<head>
					<meta charset="UTF-8" />
					<DocumentTitle pageTitle={locales['zh-CN'].clearCache} siteName={props.instanceName} />
				</head>
				<body>
					<div id="msg"></div>
					<script src="/static-assets/misc/flush.js"></script>
				</body>
			</html>
		</>
	);
}

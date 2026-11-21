/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { locales } from 'i18n';
import { formatPageTitle } from 'i18n/const';
export function FlushPage(props: { instanceName: string }) {
	return (
		<>
			{'<!DOCTYPE html>'}
			<html lang="zh-CN">
				<head>
					<meta charset="UTF-8" />
					<title safe>{formatPageTitle(locales['zh-CN'].clearCache, props.instanceName)}</title>
				</head>
				<body>
					<div id="msg"></div>
					<script src="/static-assets/misc/flush.js"></script>
				</body>
			</html>
		</>
	);
}

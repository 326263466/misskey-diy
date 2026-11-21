/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { formatPageTitle } from 'i18n/const';
export function ApiDocPage(props: { instanceName: string }) {
	return (
		<>
			{'<!DOCTYPE html>'}
			<html lang="zh-CN">
				<head>
					<meta charset="UTF-8" />
					<title safe>{formatPageTitle('API', props.instanceName)}</title>
					<meta name="viewport" content="width=device-width, initial-scale=1" />
					<style>
						{`body { margin: 0; padding: 0; }`}
					</style>
				</head>
				<body>
					<script id="api-reference" data-url="/api.json"></script>
					<script src="https://cdn.jsdelivr.net/npm/@scalar/api-reference"></script>
				</body>
			</html>
		</>
	);
}

/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { DocumentTitle } from '@/server/web/views/_title.js';

export function BiosPage(props: {
	instanceName: string;
	version: string;
}) {
	return (
		<>
			{'<!DOCTYPE html>'}
			<html lang="zh-CN">
				<head>
					<meta charset="UTF-8" />
					<DocumentTitle pageTitle="修复工具" siteName={props.instanceName} />
					<link rel="stylesheet" href="/static-assets/misc/bios.css" />
				</head>

				<body>
					<header>
						<h1 safe>Repair Tool {props.version}</h1>
					</header>
					<main>
						<div class="tabs">
							<button id="ls">edit local storage</button>
						</div>
						<div id="content"></div>
					</main>
					<script src="/static-assets/misc/bios.js"></script>
				</body>
			</html>
		</>
	);
}

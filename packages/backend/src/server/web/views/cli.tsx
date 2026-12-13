/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { DocumentTitle } from '@/server/web/views/_title.js';

export function CliPage(props: {
	instanceName: string;
	version: string;
}) {
	return (
		<>
			{'<!DOCTYPE html>'}
			<html lang="zh-CN">
				<head>
					<meta charset="UTF-8" />
					<DocumentTitle pageTitle="命令行工具" siteName={props.instanceName} />

					<link rel="stylesheet" href="/static-assets/misc/cli.css" />
				</head>

				<body>
					<header>
						<h1 safe>CLI {props.version}</h1>
					</header>
					<main>
						<div id="form">
							<textarea id="text"></textarea>
							<button id="submit">Submit</button>
						</div>
						<div id="tl"></div>
					</main>
					<script src="/static-assets/misc/cli.js"></script>
				</body>
			</html>
		</>
	);
}

/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { locales } from 'i18n';
import { StatusPage } from './status.js';

export function ErrorPage(props: Parameters<typeof StatusPage>[0] & { code: string; id: string }) {
	const messages = locales[props.lang]._bootErrors;
	return (
		<StatusPage {...props}>
			<p safe>{messages.serverError}</p>
			<div id="errors">
				<code safe>ERROR CODE: {props.code}<br />ERROR ID: {props.id}</code>
			</div>
			<details>
				<summary safe>{messages.otherOption}</summary>
				<p safe>{messages.solution}</p>
				<ul>
					<li safe>{messages.solution1}</li>
					<li safe>{messages.solution2}</li>
					<li safe>{messages.solution3}</li>
					<li safe>{messages.solution4}</li>
				</ul>
				<a href="/flush" safe>{messages.otherOption1}</a>
				<a href="/cli" safe>{messages.otherOption2}</a>
				<a href="/bios" safe>{messages.otherOption3}</a>
			</details>
		</StatusPage>
	);
}

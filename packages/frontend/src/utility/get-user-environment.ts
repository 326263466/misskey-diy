/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { parseClientHints, parseUserAgent } from '@@/js/parse-user-agent.js';
import type { UserAgentClientHints } from '@@/js/parse-user-agent.js';

export type UserEnvironment = {
	os: string | null;
	browser: string | null;
	userAgent: string;
	screenWidth: number;
	screenHeight: number;
	viaGetHighEntropyValues: true;
} | {
	userAgent: string;
	screenWidth: number;
	screenHeight: number;
	viaGetHighEntropyValues: false;
};

export async function getUserAgentClientHints(signal?: AbortSignal): Promise<UserAgentClientHints | null> {
	signal?.throwIfAborted();
	const uaData = (navigator as Navigator & {
		userAgentData?: { getHighEntropyValues: (hints: string[]) => Promise<unknown>; };
	}).userAgentData;
	if (uaData == null) return null;

	const hintsPromise = Promise.resolve()
		.then(() => uaData.getHighEntropyValues(['fullVersionList', 'platformVersion']))
		.then(parseClientHints)
		.catch(() => null);
	if (signal == null) return hintsPromise;
	// 高熵查询本身不能取消；取消登录时仍需立即结束请求，并移除监听。
	return new Promise((resolve, reject) => {
		const onAbort = () => reject(signal.reason);
		signal.addEventListener('abort', onAbort, { once: true });
		if (signal.aborted) {
			signal.removeEventListener('abort', onAbort);
			onAbort();
			return;
		}
		void hintsPromise.then(hints => {
			signal.removeEventListener('abort', onAbort);
			resolve(hints);
		});
	});
}

export async function getUserEnvironment(): Promise<UserEnvironment> {
	const hints = await getUserAgentClientHints();
	if (hints != null) {
		const { os, browser } = parseUserAgent(navigator.userAgent, hints);
		return {
			os,
			browser,
			userAgent: navigator.userAgent,
			screenWidth: window.innerWidth,
			screenHeight: window.innerHeight,
			viaGetHighEntropyValues: true,
		};
	}
	return getViaUa();
}

function getViaUa(): UserEnvironment {
	return {
		userAgent: navigator.userAgent,
		screenWidth: window.innerWidth,
		screenHeight: window.innerHeight,
		viaGetHighEntropyValues: false,
	};
}

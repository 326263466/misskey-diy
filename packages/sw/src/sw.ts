/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { get, set } from 'idb-keyval';
import { formatPageTitle } from 'i18n/const';
import * as Misskey from 'misskey-js';
import refreshIcon from '@@/icons/refresh.svg';
import { FETCH_TIMEOUT_MS } from '@/const.js';
import type { PushNotificationDataMap } from '@/types.js';
import type { I18n } from '@@/js/i18n.js';
import type { Locale } from 'i18n';
import { createEmptyNotification, createNotification } from '@/scripts/create-notification.js';
import { swLang } from '@/scripts/lang.js';
import * as swos from '@/scripts/operations.js';

async function respondToNavigation(request: Request): Promise<Response> {
	const controller = new AbortController();
	const timeout = globalThis.setTimeout(() => {
		controller.abort('navigation-timeout');
	}, FETCH_TIMEOUT_MS);

	try {
		const response = await fetch(request, { signal: controller.signal });

		if (response?.status && response.status < 500) return response;
		if (response?.type === 'opaqueredirect') return response;
	} catch (error) {
		if (_DEV_) {
			console.warn('navigation fetch failed; showing offline page', error);
		}
	} finally {
		globalThis.clearTimeout(timeout);
	}

	// Only show offline page when network request actually fails
	const html = await offlineContentHTML();
	return new Response(html, {
		status: 200,
		headers: {
			'content-type': 'text/html',
		},
	});
}

async function offlineContentHTML() {
	let i18n: Partial<I18n<Locale>>;
	try {
		i18n = await (swLang.i18n ?? await swLang.fetchLocale()) as Partial<I18n<Locale>>;
	} catch {
		i18n = {};
	}

	const messages = {
		title: i18n.ts?._offlineScreen.title ?? 'Connection unavailable',
		header: i18n.ts?._offlineScreen.header ?? 'Unable to connect to the server',
		description: i18n.ts?._offlineScreen.description ?? '',
		reload: i18n.ts?.reload ?? 'Reload',
	};
	const escapeHtml = (value: string) => value.replace(/[&<>"']/g, character => ({
		'&': '&amp;',
		'<': '&lt;',
		'>': '&gt;',
		'"': '&quot;',
		"'": '&#39;',
	}[character] ?? character));
	const descriptionMarkup = messages.description.length > 0
		? `<p class="description">${escapeHtml(messages.description)}</p>`
		: '';
	const pageLang = await swLang.lang.catch(() => 'zh-CN');
	const siteName = await get<string>('siteName').catch(() => undefined);

	return `<!DOCTYPE html>
<html lang="${escapeHtml(pageLang)}">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="theme-color" content="#f2f3f5">
<title>${escapeHtml(formatPageTitle(messages.title, siteName || location.host))}</title>
<style>
:root {
	color-scheme: light;
	--background: #f3f8fc;
	--silver: #c9dce9;
	--foreground: #10243e;
	--muted: #526b83;
	--accent: #145fe6;
	--cyan: #35c8e8;
	--ease: cubic-bezier(.22, 1, .36, 1);
}
* { box-sizing: border-box; }
html {
	min-width: 320px;
	background: var(--background);
}
body {
	position: relative;
	margin: 0;
	min-height: 100vh;
	min-height: 100svh;
	overflow-x: hidden;
	background:
		radial-gradient(ellipse at 85% 8%, rgba(84, 174, 242, .12), transparent 52%),
		linear-gradient(135deg, #fcfdff, var(--background) 56%, var(--silver));
	color: var(--foreground);
	font-family: "Avenir Next", "Aptos", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif;
	line-height: 1.6;
	-webkit-font-smoothing: antialiased;
}
.page::before {
	content: "";
	position: fixed;
	z-index: 0;
	inset: 0;
	pointer-events: none;
	background:
		linear-gradient(0deg, rgba(244, 249, 253, .66), transparent 18%),
		linear-gradient(120deg, rgba(244, 249, 253, .96) 12%, rgba(244, 249, 253, .7) 34%, transparent 66%);
}
.page {
	position: relative;
	z-index: 1;
	isolation: isolate;
	width: 100%;
	min-height: 100vh;
	min-height: 100svh;
	padding: 48px clamp(28px, 8vw, 120px) 0;
	display: grid;
	grid-template-rows: minmax(min-content, 1fr) auto;
}
.content {
	position: relative;
	align-self: center;
	justify-self: center;
	width: min(1040px, 100%);
	margin: -10svh 0 0;
	padding: 40px 0 64px;
	text-align: left;
}
.signal {
	/* 固定曲面边界，光谱单独平移，避免大面积背景逐帧重绘。 */
	position: fixed;
	z-index: -1;
	left: -10vw;
	top: 52svh;
	width: 130vw;
	height: max(88svh, 50vw);
	overflow: hidden;
	border-radius: 50% 50% 0 0 / 31svh 31svh 0 0;
	background: var(--silver);
	transform: rotate(-11deg);
	pointer-events: none;
}
.signal::before,
.signal::after {
	content: "";
	position: absolute;
	inset: 0;
}
.signal::before {
	right: -960px;
	background: linear-gradient(90deg, var(--silver), #e6f1f8 13%, #4a8cf0 26%, var(--accent) 39%, #319edc 49%, #b6d3e6 64%, #f2faff 73%, var(--cyan) 78%, #afeaf5 82%, #e6f1f8 86%, var(--silver)) 0 0 / 960px 100% repeat-x;
	will-change: transform;
	animation: light-flow 24s linear infinite;
}
.signal::after {
	background: linear-gradient(174deg, rgba(245, 250, 254, .8), rgba(235, 246, 253, .38) 10%, transparent 29%, rgba(12, 63, 125, .1) 65%, rgba(235, 248, 255, .52) 92%);
}
h1 {
	max-width: 9em;
	margin: 0;
	font-family: "Avenir Next", "DengXian", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif;
	font-size: clamp(2.5rem, 4.8vw, 4.5rem);
	font-weight: 500;
	letter-spacing: -.035em;
	line-height: 1.45;
	line-break: strict;
	text-wrap: balance;
	overflow-wrap: anywhere;
}
.description {
	max-width: 30em;
	margin: 24px 0 0;
	color: var(--muted);
	font-size: 1rem;
	line-height: 1.9;
	text-wrap: pretty;
}
.retry {
	display: inline-flex;
	align-items: center;
	justify-content: center;
	gap: .625rem;
	min-width: 9.5rem;
	min-height: 3.125rem;
	max-width: 100%;
	margin-top: 2rem;
	padding: .8125rem 1.625rem;
	border: .0625rem solid rgba(15, 67, 169, .18);
	border-radius: 999rem;
	background: var(--accent);
	color: #fff;
	font: inherit;
	font-size: .9375rem;
	font-weight: 500;
	line-height: 1.3;
	cursor: pointer;
	box-shadow: inset 0 .0625rem 0 rgba(255, 255, 255, .12);
	transition:
		background-color .2s ease,
		transform .2s var(--ease);
	-webkit-tap-highlight-color: transparent;
}
.retry svg {
	width: 1.0625rem;
	height: 1.0625rem;
	flex: none;
}
@media (hover: hover) and (pointer: fine) {
	.retry:hover {
		background-color: #0e4ec4;
		transform: translateY(-.0625rem);
	}
}
.retry:active {
	transform: translateY(.0625rem);
}
.retry:focus-visible {
	outline: .1875rem solid var(--accent);
	outline-offset: .25rem;
}
.foot {
	position: relative;
	z-index: 1;
	justify-self: center;
	width: min(1040px, 100%);
	padding: 20px 0 28px;
	color: var(--foreground);
	font-size: 12px;
	letter-spacing: .02em;
	text-align: left;
}
.version {
	font-variant-numeric: tabular-nums;
}
@keyframes light-flow {
	/* 光谱平移一个完整周期，不回跳，也不淡出。 */
	from { transform: translate3d(0, 0, 0); }
	to { transform: translate3d(-960px, 0, 0); }
}
@media (max-width: 760px) {
	.signal {
		left: -20vw;
		top: 59svh;
		width: 180vw;
		height: max(72svh, 65vw);
		border-radius: 50% 50% 0 0 / 25svh 25svh 0 0;
		transform: rotate(-17deg);
	}
	.page::before {
		background:
			linear-gradient(0deg, rgba(244, 249, 253, .66), transparent 18%),
			linear-gradient(180deg, rgba(244, 249, 253, .92) 8%, rgba(244, 249, 253, .64) 35%, transparent 74%);
	}
	.page {
		padding: 28px 28px 0;
	}
	.content {
		margin-top: -13svh;
		padding: 28px 0 40px;
	}
	h1 {
		max-width: 6.8em;
		font-size: clamp(2.25rem, 9.6vw, 3.75rem);
		letter-spacing: -.035em;
	}
	.description {
		max-width: 24em;
		margin-top: 22px;
		font-size: .9375rem;
	}
	.retry {
		gap: .5rem;
		min-width: 8.5rem;
		min-height: 2.75rem;
		margin-top: 1.75rem;
		padding: .6875rem 1.375rem;
		font-size: .875rem;
	}
	.retry svg { width: 1rem; height: 1rem; }
	.foot { padding: 18px 0 24px; }
}
@media (max-height: 480px) and (min-width: 761px) {
	.page { padding-top: 24px; }
	.content { margin-top: 0; padding: 20px 0 28px; }
	h1 { font-size: 2.75rem; }
	.description { margin-top: 16px; }
	.retry { margin-top: 1.25rem; }
}
@media (prefers-reduced-motion: reduce) {
	*, *::before, *::after {
		animation: none !important;
		transition: none !important;
		scroll-behavior: auto !important;
	}
	.signal::before { will-change: auto; }
	.retry:active, .retry:hover { transform: none; }
}
</style>
</head>
<body>
<main class="page" aria-labelledby="title">
	<section class="content">
		<div class="signal" aria-hidden="true"></div>
		<h1 id="title">${escapeHtml(messages.header)}</h1>
		${descriptionMarkup}
		<button class="retry" id="retry" type="button">
		${refreshIcon}
		<span>${escapeHtml(messages.reload)}</span>
		</button>
	</section>
	<footer class="foot">
		<span class="version">v${_VERSION_}</span>
	</footer>
</main>
<script>
(() => {
	const retry = document.getElementById('retry');
	let refreshing = false;
	let active = true;
	let request = null;
	retry.addEventListener('click', () => location.reload());
	async function checkServer() {
		if (!active || refreshing || request) return;
		const controller = new AbortController();
		request = controller;
		const timeout = setTimeout(() => controller.abort(), ${FETCH_TIMEOUT_MS});
		try {
			const response = await fetch('/api/meta', { method: 'POST', body: '{}', cache: 'no-store', credentials: 'same-origin', headers: { 'content-type': 'application/json', 'cache-control': 'no-cache' }, signal: controller.signal });
			if (active && response.ok) { refreshing = true; location.reload(); }
		} catch {} finally {
			clearTimeout(timeout);
			request = null;
		}
	}
	const connectionTimer = setInterval(checkServer, 2500);
	window.addEventListener('online', checkServer);
	window.addEventListener('pagehide', () => {
		active = false;
		clearInterval(connectionTimer);
		window.removeEventListener('online', checkServer);
		request?.abort();
	}, { once: true });
	checkServer();
})();
</script>
</body>
</html>`;
}

globalThis.addEventListener('install', (ev) => {
	// 离线页是导航失败时才会显示，更新后立即接管才能避免继续返回旧页面。
	ev.waitUntil(globalThis.skipWaiting());

	// 次の問題が発生するため、ServiceWorkerAutoPreload をオプトアウトする必要がある
	// ルールを1つでも登録すればオプトアウトされる
	// https://issues.chromium.org/issues/466790291
	if ('addRoutes' in ev) {
		// doc: https://developer.mozilla.org/en-US/docs/Web/API/InstallEvent/addRoutes
		const addRoutes = (rules: unknown) => (ev.addRoutes as (rules: unknown) => Promise<void>).call(ev, rules);

		// doc: https://developer.mozilla.org/ja/docs/Web/API/URLPattern
		const anyUrl = new URLPattern({});
		const urlEndsWithSlash = new URLPattern({ pathname: '*/', search: '' });

		ev.waitUntil(addRoutes([
			{ condition: { requestMode: 'navigate' }, source: 'fetch-event' },
			// fetchハンドラーはURLが/で終わるリクエストもHTMLとして扱う (クエリが付くと/では終わらない)
			{ condition: { urlPattern: urlEndsWithSlash }, source: 'fetch-event' },
			// ルールは先に一致したものが優先されるので、これは上記以外のすべてに当たる
			{ condition: { urlPattern: anyUrl }, source: 'network' },
		]).catch(() => addRoutes({
			// 上記のルールを受け付けないブラウザでも、オプトアウトは維持する
			condition: { urlPattern: anyUrl },
			source: 'fetch-event',
		})).catch(() => {
			// ルールの登録に失敗してもインストールは止めない
		}));
	}
});

globalThis.addEventListener('activate', ev => {
	ev.waitUntil(
		caches.keys()
			.then(cacheNames => Promise.all(
				cacheNames
					.filter((v) => v !== swLang.cacheName)
					.map(name => caches.delete(name)),
			))
			.then(() => globalThis.clients.claim()),
	);
});

globalThis.addEventListener('fetch', ev => {
	let isHTMLRequest = false;
	if (ev.request.headers.get('sec-fetch-dest') === 'document') {
		isHTMLRequest = true;
	} else if (ev.request.headers.get('accept')?.includes('/html')) {
		isHTMLRequest = true;
	} else if (ev.request.url.endsWith('/')) {
		isHTMLRequest = true;
	}

	if (!isHTMLRequest) return;
	ev.respondWith(respondToNavigation(ev.request));
});

globalThis.addEventListener('push', ev => {
	// クライアント取得
	ev.waitUntil(globalThis.clients.matchAll({
		includeUncontrolled: true,
		type: 'window',
	}).then(async () => {
		const data: PushNotificationDataMap[keyof PushNotificationDataMap] = ev.data?.json();

		switch (data.type) {
			// case 'driveFileCreated':
			case 'notification':
			case 'unreadAntennaNote':
			case 'newChatMessage':
				// 1日以上経過している場合は無視
				if (Date.now() - data.dateTime > 1000 * 60 * 60 * 24) break;

				return createNotification(data);
			case 'readAllNotifications':
				await globalThis.registration.getNotifications()
					.then(notifications => notifications.forEach(n => n.tag !== 'read_notification' && n.close()));
				break;
		}

		await createEmptyNotification();
		return;
	}));
});

globalThis.addEventListener('notificationclick', (ev: ServiceWorkerGlobalScopeEventMap['notificationclick']) => {
	ev.waitUntil((async (): Promise<void> => {
		if (_DEV_) {
			console.log('notificationclick', ev.action, ev.notification.data);
		}

		const { action, notification } = ev;
		const data: PushNotificationDataMap[keyof PushNotificationDataMap] = notification.data ?? {};
		const { userId: loginId } = data;
		let client: WindowClient | null = null;

		switch (data.type) {
			case 'notification':
				switch (action) {
					case 'follow':
						if ('userId' in data.body) await swos.api('following/create', loginId, { userId: data.body.userId });
						break;
					case 'showUser':
						if ('user' in data.body) client = await swos.openUser(Misskey.acct.toString(data.body.user), loginId);
						break;
					case 'reply':
						if ('note' in data.body) client = await swos.openPost({ reply: data.body.note }, loginId);
						break;
					case 'renote':
						if ('note' in data.body) await swos.api('notes/create', loginId, { renoteId: data.body.note.id });
						break;
					case 'accept':
						switch (data.body.type) {
							case 'receiveFollowRequest':
								await swos.api('following/requests/accept', loginId, { userId: data.body.userId });
								break;
						}
						break;
					case 'reject':
						switch (data.body.type) {
							case 'receiveFollowRequest':
								await swos.api('following/requests/reject', loginId, { userId: data.body.userId });
								break;
						}
						break;
					case 'showFollowRequests':
						client = await swos.openClient('push', '/my/notifications/follow-requests', loginId);
						break;
					default:
						switch (data.body.type) {
							case 'receiveFollowRequest':
								client = await swos.openClient('push', '/my/notifications/follow-requests', loginId);
								break;
							case 'reaction':
								client = await swos.openNote(data.body.note.id, loginId);
								break;
							case 'chatRoomInvitationReceived':
								client = await swos.openClient('push', '/chat/invitations', loginId);
								break;
							case 'chatRoomMemberRemoved':
								client = await swos.openClient('push', '/my/notifications/chat', loginId);
								break;
							default:
								if ('note' in data.body) {
									client = await swos.openNote(data.body.note.id, loginId);
								} else if ('user' in data.body) {
									client = await swos.openUser(Misskey.acct.toString(data.body.user), loginId);
								}
								break;
						}
				}
				break;
			case 'unreadAntennaNote':
				client = await swos.openAntenna(data.body.antenna.id, loginId);
				break;
			case 'newChatMessage':
				client = await swos.openChat(data.body, loginId);
				break;
			default:
				switch (action) {
					case 'markAllAsRead':
						await globalThis.registration.getNotifications()
							.then(notifications => notifications.forEach(n => n.tag !== 'read_notification' && n.close()));
						await get<Pick<Misskey.entities.SignupResponse, 'id' | 'token'>[]>('accounts').then(accounts => {
							return Promise.all((accounts ?? []).map(async account => {
								await swos.sendMarkAllAsRead(account.id);
							}));
						});
						break;
					case 'settings':
						client = await swos.openClient('push', '/settings/notifications', loginId);
						break;
				}
		}

		if (client) {
			client.focus();
		}
		if (data.type === 'notification') {
			await swos.sendMarkAllAsRead(loginId);
		}

		notification.close();
	})());
});

globalThis.addEventListener('notificationclose', (ev: ServiceWorkerGlobalScopeEventMap['notificationclose']) => {
	const data: PushNotificationDataMap[keyof PushNotificationDataMap] = ev.notification.data;

	ev.waitUntil((async (): Promise<void> => {
		if (data.type === 'notification') {
			await swos.sendMarkAllAsRead(data.userId);
		}
		return;
	})());
});

globalThis.addEventListener('message', (ev: ServiceWorkerGlobalScopeEventMap['message']) => {
	ev.waitUntil((async (): Promise<void> => {
		switch (ev.data) {
			case 'clear':
				// Cache Storage全削除
				await caches.keys()
					.then(cacheNames => Promise.all(
						cacheNames.map(name => caches.delete(name)),
					));
				return; // TODO
		}

		if (typeof ev.data === 'object') {
			// E.g. '[object Array]' → 'array'
			const otype = Object.prototype.toString.call(ev.data).slice(8, -1).toLowerCase();

			if (otype === 'object') {
				if (ev.data.msg === 'initialize') {
					if (typeof ev.data.siteName === 'string') await set('siteName', ev.data.siteName).catch(() => {});
					await swLang.setLang(ev.data.lang);
				}
			}
		}
	})());
});

/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { get } from 'idb-keyval';
import * as Misskey from 'misskey-js';
import refreshIcon from '@@/icons/refresh.svg';
import fishingScene from './offline-fishing.webp';
import { FETCH_TIMEOUT_MS } from '@/const.js';
import type { PushNotificationDataMap } from '@/types.js';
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

		if (response?.status && (response.status < 500 || response.headers.get('X-Misskey-Error-Page') === '1')) return response;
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
	const lang = await swLang.lang;
	const messages = _OFFLINE_MESSAGES_[lang];
	const offline = globalThis.navigator.onLine === false;
	const escapeHtml = (value: string) => value.replace(/[&<>"']/g, character => ({
		'&': '&amp;',
		'<': '&lt;',
		'>': '&gt;',
		'"': '&quot;',
		"'": '&#39;',
	}[character] ?? character));

	return `<!DOCTYPE html>
<html lang="${escapeHtml(lang)}" dir="auto">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light dark">
<title data-offline="${escapeHtml(messages.offlineTab)}" data-unavailable="${escapeHtml(messages.unavailableTab)}">${escapeHtml(offline ? messages.offlineTab : messages.unavailableTab)}</title>
<style>
${_DOCUMENT_THEME_.styles}
* { box-sizing: border-box; }
body {
	display: grid;
	place-items: center;
	min-height: 100vh;
	min-height: 100svh;
	margin: 0;
	padding: 2.5rem 1.5rem max(2.5rem, 12svh);
	background: var(--MI_THEME-bg);
	color: var(--MI_THEME-fg);
	font: 1rem/1.6 "Segoe UI", "PingFang SC", "Microsoft YaHei", system-ui, sans-serif;
}
main {
	width: min(100%, 31rem);
	overflow-wrap: anywhere;
	text-align: center;
}
.pond {
	position: relative;
	display: block;
	width: min(100%, 24rem);
	margin: 0 auto 1.75rem;
	padding: 0;
	border: 0;
	background: transparent;
	cursor: pointer;
	touch-action: manipulation;
}
.pond img { display: block; width: 100%; height: auto; }
.pond svg { position: absolute; inset: 0; width: 100%; height: 100%; pointer-events: none; forced-color-adjust: none; }
.fish { opacity: 0; }
.pond.bite .fish { opacity: 1; }
@media (prefers-reduced-motion: no-preference) {
	.float { transform-origin: 248px 27px; animation: bob 2.8s ease-in-out infinite; }
	.ripple { transform-box: fill-box; transform-origin: center; animation: spread 2.8s ease-out infinite; }
	.pond.bite .fish { animation: leap 1s ease-in-out both; }
	.pond.bite .float { animation: tug .5s ease-in-out 2; }
}
@keyframes bob { 50% { transform: scaleY(.98); } }
@keyframes tug { 50% { transform: scaleY(1.035); } }
@keyframes spread {
	from { transform: scale(.5); opacity: .85; }
	to { transform: scale(1.6); opacity: 0; }
}
@keyframes leap {
	0% { transform: translate(15px, 24px) rotate(-20deg); opacity: 0; }
	18% { opacity: 1; }
	50% { transform: translate(0, -5px) rotate(-4deg); opacity: 1; }
	85% { opacity: 1; }
	100% { transform: translate(-14px, 24px) rotate(20deg); opacity: 0; }
}
.fish { transform-box: fill-box; transform-origin: center; }
h1 { margin: 0 0 1rem; font-size: 2.25rem; font-weight: 650; line-height: 1.25; }
p { margin: 0; color: var(--MI_THEME-fgTransparent); }
.recovery { margin-block-start: .25rem; }
#retry {
	display: inline-flex;
	align-items: center;
	justify-content: center;
	gap: .5rem;
	max-width: 100%;
	min-height: 44px;
	margin-block-start: 1.75rem;
	padding: .5rem 1.25rem;
	border: 1px solid transparent;
	border-radius: 6px;
	background: var(--MI_THEME-accent);
	color: var(--MI_THEME-fgOnAccent);
	font: inherit;
	font-weight: 600;
	cursor: pointer;
}
#retry:hover { background: var(--MI_THEME-accentHover); }
#retry:active { box-shadow: inset 0 2px 4px #0002; }
button:focus-visible { outline: 2px solid var(--MI_THEME-link); outline-offset: 4px; }
#retry svg { flex: none; width: 1rem; height: 1rem; }
@media (max-width: 42rem) {
	main { width: min(100%, 24rem); }
	.pond { margin-block-end: 1.5rem; }
	h1 { font-size: 1.875rem; }
}
@media (forced-colors: active) {
	#retry { border-color: ButtonText; }
}
</style>
<script>${_DOCUMENT_THEME_.script}</script>
</head>
<body>
<main aria-labelledby="title">
	<button id="pond" class="pond" type="button" aria-label="${escapeHtml(messages.playFishing)}" title="${escapeHtml(messages.playFishing)}">
		<img src="${fishingScene}" width="720" height="480" alt="" draggable="false">
		<svg viewBox="0 0 300 200" aria-hidden="true" focusable="false">
			<ellipse class="ripple" cx="244" cy="150" rx="8" ry="2" fill="none" stroke="#caefeb" stroke-width="1"/>
			<g class="float">
				<path d="M248 27 Q251 85 244 148" fill="none" stroke="#77887d" stroke-width=".8"/>
				<path d="M243 143h2v3h1v4h-4v-4h1z" fill="#f6ebcc" stroke="#45554b" stroke-width=".7"/>
				<path d="M243 143h2v3h-2z" fill="#df7540"/>
			</g>
			<g transform="translate(214 131)">
				<g class="fish" shape-rendering="crispEdges">
					<path d="M0 4h2V2h4V0h4v2h4v2h2V2h3v8h-3V8h-3v2H8v2H5v-2H2V8H0z" fill="#564630"/>
					<path d="M1 5h2V3h10v2h3l2-1v4l-3-1h-3v2H4V8H2z" fill="#eaa650"/>
					<path d="M3 7h7v2H4z" fill="#f9da86"/><path d="M4 4h2v2H4z" fill="#35392f"/>
				</g>
			</g>
		</svg>
	</button>
	<div class="message" aria-live="polite">
		<h1 id="title" data-offline="${escapeHtml(messages.title)}" data-unavailable="${escapeHtml(messages.header)}">${escapeHtml(offline ? messages.title : messages.header)}</h1>
		<p id="hint" data-offline="${escapeHtml(messages.offlineHint)}" data-unavailable="${escapeHtml(messages.unavailableHint)}">${escapeHtml(offline ? messages.offlineHint : messages.unavailableHint)}</p>
	</div>
	<p class="recovery">${escapeHtml(messages.description)}</p>
	<button id="retry" type="button">${refreshIcon}<span>${escapeHtml(messages.retry)}</span></button>
</main>
<script>
(() => {
	const retry = document.getElementById('retry');
	const pond = document.getElementById('pond');
	pond.addEventListener('click', () => {
		if (pond.classList.contains('bite')) return;
		pond.classList.add('bite');
		setTimeout(() => pond.classList.remove('bite'), 1000);
	});
	function updateConnectionMessage() {
		const key = navigator.onLine === false ? 'offline' : 'unavailable';
		for (const element of document.querySelectorAll('[data-offline]')) {
			if (element.textContent !== element.dataset[key]) element.textContent = element.dataset[key];
		}
	}
	window.addEventListener('online', updateConnectionMessage);
	window.addEventListener('offline', updateConnectionMessage);
	retry.addEventListener('click', () => {
		location.reload();
	});
	window.addEventListener('pageshow', updateConnectionMessage);
})();
</script>
</body>
</html>`;
}

globalThis.addEventListener('install', (ev) => {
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
	if (ev.request.method !== 'GET') return;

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
					await swLang.setLang(ev.data.lang);
				}
			}
		}
	})());
});

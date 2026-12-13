/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { reactive } from 'vue';
import type * as Misskey from 'misskey-js';
import { misskeyApi } from '@/utility/misskey-api.js';
import { miLocalStorage } from '@/local-storage.js';
import { $i } from '@/i.js';
import { globalEvents } from '@/events.js';

const metaJson = window.document.getElementById('misskey_meta')?.textContent;
export const instance: Misskey.entities.MetaDetailed = reactive(metaJson ? JSON.parse(metaJson) : {});
if (metaJson) miLocalStorage.setItem('instance', metaJson);

let accessReloading = false;
globalEvents.on('siteLoginRequired', () => {
	if ($i || instance.loginRequired || accessReloading) return;
	accessReloading = true;
	// 先卸载公开内容，再刷新配置并清理页面缓存。
	instance.loginRequired = true;
	void fetchInstance(true).catch(() => {}).finally(() => window.location.reload());
});

export function initializeSiteAccessUpdates(): void {
	if ($i) return;
	window.addEventListener('storage', event => {
		if (event.key !== 'instance' || !event.newValue) return;
		try {
			const meta = JSON.parse(event.newValue);
			if (typeof meta.loginRequired === 'boolean' && meta.loginRequired !== instance.loginRequired) window.location.reload();
		} catch { /* 忽略其他标签页尚未完整写入的缓存。 */ }
	});
	window.document.addEventListener('visibilitychange', () => {
		if (window.document.visibilityState !== 'visible' || accessReloading) return;
		const previous = instance.loginRequired;
		void fetchInstance(true).then(() => {
			if (instance.loginRequired !== previous) window.location.reload();
		}).catch(() => {});
	});
}

export async function fetchInstance(force = false): Promise<Misskey.entities.MetaDetailed> {
	if (!force && typeof instance.loginRequired === 'boolean') return instance;

	// 登录凭据失效时仍需读取站点的访问设置。
	const meta = await misskeyApi('meta', {
		detail: true,
	}, null);

	Object.assign(instance, meta);
	miLocalStorage.setItemAsJson('instance', instance);

	return instance;
}

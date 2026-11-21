/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { reactive } from 'vue';
import * as Misskey from 'misskey-js';
import { misskeyApi } from '@/utility/misskey-api.js';
import { miLocalStorage } from '@/local-storage.js';
import { $i } from '@/i.js';
import { globalEvents } from '@/events.js';

// TODO: 他のタブと永続化されたstateを同期

//#region loader
const providedMetaEl = window.document.getElementById('misskey_meta');

let cachedMeta = miLocalStorage.getItem('instance') ? JSON.parse(miLocalStorage.getItem('instance')!) : null;
let cachedAt = miLocalStorage.getItem('instanceCachedAt') ? parseInt(miLocalStorage.getItem('instanceCachedAt')!) : 0;
const providedMeta = providedMetaEl && providedMetaEl.textContent ? JSON.parse(providedMetaEl.textContent) : null;
const providedAt = providedMetaEl && providedMetaEl.dataset.generatedAt ? parseInt(providedMetaEl.dataset.generatedAt) : 0;
if (providedAt > cachedAt) {
	miLocalStorage.setItem('instance', JSON.stringify(providedMeta));
	miLocalStorage.setItem('instanceCachedAt', providedAt.toString());
	cachedMeta = providedMeta;
	cachedAt = providedAt;
}
//#endregion

// TODO: instanceをリアクティブにするかは再考の余地あり

export const instance: Misskey.entities.MetaDetailed = reactive(cachedMeta ?? {});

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
	if (!force) {
		const cachedAt = miLocalStorage.getItem('instanceCachedAt') ? parseInt(miLocalStorage.getItem('instanceCachedAt')!) : 0;

		if (Date.now() - cachedAt < 1000 * 60 * 60) {
			return instance;
		}
	}

	// 登录凭据失效时仍需读取站点的访问设置。
	const meta = await misskeyApi('meta', {
		detail: true,
	}, null);

	for (const [k, v] of Object.entries(meta)) {
		(instance[k as keyof typeof meta] as any) = v;
	}

	miLocalStorage.setItem('instance', JSON.stringify(instance));
	miLocalStorage.setItem('instanceCachedAt', Date.now().toString());

	return instance;
}

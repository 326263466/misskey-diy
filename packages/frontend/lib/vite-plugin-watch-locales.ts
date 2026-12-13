/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import path from 'node:path';
import { languages } from 'i18n/const';
import type { Plugin } from 'vite';
import meta from '../../../package.json' with { type: 'json' };

const localesDir = path.resolve(import.meta.dirname, '../../../built/_frontend_dist_/locales');

/**
 * 外部ファイルを監視し、必要に応じてwebSocketでメッセージを送るViteプラグイン
 */
export default function pluginWatchLocales(): Plugin {
	return {
		name: 'watch-locales',

		configureServer({ watcher, ws, httpServer }) {
			const files = new Map(languages.map(lang => [path.join(localesDir, `${lang}.${meta.version}.json`), lang]));
			const onPublished = (file: string) => {
				const lang = files.get(path.resolve(file));
				if (lang) ws.send({ type: 'custom', event: 'locale-update', data: lang });
			};

			watcher.add([...files.keys()]);
			watcher.on('add', onPublished);
			watcher.on('change', onPublished);
			httpServer?.once('close', () => {
				watcher.off('add', onPublished);
				watcher.off('change', onPublished);
			});
		},
	};
}

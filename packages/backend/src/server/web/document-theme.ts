/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import JSON5 from 'json5';
import { compileThemeProps } from '../../../../frontend-shared/js/theme-compiler.js';

const documentColors = ['bg', 'fg', 'fgTransparent', 'link', 'accent', 'accentHover', 'fgOnAccent'] as const;

export function getDocumentTheme(rootDir: string): { styles: string; script: string } {
	const readTheme = (name: string) => JSON5.parse<{ props: Record<string, string> }>(
		readFileSync(join(rootDir, 'packages/frontend-shared/themes', `${name}.json5`), 'utf8'),
	).props;
	const palette = (scheme: 'light' | 'dark', name: string) => {
		const colors = compileThemeProps({ ...readTheme(`_${scheme}`), ...readTheme(name) }, documentColors);
		return `color-scheme:${scheme};` + documentColors.map(key => `--MI_THEME-${key}:${colors[key]};`).join('');
	};
	const light = palette('light', 'l-light');
	const dark = palette('dark', 'd-dark');
	const styles = `:root{${light}background-color:var(--MI_THEME-bg);color:var(--MI_THEME-fg)}` +
		`:root[data-color-scheme=dark]{${dark}}` +
		`@media(prefers-color-scheme:dark){:root:not([data-color-scheme=light]){${dark}}}`;
	const script = `(() => { try {
		const root = document.documentElement;
		const scheme = localStorage.getItem('colorScheme');
		if (scheme === 'dark' || scheme === 'light') root.dataset.colorScheme = scheme;
		if (localStorage.getItem('isSafeMode') === 'true' || new URLSearchParams(location.search).get('safemode') === 'true') return;
		const colors = JSON.parse(localStorage.getItem('theme'));
		if (!colors || typeof colors !== 'object' || Array.isArray(colors)) return;
		for (const key of ${JSON.stringify(documentColors)}) {
			const color = colors[key];
			if (typeof color === 'string' && CSS.supports('color', color) && !CSS.supports('all', color)) root.style.setProperty('--MI_THEME-' + key, color);
		}
	} catch {} })();`;
	return { styles, script };
}

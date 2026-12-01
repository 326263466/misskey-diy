/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import tinycolor from 'tinycolor2';

const MAX_THEME_REFERENCE_DEPTH = 8;

const derivedTextProps = {
	fgTransparent: ':alpha<0.75<@fg',
	fgTransparentWeak: ':alpha<0.5<@fg',
	fgTransparentVeryWeak: ':alpha<0.3<@fg',
};
const derivedAccentProps = {
	accentHover: ':lighten<5<@accent',
	accentActive: ':darken<5<@accent',
	chartAccent: '@accent',
};

export function getThemePropKeys(baseProps) {
	return [
		...Object.keys(baseProps).filter(key => !key.startsWith('X')),
		...Object.keys(derivedTextProps),
		...Object.keys(derivedAccentProps),
		'menuItemRadius',
		'menuPanelRadius',
	];
}

function getColor(props, value, stack = [], depth = 0) {
	if (value[0] === '@' || value[0] === '$') {
		if (depth >= MAX_THEME_REFERENCE_DEPTH) throw new Error('Theme reference limit exceeded');
		const key = value[0] === '@' ? value.substring(1) : value;
		if (stack.includes(key)) throw new Error('Theme contains circular references');
		if (typeof props[key] !== 'string') throw new Error(`Theme references missing property: ${key}`);
		return getColor(props, props[key], [...stack, key], depth + 1);
	} else if (value[0] === ':') {
		if (depth >= MAX_THEME_REFERENCE_DEPTH) throw new Error('Theme reference limit exceeded');
		const [operation, argument, ...remaining] = value.split('<');
		if (operation && argument) {
			const amount = parseFloat(argument);
			const color = getColor(props, remaining.join('<'), stack, depth + 1);
			switch (operation.substring(1)) {
				case 'darken': return color.darken(amount);
				case 'lighten': return color.lighten(amount);
				case 'alpha': return color.setAlpha(amount);
				case 'hue': return color.spin(amount);
				case 'saturate': return color.saturate(amount);
			}
		}
	}
	return tinycolor(value);
}

export function compileThemeProps(props, keys) {
	const resolved = {
		...(typeof props.fg === 'string' ? derivedTextProps : {}),
		...(typeof props.accent === 'string' ? derivedAccentProps : {}),
		...props,
	};
	const compiled = {};
	for (const [key, value] of Object.entries(resolved)) {
		if (key.startsWith('$')) continue;
		compiled[key] = value.startsWith('"') ? value.replace(/^"\s*/, '') : getColor(resolved, value).toRgbString();
	}
	return Object.fromEntries(Object.entries(compiled).filter(([key]) => keys.includes(key)));
}

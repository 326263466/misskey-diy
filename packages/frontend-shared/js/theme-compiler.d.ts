/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

export function getThemePropKeys(baseProps: Record<string, string>): string[];
export function compileThemeProps(props: Record<string, string>, keys: readonly string[]): Record<string, string>;

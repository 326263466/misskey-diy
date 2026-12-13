/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import fs from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import micromatch from 'micromatch';
import type { StoryIndex } from 'storybook/internal/types';

const __dirname = fileURLToPath(new URL('.', import.meta.url));

interface Stats {
	readonly modules: readonly {
		readonly id: string;
		readonly name: string;
		readonly reasons: readonly {
			readonly moduleName: string;
		}[];
	}[];
}

function modulePath(filename: string): string {
	return path.posix.normalize(filename.replaceAll('\\', '/'));
}

await Promise.all([
	fs.readFile(new URL('../storybook-static/preview-stats.json', import.meta.url), 'utf8'),
	fs.readFile(new URL('../storybook-static/index.json', import.meta.url), 'utf8'),
]).then(([statsJson, indexJson]) => {
	const stats: Stats = JSON.parse(statsJson);
	const index: StoryIndex = JSON.parse(indexJson);
	const map = new Map<string, Set<string>>();
	for (const { id, reasons } of stats.modules) {
		const key = modulePath(id);
		const importers = map.get(key) ?? new Set<string>();
		for (const reason of reasons) importers.add(modulePath(reason.moduleName));
		map.set(key, importers);
	}
	const modules = new Set(
		process.argv
			.slice(2)
			.map((arg) =>
				path.relative(
					path.resolve(__dirname, '..'),
					path.resolve(__dirname, '../../..', arg)
				)
			)
			.map((file) => modulePath(file).replace(/(?:(?<=\.stories)\.(?:impl|meta)|\.msw)(?=\.ts$)/g, ''))
	);
	if (
		micromatch(Array.from(modules), [
			'../../assets/**',
			'../../locales/zh-CN.yml',
			'assets/**',
			'public/**',
			'package.json',
		]).length
	) {
		return;
	}
	for (const module of modules) {
		for (const importer of map.get(module) ?? []) modules.add(importer);
	}
	const stories = new Set(Object.values(index.entries).map(entry => entry.importPath).filter(file => modules.has(modulePath(file))));
	if (stories.size) {
		for (const story of stories) {
			process.stdout.write(` --only-story-files ${story}`);
		}
	} else {
		process.stdout.write(` --skip`);
	}
});

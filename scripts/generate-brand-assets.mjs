/*
 * SPDX-FileCopyrightText: misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';

const require = createRequire(new URL('../packages/backend/package.json', import.meta.url));
const sharp = require('sharp');
const assets = new URL('../packages/backend/assets/', import.meta.url);

async function writeIfChanged(url, content) {
	const previous = await readFile(url).catch(error => {
		if (error.code !== 'ENOENT') throw error;
		return null;
	});
	if (!previous?.equals(content)) await writeFile(url, content);
}

/** The SVG is the only authored logo; platform-specific files are derived from it. */
export async function generateBrandAssets() {
	const source = await readFile(new URL('logo.svg', assets));
	const whiteSource = Buffer.from(source.toString('utf8').replace(/fill="[^"]*"/g, match => (
		match === 'fill="none"' ? match : 'fill="#FFFFFF"'
	)));
	const render = size => sharp(source, { density: 384 }).resize(size, size).png().toBuffer();
	await Promise.all([
		['favicon.png', 64],
		['apple-touch-icon.png', 180],
		['icons/icon-192x192.png', 192],
		['icons/icon-512x512.png', 512],
	].map(async ([name, size]) => writeIfChanged(new URL(name, assets), await render(size))));
	await writeIfChanged(
		new URL('mi-white.png', assets),
		await sharp(whiteSource, { density: 384 }).resize(256, 256).png().toBuffer(),
	);

	// ICO supports PNG image payloads; preserve small sizes without another dependency.
	const sizes = [16, 24, 32, 48, 64, 128, 256];
	const images = await Promise.all(sizes.map(render));
	const directory = Buffer.alloc(6 + sizes.length * 16);
	directory.writeUInt16LE(1, 2);
	directory.writeUInt16LE(sizes.length, 4);
	let offset = directory.length;
	for (let index = 0; index < sizes.length; index++) {
		const entry = 6 + index * 16;
		directory[entry] = directory[entry + 1] = sizes[index] === 256 ? 0 : sizes[index];
		directory.writeUInt16LE(1, entry + 4);
		directory.writeUInt16LE(32, entry + 6);
		directory.writeUInt32LE(images[index].length, entry + 8);
		directory.writeUInt32LE(offset, entry + 12);
		offset += images[index].length;
	}
	await writeIfChanged(new URL('favicon.ico', assets), Buffer.concat([directory, ...images]));

	// Both clients use the same content-addressed URLs, even when the release version stays unchanged.
	const assetPaths = {
		logo: ['logo.svg', '/static-assets/logo.svg'],
		faviconIco: ['favicon.ico', '/favicon.ico'],
		faviconPng: ['favicon.png', '/static-assets/favicon.png'],
		appleTouchIcon: ['apple-touch-icon.png', '/apple-touch-icon.png'],
		appIcon192: ['icons/icon-192x192.png', '/static-assets/icons/icon-192x192.png'],
		appIcon512: ['icons/icon-512x512.png', '/static-assets/icons/icon-512x512.png'],
	};
	const urls = Object.fromEntries(await Promise.all(Object.entries(assetPaths).map(async ([name, [file, pathname]]) => {
		const contents = await readFile(new URL(file, assets));
		const revision = createHash('sha256').update(contents).digest('hex').slice(0, 16);
		return [name, `${pathname}?v=${revision}`];
	})));
	await writeIfChanged(new URL('brand-assets.json', assets), Buffer.from(`${JSON.stringify(urls, null, '\t')}\n`));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
	await generateBrandAssets();
	console.log('Brand assets generated from packages/backend/assets/logo.svg');
}

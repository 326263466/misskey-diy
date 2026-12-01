/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { globSync, readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';

/**
 * @param {string} packageDir
 * @param {typeof import('esbuild')} esbuild
 * @param {typeof import('execa').execa} execa
 */
export async function buildEsmPackage(packageDir, esbuild, execa) {
	const { name } = JSON.parse(readFileSync(join(packageDir, 'package.json'), 'utf8'));
	const args = process.argv.slice(2).map(arg => arg.toLowerCase());
	const production = process.env.NODE_ENV === 'production';
	/** @type {import('esbuild').BuildOptions} */
	const options = {
		entryPoints: globSync('./src/**/**.{ts,tsx}'),
		minify: production,
		outdir: './built',
		target: 'es2022',
		platform: 'browser',
		format: 'esm',
		sourcemap: 'linked',
	};

	if (!args.includes('--no-clean')) {
		rmSync('./built', { recursive: true, force: true });
	}

	function buildDeclarations() {
		return execa('tsc', [
			'--project', 'tsconfig.json',
			'--outDir', 'built',
			'--declaration', 'true',
			'--emitDeclarationOnly', 'true',
		], { stdout: process.stdout, stderr: process.stderr });
	}

	if (!args.includes('--watch')) {
		console.log(`[${name}] start building...`);
		await esbuild.build(options)
			.then(() => {
				console.log(`[${name}] build succeeded.`);
			})
			.catch(error => {
				process.stderr.write(error.stderr);
				process.exit(1);
			});
		if (production) {
			console.log(`[${name}] skip building d.ts because NODE_ENV is production.`);
		} else {
			await buildDeclarations();
		}
		console.log(`[${name}] finish building.`);
		return;
	}

	console.log(`[${name}] start watching...`);
	const context = await esbuild.context({
		...options,
		plugins: [{
			name: 'gen-dts',
			setup(build) {
				build.onStart(() => {
					console.log(`[${name}] detect changed...`);
				});
				build.onEnd(async result => {
					if (result.errors.length > 0) {
						console.error(`[${name}] watch build failed:`, result);
						return;
					}
					await buildDeclarations();
				});
			},
		}],
	});
	await context.watch();
	try {
		await new Promise((resolve, reject) => {
			process.on('SIGHUP', resolve);
			process.on('SIGINT', resolve);
			process.on('SIGTERM', resolve);
			process.on('uncaughtException', reject);
			process.on('exit', resolve);
		});
	} finally {
		await context.dispose();
		console.log(`[${name}] finish watching.`);
	}
}

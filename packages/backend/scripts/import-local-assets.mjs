/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

// 把本地素材目录中的自定义表情和头像框导入本机实例，已存在的同名素材会跳过。
// 用法：pnpm --filter backend import:assets -- --emojis=D:/表情 --decorations=D:/头像装饰
// 表情目录需包含 meta.json（Misskey 表情导出格式），头像框目录需包含 manifest.json。

import { readFileSync, realpathSync, statSync } from 'node:fs';
import { createRequire } from 'node:module';
import { basename, dirname, extname, isAbsolute, relative, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const require = createRequire(import.meta.url);

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');
const MIME = { '.png': 'image/png', '.apng': 'image/apng', '.gif': 'image/gif', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.avif': 'image/avif' };
const MAX_FILE_SIZE = 32 * 1024 * 1024;

function requireObject(value, label) {
	if (value == null || typeof value !== 'object' || Array.isArray(value)) throw new Error(`${label} 必须是对象`);
	return value;
}

function optionalField(value, type, label) {
	if (value != null && typeof value !== type) throw new Error(`${label} 类型错误`);
}

function localAsset(dir, fileName) {
	if (typeof fileName !== 'string' || fileName.trim().length === 0 || basename(fileName).length > 200 || basename(fileName).includes('..') || isAbsolute(fileName) || /[\u0000-\u001f:]/u.test(fileName)) {
		throw new Error(`无效素材文件名：${String(fileName)}`);
	}
	const filePath = realpathSync(resolve(dir, fileName));
	const inside = relative(dir, filePath);
	if (inside === '' || inside === '..' || inside.startsWith(`..${sep}`) || isAbsolute(inside)) {
		throw new Error(`素材文件必须位于来源目录：${fileName}`);
	}
	const file = statSync(filePath);
	if (!file.isFile() || file.size === 0 || file.size > MAX_FILE_SIZE || !MIME[extname(filePath).toLowerCase()]) {
		throw new Error(`素材必须是非空图片且不超过 32 MB：${fileName}`);
	}
	return filePath;
}

export function prepareEmojiImport(directory) {
	const dir = realpathSync(resolve(directory));
	const meta = requireObject(JSON.parse(readFileSync(resolve(dir, 'meta.json'), 'utf8')), 'meta.json');
	if (!Array.isArray(meta.emojis)) throw new Error('meta.json.emojis 必须是数组');
	const unique = new Map();
	let skipped = 0;
	for (const [index, raw] of meta.emojis.entries()) {
		const item = requireObject(raw, `表情 ${index + 1}`);
		optionalField(item.downloaded, 'boolean', 'downloaded');
		if (item.downloaded === false) {
			skipped++;
			continue;
		}
		const emoji = requireObject(item.emoji, `表情 ${index + 1}.emoji`);
		if (typeof emoji.name !== 'string' || emoji.name.length > 255 || !/^[a-zA-Z0-9_]+$/.test(emoji.name)) throw new Error(`无效表情名称：${String(emoji.name)}`);
		for (const key of ['category', 'license']) optionalField(emoji[key], 'string', key);
		for (const key of ['isSensitive', 'localOnly']) optionalField(emoji[key], 'boolean', key);
		if (emoji.aliases != null && (!Array.isArray(emoji.aliases) || emoji.aliases.some(alias => typeof alias !== 'string'))) throw new Error(`${emoji.name} 的 aliases 必须是字符串数组`);
		const prepared = { fileName: item.fileName, filePath: localAsset(dir, item.fileName), emoji };
		const previous = unique.get(emoji.name);
		if (previous && previous.filePath !== prepared.filePath) throw new Error(`同名表情对应不同文件：${emoji.name}`);
		// 官方导出可能重复同名记录，文件保留最后一次下载成功的内容，元数据也取对应的最后一项。
		if (previous) skipped++;
		unique.set(emoji.name, prepared);
	}
	return { items: [...unique.values()], skipped, total: meta.emojis.length };
}

export function prepareDecorationImport(directory) {
	const dir = realpathSync(resolve(directory));
	const manifest = JSON.parse(readFileSync(resolve(dir, 'manifest.json'), 'utf8'));
	if (!Array.isArray(manifest)) throw new Error('manifest.json 必须是数组');
	const ids = new Set();
	const counts = new Map();
	const items = [];
	let skipped = 0;
	for (const [index, raw] of manifest.entries()) {
		const item = requireObject(raw, `头像框 ${index + 1}`);
		optionalField(item.downloaded, 'boolean', 'downloaded');
		if (typeof item.id !== 'string' || item.id.trim().length === 0 || ids.has(item.id)) throw new Error(`头像框来源 ID 缺失或重复：${String(item.id)}`);
		ids.add(item.id);
		if (item.downloaded === false || item.error) {
			skipped++;
			continue;
		}
		if (typeof item.name !== 'string' || item.name.trim().length === 0) throw new Error(`头像框 ${item.id} 名称缺失`);
		optionalField(item.description, 'string', 'description');
		items.push({ ...item, filePath: localAsset(dir, item.fileName) });
		counts.set(item.name, (counts.get(item.name) ?? 0) + 1);
	}
	const names = new Set();
	for (const item of items) {
		item.importName = counts.get(item.name) > 1 ? `${item.name}（${item.id}）` : item.name;
		if (names.has(item.importName)) throw new Error(`头像框导入名称冲突：${item.importName}`);
		names.add(item.importName);
	}
	return { items, skipped, total: manifest.length };
}

function createClient(baseUrl) {
	return {
		api: (endpoint, params, token) => api(baseUrl, endpoint, params, token),
		upload: (token, path, name, folderId) => upload(baseUrl, token, path, name, folderId),
	};
}

async function api(baseUrl, endpoint, params, token) {
	const res = await fetch(`${baseUrl}/api/${endpoint}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...params, i: token }) });
	const text = await res.text();
	const body = text ? JSON.parse(text) : null;
	if (!res.ok) throw new Error(`${endpoint} ${res.status} ${body?.error?.code ?? ''}`);
	return body;
}

async function upload(baseUrl, token, path, name, folderId) {
	const form = new FormData();
	form.append('i', token);
	form.append('name', name);
	if (folderId) form.append('folderId', folderId);
	form.append('file', new Blob([readFileSync(path)], { type: MIME[extname(path).toLowerCase()] ?? 'application/octet-stream' }), name);
	const res = await fetch(`${baseUrl}/api/drive/files/create`, { method: 'POST', body: form });
	const body = await res.json();
	if (!res.ok) throw new Error(`drive/files/create ${res.status} ${body?.error?.code ?? ''}`);
	return body;
}

async function folder(client, token, name) {
	const found = await client.api('drive/folders/find', { name, parentId: null }, token);
	return found[0] ?? await client.api('drive/folders/create', { name }, token);
}

// 控制并发，避免大批量上传压垮本地开发服务器。
async function runPool(items, size, worker) {
	let index = 0;
	await Promise.all(Array.from({ length: size }, async () => {
		while (index < items.length) {
			const item = items[index++];
			await worker(item);
		}
	}));
}

export async function importEmojis(db, token, plan, client, stats) {
	const existing = new Set((await db.query('select name from emoji where host is null')).rows.map(row => row.name));
	const items = plan.items.filter(item => !existing.has(item.emoji.name));
	stats.skipped += plan.skipped + plan.items.length - items.length;
	console.log(`• 表情：共 ${plan.total} 个，待导入 ${items.length} 个`);
	if (items.length === 0) return;
	const target = await folder(client, token, '自定义表情');
	await runPool(items, 4, async ({ fileName, filePath, emoji }) => {
		try {
			const file = await client.upload(token, filePath, basename(fileName), target.id);
			await client.api('admin/emoji/add', {
				name: emoji.name, fileId: file.id, category: emoji.category ?? null, aliases: emoji.aliases ?? [],
				license: emoji.license ?? null, isSensitive: emoji.isSensitive ?? false, localOnly: emoji.localOnly ?? false,
			}, token);
			existing.add(emoji.name);
			stats.added++;
		} catch (error) {
			stats.failed++;
			console.warn(`  ✗ ${emoji.name}: ${error.message}`);
			// 上传可能复用用户原有文件，创建失败时保留文件，重跑会跳过已成功项并复用上传内容。
		}
	});
}

// 源数据没有分类，按名称中的系列名归类，便于在头像框列表中查找。
function decorationCategory(name) {
	const series = name.replace(/^key-/, '').replace(/[-\s]*\d+$/, '');
	if (/^kook$/i.test(series)) return 'KOOK';
	if (series.startsWith('霸王色')) return '霸王色';
	return { 环: '光环', 脸: '表情', 喵: '猫咪', 穿戴: '穿戴', 头顶: '头顶', 彩虹: '彩虹', 剑: '武器', 手脚: '手脚', 旋律: '音符' }[series] ?? '其他';
}

export async function importDecorations(db, token, plan, client, stats) {
	const existing = new Set((await db.query('select name from avatar_decoration')).rows.map(row => row.name));
	const pending = plan.items.filter(item => !existing.has(item.importName));
	stats.skipped += plan.skipped + plan.items.length - pending.length;
	console.log(`• 头像框：共 ${plan.total} 个，待导入 ${pending.length} 个`);
	if (pending.length === 0) return;
	const target = await folder(client, token, '头像框');
	await runPool(pending, 4, async (item) => {
		try {
			const file = await client.upload(token, item.filePath, basename(item.fileName), target.id);
			await client.api('admin/avatar-decorations/create', {
				name: item.importName, description: item.description ?? '', url: file.url, category: decorationCategory(item.name),
				roleIdsThatCanBeUsedThisDecoration: [],
			}, token);
			existing.add(item.importName);
			stats.added++;
		} catch (error) {
			stats.failed++;
			console.warn(`  ✗ ${item.importName}: ${error.message}`);
		}
	});
}

export function importExitCode(stats) {
	return stats.failed > 0 ? 1 : 0;
}

export function assertLocalImportTargets(settings) {
	const local = host => ['localhost', '127.0.0.1', '::1', '[::1]'].includes(String(host).toLowerCase());
	const url = new URL(settings.url);
	if (!['http:', 'https:'].includes(url.protocol) || !local(url.hostname) || !local(settings.db?.host)) {
		throw new Error('素材只允许导入 HTTP 和数据库都位于本机的实例。');
	}
}

export async function importAdministrator(db, client) {
	const admin = (await db.query('select u.id, u.token from "user" u join meta m on m."rootUserId" = u.id limit 1')).rows[0];
	if (!admin?.token) throw new Error('未找到管理员账号，请先完成实例初始化。');
	const identity = await client.api('i', {}, admin.token);
	if (identity?.id !== admin.id) throw new Error('HTTP 实例与数据库管理员不一致，拒绝导入。');
	return admin;
}

async function main() {
	const args = Object.fromEntries(process.argv.slice(2).filter(arg => arg.startsWith('--')).map(arg => {
		const [key, ...value] = arg.slice(2).split('=');
		return [key, value.join('=')];
	}));
	if (!args.emojis && !args.decorations) throw new Error('请至少指定 --emojis=<目录> 或 --decorations=<目录>。');
	// 两类清单在开库和上传之前完整校验，避免另一份清单损坏时只导入一半。
	const emojis = args.emojis ? prepareEmojiImport(args.emojis) : null;
	const decorations = args.decorations ? prepareDecorationImport(args.decorations) : null;
	const yaml = require('js-yaml');
	const pg = require('pg');
	const config = yaml.load(readFileSync(resolve(root, '.config/default.yml'), 'utf8'));
	assertLocalImportTargets(config);
	const baseUrl = String(config.url).replace(/\/$/, '');
	const client = createClient(baseUrl);
	const db = new pg.Client({ host: config.db.host, port: config.db.port, database: config.db.db, user: config.db.user, password: config.db.pass });
	const stats = { added: 0, skipped: 0, failed: 0 };
	try {
		await db.connect();
		const admin = await importAdministrator(db, client);
		if (emojis) await importEmojis(db, admin.token, emojis, client, stats);
		if (decorations) await importDecorations(db, admin.token, decorations, client, stats);
		console.log(`\n完成：导入 ${stats.added}，跳过 ${stats.skipped}，失败 ${stats.failed}`);
		process.exitCode = importExitCode(stats);
	} finally {
		await db.end();
	}
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
	await main().catch(error => {
		console.error(error.message);
		process.exitCode = 1;
	});
}

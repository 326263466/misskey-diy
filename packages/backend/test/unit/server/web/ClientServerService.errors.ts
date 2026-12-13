/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { resolve } from 'node:path';
import { runInNewContext } from 'node:vm';
import Fastify from 'fastify';
import { parse } from 'node-html-parser';
import { afterEach, expect, test } from 'vitest';
import { mock } from 'vitest-mock-extended';
import { ClientServerService } from '@/server/web/ClientServerService.js';
import { HtmlTemplateService } from '@/server/web/HtmlTemplateService.js';
import type { Config } from '@/config.js';
import type { MiMeta, NotesRepository, UsersRepository } from '@/models/_.js';
import type { MetaEntityService } from '@/core/entities/MetaEntityService.js';
import type { FastifyInstance } from 'fastify';

let server: FastifyInstance;

afterEach(async () => {
	await server.close();
});

function expectPageTitle(html: ReturnType<typeof parse>, pageTitle: string) {
	expect(html.querySelectorAll('head > title')).toHaveLength(1);
	const title = html.querySelector('head > title')!;
	expect(title.text).toBe(`${pageTitle} - Test`);
	expect(title.getAttribute('data-page-title')).toBe(pageTitle);
	return title;
}

function readMemberTitle(html: ReturnType<typeof parse>, pathname: string, account: object | null) {
	const title = html.querySelector('head > title')!;
	const dataset = Object.fromEntries(Object.entries(title.attributes).map(([key, value]) => [
		key.slice(5).replace(/-([a-z])/g, (_, letter: string) => letter.toUpperCase()), value,
	]));
	const element = { textContent: title.text, dataset };
	runInNewContext(title.nextElementSibling!.rawText, {
		document: { querySelector: () => element },
		location: { pathname },
		localStorage: { getItem: () => JSON.stringify(account) },
	});
	return element.textContent;
}

function createServer(loginRequired = false) {
	const config = {
		rootDir: resolve(import.meta.dirname, '../../../../../..'),
		url: 'http://localhost:3000',
		host: 'localhost',
		version: 'test',
		frontendManifestExists: false,
		frontendEmbedManifestExists: false,
	} as Config;
	const meta = { name: 'Test', loginRequired } as MiMeta;
	const users = mock<UsersRepository>();
	const notes = mock<NotesRepository>();
	const metadata = mock<MetaEntityService>();
	metadata.packDetailed.mockResolvedValue({} as Awaited<ReturnType<MetaEntityService['packDetailed']>>);
	const templates = new HtmlTemplateService(config, meta, metadata);
	const service = new ClientServerService(
		config, meta, users, mock(), notes, mock(), mock(), mock(), mock(), mock(), mock(), mock(),
		mock(), mock(), mock(), mock(), mock(), mock(), mock(), mock(), mock(), mock(), mock(),
		templates, mock({ logger: mock() }), mock(),
	);
	server = Fastify();
	server.register(service.createServer);
	return { users, notes, metadata };
}

test.each([false, true])('handles missing routes with loginRequired=%s', async loginRequired => {
	createServer(loginRequired);
	const response = await server.inject('/missing-route');
	const html = parse(response.body);
	expect(response.statusCode).toBe(loginRequired ? 200 : 404);
	expect(response.headers['cache-control']).toBe('private, no-store');
	const title = expectPageTitle(html, loginRequired ? '社区入口' : '未找到');
	if (loginRequired) expect(title.getAttribute('data-member-title')).toBe('未找到 - Test');
	expect(html.querySelector('meta[name="robots"]')?.getAttribute('content')).toBe('noindex');
	expect(html.querySelector('#splash-template')).not.toBeNull();
});

test.each([401, 403])('renders the application not-found page for %i', async status => {
	const { users } = createServer();
	users.findOneBy.mockRejectedValueOnce(Object.assign(new Error('private details'), { statusCode: status }));
	const response = await server.inject('/@alice');
	const html = parse(response.body);

	expect(response.statusCode).toBe(status);
	expectPageTitle(html, '未找到');
	expect(html.querySelector('meta[name="robots"]')?.getAttribute('content')).toBe('noindex');
	expect(html.querySelector('#splash-template')).not.toBeNull();
	expect(response.body).not.toContain('private details');
});

test('a missing note has an explicit not-found title before the client starts', async () => {
	const { notes } = createServer();
	notes.findOne.mockResolvedValueOnce(null);
	const response = await server.inject('/notes/missing');
	expect(response.statusCode).toBe(404);
	expectPageTitle(parse(response.body), '未找到');
});

test('keeps the first title consistent with member access before Vue starts', async () => {
	createServer(true);
	const admin = parse((await server.inject('/admin/settings')).body);
	expect(readMemberTitle(admin, '/admin/settings', null)).toBe('社区入口 - Test');
	expect(readMemberTitle(admin, '/admin/settings', { isAdmin: false })).toBe('未找到 - Test');
	expect(readMemberTitle(admin, '/admin/settings', { isAdmin: true })).toBe('常规设置 - Test');
	const chat = parse((await server.inject('/chat')).body);
	expect(readMemberTitle(chat, '/chat', { isAdmin: true, policies: { chatAvailability: 'unavailable' } })).toBe('未找到 - Test');
});

test('does not guess a member note title before checking the resource', async () => {
	createServer(true);
	const response = await server.inject('/notes/missing');
	const title = expectPageTitle(parse(response.body), '社区入口');
	expect(title.getAttribute('data-member-title')).toBe('Test');
});

test.each([
	['/timeline', '时间线'],
	['/admin/settings', '未找到'],
	['/embed/missing', '未找到'],
	['/embed/tags/test', '嵌入'],
])('renders a complete title for %s', async (path, expected) => {
	createServer();
	const response = await server.inject(path);
	expectPageTitle(parse(response.body), expected);
});

test('renders the original server-error page without leaking error details', async () => {
	const { metadata } = createServer();
	metadata.packDetailed.mockRejectedValueOnce(Object.assign(new Error('private details'), { code: 'META_FAILED' }));
	const response = await server.inject('/');
	const html = parse(response.body);
	const requestId = response.headers['x-request-id'];

	expect(response.statusCode).toBe(500);
	expect(response.headers['cache-control']).toBe('private, no-store');
	expect(typeof requestId).toBe('string');
	expectPageTitle(html, '内部服务器错误');
	expect(html.querySelector('link[rel="stylesheet"]')?.getAttribute('href')).toBe('/static-assets/misc/error.css');
	expect(html.querySelector('script[src]')?.getAttribute('src')).toBe('/static-assets/misc/error.js');
	expect(html.querySelector('h1')?.text).toBe('Failed to initialize Misskey');
	expect(html.querySelector('#errors')?.text).toContain('ERROR CODE: META_FAILED');
	expect(html.querySelector('#errors')?.text).toContain(`ERROR ID: ${requestId}`);
	expect(response.body).not.toContain('private details');
});

/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import type { Plugin } from '@/plugin.js';
import { abortPlugin, changePluginActive, getPluginHandlers, installPlugin, launchPlugins, pluginLogs } from '@/plugin.js';
import { prefer } from '@/preferences.js';

const state = vi.hoisted(() => ({
	plugins: [] as Plugin[],
	pluginTokens: {} as Record<string, string>,
	safeMode: false,
	popup: vi.fn(),
	request: vi.fn(),
	environment: vi.fn(() => ({})),
}));

vi.mock('@@/js/config.js', () => ({ get isSafeMode() { return state.safeMode; } }));
vi.mock('@/preferences.js', () => ({
	prefer: {
		s: { get plugins() { return state.plugins; } },
		commit: (key: 'plugins', plugins: Plugin[]) => { state[key] = plugins; },
	},
}));
vi.mock('@/store.js', () => ({ store: {
	s: state,
	set: (key: 'pluginTokens', tokens: Record<string, string>) => { state[key] = tokens; },
} }));
vi.mock('@/components/MkTokenGenerateWindow.vue', () => ({ default: {} }));
vi.mock('@/os.js', () => ({ popupAsyncWithDialog: state.popup }));
vi.mock('@/utility/misskey-api.js', () => ({ misskeyApi: state.request }));
vi.mock('@/aiscript/api.js', () => ({ createAiScriptEnv: state.environment, aiScriptReadline: vi.fn() }));

function plugin(name: string, permissions?: Plugin['permissions']): Plugin {
	return {
		installId: name, name, active: true, version: '1.0.0', configData: {}, permissions,
		src: `Plugin:register:user_action("${name}", @() { null })`,
	};
}

function registered() {
	return getPluginHandlers('user_action').map(handler => handler.title).sort();
}

beforeEach(() => {
	state.popup.mockResolvedValue({ dispose: vi.fn() });
	vi.spyOn(console, 'info').mockImplementation(() => {});
});

afterEach(() => {
	for (const entry of state.plugins) abortPlugin(entry);
	pluginLogs.value.clear();
	state.safeMode = false;
	state.plugins = [];
	state.pluginTokens = {};
	vi.clearAllMocks();
	vi.restoreAllMocks();
});

test('挂载前注册已授权和无权限需求的插件，弹窗授权不阻塞挂载', async () => {
	state.plugins = [
		plugin('pending', ['read:account', 'read:notifications']),
		plugin('approved', ['read:account']),
		plugin('public'),
		{ ...plugin('disabled', ['read:account']), active: false },
		{ ...plugin('missing', ['read:account']), src: null },
	];
	state.pluginTokens.approved = 'existing';
	const request = Promise.withResolvers<{ token: string }>();
	state.request.mockReturnValueOnce(request.promise);
	await launchPlugins();
	expect(registered()).toEqual(['approved', 'public']);
	expect(state.environment).toHaveBeenCalledWith(expect.objectContaining({ token: 'existing' }));
	expect(state.popup).toHaveBeenCalledOnce();
	expect(state.request).not.toHaveBeenCalled();
	const [, props, events] = state.popup.mock.calls[0];
	expect(props.initialPermissions).toEqual(['read:account', 'read:notifications']);
	events.done({ name: 'pending', permissions: ['read:account'] });
	events.closed();
	await vi.waitFor(() => expect(state.request).toHaveBeenCalledWith('miauth/gen-token', {
		session: null, name: 'pending', permission: ['read:account'],
	}));
	expect(registered()).toEqual(['approved', 'public']);
	request.resolve({ token: 'granted' });
	await vi.waitFor(() => expect(registered()).toEqual(['approved', 'pending', 'public']));
	expect(state.pluginTokens).toEqual({ approved: 'existing', pending: 'granted' });
	expect(state.environment).toHaveBeenCalledWith(expect.objectContaining({ token: 'granted' }));
});

test('安全模式下不启动插件或请求权限', async () => {
	state.safeMode = true;
	state.plugins = [plugin('public'), plugin('pending', ['read:account'])];
	await launchPlugins();
	expect(state.popup).not.toHaveBeenCalled();
	expect(state.environment).not.toHaveBeenCalled();
});

test('启动时读取插件列表的同步异常交给入口处理', async () => {
	const error = new Error('preferences unavailable');
	vi.spyOn(prefer.s, 'plugins', 'get').mockImplementationOnce(() => { throw error; });
	await expect(launchPlugins()).rejects.toBe(error);
});

test('后台授权失败时报告异常，不启动未获授权的插件', async () => {
	state.plugins = [plugin('pending', ['read:account'])];
	const error = new Error('request failed');
	const report = vi.spyOn(console, 'error').mockImplementation(() => {});
	state.request.mockImplementationOnce(() => { throw error; });
	await launchPlugins();
	const events = state.popup.mock.calls[0][2];
	events.done({ name: 'pending', permissions: ['read:account'] });
	events.closed();
	await vi.waitFor(() => expect(report).toHaveBeenCalledWith(expect.any(String), 'pending', error));
	expect(state.environment).not.toHaveBeenCalled();
	expect(state.pluginTokens).toEqual({});
});

test('授权窗口未确认就关闭时，不申请权限或启动插件', async () => {
	state.plugins = [plugin('pending', ['read:account'])];
	const report = vi.spyOn(console, 'error').mockImplementation(() => {});
	await launchPlugins();
	state.popup.mock.calls[0][2].closed();
	await vi.waitFor(() => expect(report).toHaveBeenCalledOnce());
	expect(state.request).not.toHaveBeenCalled();
	expect(state.environment).not.toHaveBeenCalled();
});

test('等待授权期间停用的插件不会在授权成功后启动', async () => {
	const pending = plugin('pending', ['read:account']);
	state.plugins = [pending];
	state.request.mockResolvedValueOnce({ token: 'granted' });
	await launchPlugins();
	const events = state.popup.mock.calls[0][2];
	events.done({ name: 'pending', permissions: ['read:account'] });
	events.closed();
	changePluginActive(pending, false);
	await vi.waitFor(() => expect(state.pluginTokens.pending).toBe('granted'));
	await vi.dynamicImportSettled();
	expect(state.environment).not.toHaveBeenCalled();
});

test('等待授权时再次启动或重新启用不会重复授权或注册', async () => {
	const pending = plugin('pending', ['read:account']);
	state.plugins = [pending];
	state.request.mockResolvedValueOnce({ token: 'granted' });
	await launchPlugins();
	changePluginActive(pending, false);
	changePluginActive(pending, true);
	await launchPlugins();
	expect(state.popup).toHaveBeenCalledOnce();
	const events = state.popup.mock.calls[0][2];
	events.done({ name: 'pending', permissions: ['read:account'] });
	events.closed();
	await vi.waitFor(() => expect(registered()).toEqual(['pending']));
	expect(state.request).toHaveBeenCalledOnce();
	expect(state.environment).toHaveBeenCalledOnce();
});

test('手动安装获授权后只启动一次', async () => {
	state.request.mockResolvedValueOnce({ token: 'granted' });
	const installing = installPlugin('Plugin:register:user_action("install", @() { null })', {
		name: 'install', author: 'author', version: '1.0', permissions: ['read:account'],
	});
	await launchPlugins();
	expect(registered()).toEqual([]);
	const events = state.popup.mock.calls[0][2];
	events.done({ name: 'install', permissions: ['read:account'] });
	events.closed();
	await installing;
	expect(state.popup).toHaveBeenCalledOnce();
	expect(registered()).toEqual(['install']);
});

test('手动安装仍然等待授权，并向调用方传递授权失败', async () => {
	const error = new Error('request rejected');
	state.request.mockRejectedValueOnce(error);
	const installing = installPlugin('null', { name: 'install', author: 'author', version: '1.0', permissions: ['read:account'] });
	const events = state.popup.mock.calls[0][2];
	events.done({ name: 'install', permissions: ['read:account'] });
	await expect(installing).rejects.toBe(error);
	expect(state.environment).not.toHaveBeenCalled();
	expect(state.pluginTokens).toEqual({});
});

/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { describe, expect, it } from 'vitest';
import locales from 'i18n';
import { I18n } from '../../../frontend-shared/js/i18n.js'; // @@で参照できなかったので
import type { ParameterizedString } from 'i18n';

// TODO: このテストはfrontend-sharedに移動する

describe('i18n', () => {
	it('t', () => {
		const i18n = new I18n({
			foo: 'foo',
			bar: {
				baz: 'baz',
				qux: 'qux {0}' as unknown as ParameterizedString<'0'>,
				quux: 'quux {0} {1}' as unknown as ParameterizedString<'0' | '1'>,
			},
		});

		expect(i18n.t('foo')).toBe('foo');
		expect(i18n.t('bar.baz')).toBe('baz');
		expect(i18n.tsx.bar.qux({ 0: 'hoge' })).toBe('qux hoge');
		expect(i18n.tsx.bar.quux({ 0: 'hoge', 1: 'fuga' })).toBe('quux hoge fuga');
	});
	it('ts', () => {
		const i18n = new I18n({
			foo: 'foo',
			bar: {
				baz: 'baz',
				qux: 'qux {0}' as unknown as ParameterizedString<'0'>,
				quux: 'quux {0} {1}' as unknown as ParameterizedString<'0' | '1'>,
			},
		});

		expect(i18n.ts.foo).toBe('foo');
		expect(i18n.ts.bar.baz).toBe('baz');
	});
	it('tsx', () => {
		const i18n = new I18n({
			foo: 'foo',
			bar: {
				baz: 'baz',
				qux: 'qux {0}' as unknown as ParameterizedString<'0'>,
				quux: 'quux {0} {1}' as unknown as ParameterizedString<'0' | '1'>,
			},
		});

		expect(i18n.tsx.bar.qux({ 0: 'hoge' })).toBe('qux hoge');
		expect(i18n.tsx.bar.quux({ 0: 'hoge', 1: 'fuga' })).toBe('quux hoge fuga');
	});
});

describe('Chinese follow and follower wording', () => {
	const zh = new I18n(locales['zh-CN']);

	it('distinguishes people I follow from my fans in lists and chart counts', () => {
		expect(zh.ts.following).toBe('关注');
		expect(zh.ts.followers).toBe('粉丝');
		expect(zh.ts.followingCount).toBe('关注数');
		expect(zh.ts.followersCount).toBe('粉丝数');
		expect(zh.ts._dashboard.followsAndFollowers).toBe('关注与粉丝');
		for (const [outgoing, incoming] of [
			[zh.ts._chartSeries.followLocal, zh.ts._chartSeries.followedLocal],
			[zh.ts._chartSeries.followRemote, zh.ts._chartSeries.followedRemote],
			[zh.ts.instanceFollowing, zh.ts.instanceFollowers],
		]) {
			expect(outgoing).toContain('关注');
			expect(outgoing).not.toContain('粉丝');
			expect(incoming).toContain('粉丝');
		}
		expect(zh.ts.instanceFollowing).toContain('关系');
		expect(zh.ts.instanceFollowers).toContain('关系');
		expect(zh.ts._instanceCharts.ffTotal).toContain('关系');
	});

	it('uses fans for incoming notifications and restricted audiences without reversing chat permissions', () => {
		expect(zh.ts._notification._types.follow).toBe('新增粉丝');
		expect(zh.ts.youGotNewFollower).toContain('粉丝');
		expect(zh.ts._visibility.followersDescription).toBe('仅粉丝可见');
		expect(zh.ts._ffVisibility.followers).toBe('仅粉丝可见');
		expect(zh.ts._chat._chatAllowedUsers.followers).toContain('我的粉丝');
		expect(zh.ts._chat._chatAllowedUsers.following).toContain('我关注的用户');
		expect(zh.ts._chat._chatAllowedUsers.mutual).toContain('互相关注');
		expect(zh.ts._chat.invitationFollowersOnly).toContain('自己的粉丝');
		expect(zh.ts._chat.invitationFollowingOnly).toContain('自己关注的人');
	});

	it('preserves follow actions, request states and substituted parameters', () => {
		expect(zh.ts.youFollowing).toBe('已关注');
		expect(zh.ts.followsYou).toBe('正在关注你');
		expect(zh.ts.mutualFollow).toBe('互相关注');
		for (const state of [zh.ts.receiveFollowRequest, zh.ts.followRequestAccepted, zh.ts.followRequestPending]) {
			expect(state).toContain('关注申请');
			expect(state).not.toContain('粉丝');
		}
		expect(zh.tsx.unfollowConfirm({ name: '@alice' })).toBe('不再关注 @alice？你可以随时重新关注。');
		expect(zh.tsx._notification.followedBySomeUsers({ n: 3 })).toBe('被 3 人关注');
	});

	it('applies the terminology throughout the built Chinese locale', () => {
		expect(JSON.stringify(locales['zh-CN'])).not.toContain('关注者');
	});
});

it('describes profile API lookups and their deduplication units without implying homepage visits or exact visitor numbers', () => {
	const zh = new I18n(locales['zh-CN']);
	expect(zh.ts.numberOfProfileView).toContain('资料查看次数');
	expect(zh.ts.numberOfProfileView).toContain('用户卡片');
	expect(zh.ts._chartSeries.profileViews).toContain('账号');
	expect(zh.ts._chartSeries.profileViews).toContain('IP');
	expect(zh.ts._chartSeries.uniquePvUser).toContain('账号');
	expect(zh.ts._chartSeries.uniquePvVisitor).toContain('IP');
	for (const count of [zh.ts._chartSeries.pvUser, zh.ts._chartSeries.pvVisitor]) {
		expect(count).toContain('次数');
		expect(count).not.toContain('去重');
	}
	for (const label of [zh.ts.numberOfProfileView, zh.ts._chartSeries.profileViews, zh.ts._chartSeries.uniquePvUser, zh.ts._chartSeries.uniquePvVisitor]) {
		expect(label).not.toMatch(/主页|人数/);
	}
});

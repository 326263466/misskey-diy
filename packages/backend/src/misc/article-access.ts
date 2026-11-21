/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import type { EntityManager, ObjectLiteral, SelectQueryBuilder } from 'typeorm';
import { MiBlocking } from '@/models/Blocking.js';
import { MiFollowing } from '@/models/Following.js';
import type { MiPage } from '@/models/Page.js';
import { MiUser } from '@/models/User.js';

export function isArticle(page: MiPage): boolean {
	return page.content.length === 1 && page.content[0]?.type === 'markdown' && typeof page.content[0].text === 'string';
}

// 与 isArticle 判定相反的 SQL 条件，自定义页面列表据此排除文章。
export function notArticleCondition(alias: string): string {
	return `NOT (jsonb_array_length(${alias}.content) = 1 AND ${alias}.content->0->>'type' = 'markdown' AND jsonb_typeof(${alias}.content->0->'text') = 'string')`;
}

// 页面列表在 COUNT 和切页前应用文章门禁；普通自定义页面沿用自身的可见范围。
export function applyPageAccessQuery<T extends ObjectLiteral>(query: SelectQueryBuilder<T>, viewer: { id: MiUser['id'] } | null | undefined, alias = query.alias): void {
	const author = query.subQuery().select('1').from(MiUser, 'pageAccessAuthor')
		.where(`pageAccessAuthor.id = ${alias}.userId`)
		.andWhere('pageAccessAuthor.isSuspended = false')
		.andWhere('pageAccessAuthor.isDeleted = false');
	if (!viewer) {
		author.andWhere('pageAccessAuthor.requireSigninToViewContents = false')
			.andWhere(`${alias}.visibility = 'public'`);
	} else {
		const blocking = query.subQuery().select('1').from(MiBlocking, 'pageAccessBlocking')
			.where(`(pageAccessBlocking.blockerId = :pageAccessViewerId AND pageAccessBlocking.blockeeId = ${alias}.userId) OR (pageAccessBlocking.blockeeId = :pageAccessViewerId AND pageAccessBlocking.blockerId = ${alias}.userId)`);
		const following = query.subQuery().select('1').from(MiFollowing, 'pageAccessFollowing')
			.where(`pageAccessFollowing.followerId = :pageAccessViewerId AND pageAccessFollowing.followeeId = ${alias}.userId`);
		author.andWhere(`(${alias}.userId = :pageAccessViewerId OR (NOT EXISTS ${blocking.getQuery()} AND (${alias}.visibility = 'public' OR (${alias}.visibility = 'specified' AND :pageAccessViewerId = ANY(${alias}.visibleUserIds)) OR (${alias}.visibility = 'followers' AND EXISTS ${following.getQuery()}))))`);
		query.setParameter('pageAccessViewerId', viewer.id);
	}
	query.andWhere(`(COALESCE(${notArticleCondition(alias)}, true) OR EXISTS ${author.getQuery()})`);
}

// 文章详情与资料中的置顶文章共用门禁，避免打包入口绕过可见范围或拉黑限制。
export async function canReadArticle(page: MiPage, viewer: { id: MiUser['id'] } | null | undefined, manager: EntityManager): Promise<boolean> {
	const author = await manager.findOneBy(MiUser, { id: page.userId, isSuspended: false, isDeleted: false });
	if (!author) return false;
	if (!viewer && author.requireSigninToViewContents) return false;
	if (viewer?.id === page.userId) return true;
	if (viewer && await manager.existsBy(MiBlocking, [
		{ blockerId: viewer.id, blockeeId: page.userId },
		{ blockerId: page.userId, blockeeId: viewer.id },
	])) return false;
	if (page.visibility === 'public') return true;
	if (!viewer) return false;
	if (page.visibility === 'specified') return page.visibleUserIds.includes(viewer.id);
	return page.visibility === 'followers' && await manager.existsBy(MiFollowing, { followerId: viewer.id, followeeId: page.userId });
}

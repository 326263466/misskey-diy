/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import type { MiOrder } from '@/models/Order.js';

/** ORD + UTC 下单日期 + 完整数据库序列，在订单事务中保存。 */
export function generateOrderNumber(order: Pick<MiOrder, 'id' | 'createdAt'>): string {
	const date = order.createdAt.toISOString().slice(0, 10).replaceAll('-', '');
	return `ORD${date}${order.id}`;
}

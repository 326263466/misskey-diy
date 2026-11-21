/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

export class NormalizeOrderNumbers1793845651556 {
	name = 'NormalizeOrderNumbers1793845651556';

	async up(queryRunner) {
		await queryRunner.query(`UPDATE "order"
			SET "number" = 'ORD' || to_char("createdAt" AT TIME ZONE 'UTC', 'YYYYMMDD') || "id"
			WHERE "number" IS DISTINCT FROM 'ORD' || to_char("createdAt" AT TIME ZONE 'UTC', 'YYYYMMDD') || "id"`);
		// 只清除与订单商品完全一致的系统模板，保留用户填写的说明和原因。
		await queryRunner.query(`UPDATE "wallet_transaction" t SET "description" = NULL
			FROM "order" o
			WHERE t."relatedId" = o."id" AND (
				(t."type" = 'orderPayment' AND t."description" = '集市购买：' || (o."receipt"->>'name')) OR
				(t."type" = 'orderIncome' AND t."description" = '集市售出：' || (o."receipt"->>'name'))
			)`);
	}

	async down(queryRunner) {
		// 原随机编号无法还原；存在订单时拒绝有损回滚，不重新编造历史编号。
		const [state] = await queryRunner.query(`SELECT EXISTS (SELECT 1 FROM "order") AS "hasOrders"`);
		if (state.hasOrders) throw new Error('存在订单，无法恢复原随机订单号。');
	}
}

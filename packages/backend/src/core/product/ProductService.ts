/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { createHash, randomUUID } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import { DataSource, type EntityManager } from 'typeorm';
import { DI } from '@/di-symbols.js';
import { MiUser } from '@/models/User.js';
import { MiProduct } from '@/models/Product.js';
import { MiProductImage } from '@/models/ProductImage.js';
import { sqlLikeEscape } from '@/misc/sql-like-escape.js';
import {
	COMMERCE_MAX_PRODUCTS, COMMERCE_MAX_QUANTITY, COMMERCE_REQUEST_ID_PATTERN,
	InvalidProductError, NoSuchProductError, NotAllowedError,
	PriceChangedError, ProductLimitError, RequestConflictError,
	canTrade, purchaseAvailability,
	type ProductInput,
} from '@/core/commerce/types.js';

export type ProductListOptions = {
	page: number;
	pageSize: number;
	query?: string;
	type?: 'physical' | 'virtual';
	category?: string;
	sort: 'latest' | 'priceAsc' | 'priceDesc';
};

@Injectable()
export class ProductService {
	constructor(@Inject(DI.db) private db: DataSource) {}

	public pack(product: MiProduct, userId: string | null, purchasedQuantity = 0, privateFields = false) {
		const isOwner = userId != null && product.sellerId === userId;
		const availability = purchaseAvailability(product, purchasedQuantity);
		return {
			id: product.id, name: product.name, description: product.description, price: product.price,
			type: product.type, category: product.category, imageUrl: product.imageUrl,
			perUserLimit: product.perUserLimit, version: product.version,
			enabled: product.enabled, stockLimit: product.stockLimit, sellerId: product.sellerId, isOwner,
			// 发布人的编辑页可以读取交付说明，目录始终排除私密内容。
			deliveryText: privateFields && isOwner ? product.deliveryText : null,
			...availability,
			remainingAllowance: userId == null ? null : availability.remainingAllowance,
			maxQuantity: isOwner || !product.enabled ? 0 : availability.maxQuantity,
			unavailableReason: !product.enabled ? 'unlisted' : isOwner ? 'own-product' : availability.unavailableReason,
		};
	}

	public async list(manager: EntityManager, options: ProductListOptions) {
		const query = manager.createQueryBuilder(MiProduct, 'product')
			.innerJoin(MiUser, 'seller', 'seller.id = product.sellerId')
			.where('product.enabled = true AND seller.host IS NULL AND seller.isSuspended = false AND seller.isDeleted = false AND seller.movedToUri IS NULL')
			.andWhere('seller.username NOT LIKE :systemName', { systemName: '%.%' });
		const categories = await query.clone().select('DISTINCT product.category', 'category')
			.andWhere("product.category <> ''").orderBy('product.category', 'ASC').getRawMany<{ category: string }>();
		if (options.query?.trim()) {
			query.andWhere('(product.name ILIKE :query OR product.description ILIKE :query OR product.category ILIKE :query)', {
				query: `%${sqlLikeEscape(options.query.trim())}%`,
			});
		}
		if (options.type) query.andWhere('product.type = :type', { type: options.type });
		if (options.category) query.andWhere('product.category = :category', { category: options.category });
		const total = await query.clone().getCount();
		const page = Math.min(options.page, Math.max(1, Math.ceil(total / options.pageSize)));
		if (options.sort !== 'latest') query.orderBy('product.price', options.sort === 'priceAsc' ? 'ASC' : 'DESC');
		const items = await query.addOrderBy('product.createdAt', 'DESC').addOrderBy('product.id', 'DESC')
			.skip((page - 1) * options.pageSize).take(options.pageSize).getMany();
		return { items, total, page, pageSize: options.pageSize, categories: categories.map(row => row.category) };
	}

	public async mine(userId: string) {
		const products = await this.db.getRepository(MiProduct).find({ where: { sellerId: userId }, order: { createdAt: 'DESC', id: 'DESC' } });
		return products.map(product => this.pack(product, userId, 0, true));
	}

	public async findVisible(manager: EntityManager, userId: string | null, productId: string) {
		const product = await manager.findOneBy(MiProduct, { id: productId });
		if (!product) throw new NoSuchProductError();
		const seller = product.sellerId ? await manager.findOneBy(MiUser, { id: product.sellerId }) : null;
		if ((userId == null || product.sellerId !== userId) && (!product.enabled || !canTrade(seller))) throw new NoSuchProductError();
		return product;
	}

	private normalize(input: ProductInput): ProductInput {
		const text = (value: unknown, max: number, required = false) => {
			if (typeof value !== 'string' || value.includes('\0')) throw new InvalidProductError();
			const normalized = value.trim();
			if ((required && !normalized) || Array.from(normalized).length > max) throw new InvalidProductError();
			return normalized;
		};
		if (!['physical', 'virtual'].includes(input.type) || typeof input.enabled !== 'boolean' || !Number.isSafeInteger(input.price) || input.price < 1 || input.price > 1_000_000 ||
			![input.perUserLimit, input.stockLimit].every(value => Number.isSafeInteger(value) && value >= 0 && value <= COMMERCE_MAX_QUANTITY)) throw new InvalidProductError();
		const imageUrl = text(input.imageUrl, 2048);
		if (imageUrl && !/^https?:\/\/[^\s]+$/.test(imageUrl)) throw new InvalidProductError();
		return {
			name: text(input.name, 40, true), description: text(input.description, 200), type: input.type,
			category: text(input.category, 20), imageUrl, price: input.price,
			perUserLimit: input.perUserLimit, stockLimit: input.stockLimit,
			deliveryText: text(input.deliveryText, 2000, input.enabled), enabled: input.enabled,
		};
	}

	private async replaceImage(manager: EntityManager, userId: string, productId: string, imageUrl: string, previousUrl = '') {
		// 历史商品未换图时仍可编辑；新图只能使用本人的商品专用副本。
		if (imageUrl === previousUrl) return;
		const images = await manager.createQueryBuilder(MiProductImage, 'image')
			.where('image.url IN (:...urls)', { urls: [imageUrl, previousUrl].filter(Boolean) })
			.orderBy('image.id', 'ASC').setLock('pessimistic_write').getMany();
		const now = new Date();
		if (imageUrl) {
			const image = images.find(row => row.url === imageUrl);
			if (!image || image.userId !== userId || !image.ready || image.deletingAt ||
				(image.productId !== null && image.productId !== productId) || (image.expiresAt !== null && image.expiresAt <= now)) throw new InvalidProductError();
			await manager.update(MiProductImage, image.id, { productId, expiresAt: null });
		}
		const previous = images.find(row => row.url === previousUrl && row.productId === productId && row.userId === userId);
		if (previous) {
			// 与商品一起提交删除标记，阻止回收前被其他编辑重新采用。
			await manager.update(MiProductImage, previous.id, { productId: null, expiresAt: now, deletingAt: now });
		}
	}

	public async create(userId: string, input: ProductInput, requestId: string) {
		const values = this.normalize(input);
		if (!new RegExp(COMMERCE_REQUEST_ID_PATTERN).test(requestId)) throw new InvalidProductError();
		const createRequestId = requestId.toLowerCase();
		const createFingerprint = createHash('sha256').update(JSON.stringify(values)).digest('hex');
		return this.db.transaction(async manager => {
			const user = await manager.findOne(MiUser, { where: { id: userId }, lock: { mode: 'for_no_key_update' } });
			if (!canTrade(user)) throw new NotAllowedError();
			const existing = await manager.findOneBy(MiProduct, { sellerId: userId, createRequestId });
			if (existing) {
				if (existing.createFingerprint !== createFingerprint) throw new RequestConflictError();
				return this.pack(existing, userId, 0, true);
			}
			if (await manager.countBy(MiProduct, { sellerId: userId }) >= COMMERCE_MAX_PRODUCTS) throw new ProductLimitError();
			const now = new Date();
			for (let attempt = 0; attempt < 5; attempt++) {
				const product = manager.create(MiProduct, { ...values, id: randomUUID().replaceAll('-', ''), sellerId: userId, createRequestId, createFingerprint, createdAt: now, updatedAt: now, version: randomUUID(), soldCount: 0 });
				const [sql, parameters] = manager.createQueryBuilder().insert().into(MiProduct).values(product).getQueryAndParameters();
				const inserted = await manager.query(`${sql} ON CONFLICT ("id") DO NOTHING RETURNING "id"`, parameters);
				if (inserted.length > 0) {
					await this.replaceImage(manager, userId, product.id, product.imageUrl);
					return this.pack(product, userId, 0, true);
				}
			}
			throw new Error('Unable to allocate a marketplace product identifier.');
		});
	}

	public async update(userId: string, productId: string, input: ProductInput, expectedVersion: string) {
		const values = this.normalize(input);
		return this.db.transaction(async manager => {
			const user = await manager.findOne(MiUser, { where: { id: userId }, lock: { mode: 'for_no_key_update' } });
			if (!canTrade(user)) throw new NotAllowedError();
			const product = await manager.findOne(MiProduct, { where: { id: productId, sellerId: userId }, lock: { mode: 'pessimistic_write' } });
			if (!product) throw new NoSuchProductError();
			if (product.version !== expectedVersion) throw new PriceChangedError();
			if (values.stockLimit > 0 && values.stockLimit < Number(product.soldCount)) throw new InvalidProductError();
			await this.replaceImage(manager, userId, product.id, values.imageUrl, product.imageUrl);
			Object.assign(product, values, { updatedAt: new Date(), version: randomUUID() });
			await manager.save(product);
			return this.pack(product, userId, 0, true);
		});
	}

	public async findForPurchase(manager: EntityManager, productId: string) {
		return manager.findOneBy(MiProduct, { id: productId });
	}

	public async lockForPurchase(manager: EntityManager, productId: string, sellerId: string) {
		const product = await manager.findOne(MiProduct, { where: { id: productId, sellerId }, lock: { mode: 'pessimistic_write' } });
		const seller = await manager.findOneBy(MiUser, { id: sellerId });
		if (!product?.enabled || !canTrade(seller)) throw new NoSuchProductError();
		return product;
	}

	public async recordSale(manager: EntityManager, product: MiProduct, quantity: number) {
		await manager.update(MiProduct, { id: product.id }, { soldCount: Number(product.soldCount) + quantity });
	}
}

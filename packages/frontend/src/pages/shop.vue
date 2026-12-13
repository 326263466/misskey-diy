<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<PageWithHeader class="_standalonePage" :class="[$style.root, { [$style.still]: !prefer.s.animation }]" hideHeader>
	<template v-if="!props.productId" #header>
		<MkPageHeader hideTitle tabsInline translucentOnScroll :class="[$style.toolbar, { [$style.mobileSearchOpen]: mobileSearchOpen }]" :tabs="mobileSearchOpen ? [] : typeTabs" :tab="productType" @update:tab="selectProductType">
			<template #actions>
				<div :class="$style.controls">
					<button ref="searchToggle" type="button" class="_button" :class="$style.searchToggle" :aria-label="i18n.ts._marketplace.search" :aria-expanded="mobileSearchOpen" :aria-controls="searchFormId" @click="openMobileSearch"><i class="ti ti-search" aria-hidden="true"></i></button>
					<MkSearchBar :id="searchFormId" ref="searchInput" v-model="searchQuery" iconOnly :clearable="searchQuery !== ''" :class="$style.search" :placeholder="i18n.ts._marketplace.search" :maxLength="100" @search="search" @clear="clearSearch" @keydown.esc="closeMobileSearch"/>
					<button type="button" class="_button" :class="$style.searchClose" :aria-label="i18n.ts.close" @click="closeMobileSearch"><i class="ti ti-x" aria-hidden="true"></i></button>
					<button v-if="categories.length > 0" type="button" class="_button" :class="[$style.menuTrigger, $style.categoryTrigger]" :aria-label="`${i18n.ts._marketplace.categoryLabel}: ${categoryLabel}`" aria-haspopup="menu" :aria-expanded="categoryMenuOpen" @click="showCategoryMenu">
						<span>{{ categoryLabel }}</span>
						<i class="ti ti-chevron-down" aria-hidden="true"></i>
					</button>
					<button type="button" class="_button" :class="[$style.menuTrigger, $style.sortButton]" :aria-label="`${i18n.ts.sort}: ${sortLabel}`" aria-haspopup="menu" :aria-expanded="sortMenuOpen" @click="showSortMenu">
						<i class="ti ti-arrows-sort" :class="$style.sortMobileIcon" aria-hidden="true"></i>
						<span>{{ sortLabel }}</span>
						<i class="ti ti-chevron-down" :class="$style.sortChevron" aria-hidden="true"></i>
					</button>
				</div>
			</template>
		</MkPageHeader>
	</template>
	<div class="_pageBody" :class="$style.content">
		<div v-if="pendingPurchase" :class="[$style.feedback, $style.pending]">
			<div role="status" :class="$style.pendingText">
				<p>{{ i18n.ts._marketplace.pendingResult }}</p>
				<p>{{ i18n.tsx._marketplace.pendingSummary({ name: pendingPurchase.name, quantity: pendingPurchase.request.quantity, amount: (pendingPurchase.request.expectedPrice * pendingPurchase.request.quantity).toLocaleString() }) }}</p>
			</div>
			<MkButton :disabled="purchasing || !currentAccount()" :wait="purchasing" @click="retryPurchase">{{ i18n.ts._marketplace.retryPurchase }}</MkButton>
		</div>
		<p v-if="purchaseError" role="alert" :class="[$style.feedback, $style.error]"><i class="ti ti-alert-triangle" aria-hidden="true"></i> {{ purchaseError }}</p>
		<div v-if="storageError" role="alert" :class="[$style.feedback, $style.error]">
			<span>{{ i18n.ts._marketplace.requestStorageFailed }}</span>
			<MkButton :disabled="purchasing" @click="restorePending">{{ i18n.ts.retry }}</MkButton>
		</div>

		<section v-if="props.productId" :aria-busy="loading || purchasing">
			<MkLoading v-if="loading && !currentProduct" :class="$style.stateCard" page data-content-loading/>
			<div v-else-if="loadError" role="alert" :class="$style.stateCard"><MkInfo warn>{{ i18n.ts._marketplace.loadFailed }}</MkInfo><MkButton small @click="load">{{ i18n.ts.retry }}</MkButton></div>
			<XProductDetail
				v-else-if="currentProduct"
				:product="currentProduct"
				:quantity="getQuantity(currentProduct)"
				:purchasing="purchasing"
				:pending="!!pendingPurchase"
				:canPurchase="canPurchase(currentProduct)"
				:purchaseLabel="purchaseLabel(currentProduct)"
				:typeName="typeName(currentProduct)"
				:icon="icon(currentProduct)"
				@quantityChange="setQuantity(currentProduct, $event)"
				@purchase="purchase(currentProduct)"
			/>
			<div v-else :class="$style.stateCard"><MkInfo warn>{{ i18n.ts._marketplace.unavailable }}</MkInfo><MkA to="/shop">{{ i18n.ts._marketplace.allProducts }}</MkA></div>
		</section>

		<section v-else :aria-busy="loading || purchasing">
			<h1 :class="$style.srOnly">{{ i18n.ts._marketplace.title }}</h1>

			<MkPagination :paginator="paginator" :disabled="purchasing" :autoLoad="!purchasing" :pullToRefresh="false" pageEmpty>
				<template #loading><div :class="$style.loadingState"><MkLoading/></div></template>
				<template #error="{ retry }"><div role="alert" :class="$style.stateCard"><i class="ti ti-cloud-off" aria-hidden="true"></i><h2>{{ i18n.ts._marketplace.loadFailed }}</h2><MkButton small @click="retry">{{ i18n.ts.retry }}</MkButton></div></template>
				<template #empty><MkResult type="empty" :text="filtered ? i18n.ts._marketplace.noResults : i18n.ts._marketplace.emptyTitle"><MkButton v-if="filtered" small @click="clearFilters">{{ i18n.ts._marketplace.clearFilters }}</MkButton></MkResult></template>
				<template #default><div :class="$style.productGrid">
					<article v-for="{ product, badge, limitHint, unavailable, actionLabel } in cards" :key="product.id" :class="[$style.card, { [$style.soldOut]: product.remainingStock === 0 || product.unavailableReason === 'sold-out' }]">
						<MkA :to="`/products/${encodeURIComponent(product.id)}`" :class="$style.visual" :aria-label="i18n.tsx._marketplace.viewProduct({ name: product.name })">
							<img v-if="product.imageUrl && !failedImages[product.id]" :src="product.imageUrl" alt="" loading="lazy" referrerpolicy="no-referrer" @error="failedImages[product.id] = true">
							<span v-else :class="$style.glyph" aria-hidden="true"><i :class="icon(product)"></i></span>
							<span :class="$style.visualBadges">
								<span :class="$style.typeBadge"><i :class="icon(product)" aria-hidden="true"></i>{{ product.category || typeName(product) }}</span>
								<MkStatusTag v-if="badge" :type="badge.type">{{ badge.label }}</MkStatusTag>
							</span>
						</MkA>
						<div :class="$style.body">
							<h2><MkA :to="`/products/${encodeURIComponent(product.id)}`" :title="product.name">{{ product.name }}</MkA></h2>
							<p v-if="product.description" :class="$style.desc" :title="product.description">{{ product.description }}</p>
							<div :class="$style.cardMeta">
								<span v-if="badge?.type !== 'warning'"><i class="ti ti-package" aria-hidden="true"></i> {{ stockInfo(product) }}</span>
								<span v-if="limitHint" :class="{ [$style.limitWarn]: product.unavailableReason === 'purchase-limit' || product.remainingAllowance === 0 }"><i class="ti ti-lock" aria-hidden="true"></i> {{ limitHint }}</span>
								<span><i :class="product.type === 'physical' ? 'ti ti-truck-delivery' : 'ti ti-bolt'" aria-hidden="true"></i> {{ product.type === 'physical' ? i18n.ts._marketplace.physicalDelivery : i18n.ts._marketplace.automaticDelivery }}</span>
							</div>
							<footer :class="$style.footer">
								<span :class="$style.price"><strong>{{ product.price.toLocaleString() }}</strong><span>{{ i18n.ts._marketplace.pointUnit }}</span></span>
								<MkButton v-if="unavailable" type="button" small disabled :class="$style.redeem">{{ actionLabel }}</MkButton>
								<MkButton v-else type="routerLink" :to="`/products/${encodeURIComponent(product.id)}`" primary small :class="$style.redeem">{{ actionLabel }}</MkButton>
							</footer>
						</div>
					</article>
				</div></template>
			</MkPagination>
		</section>
	</div>
</PageWithHeader>
</template>

<script lang="ts" setup>
import type { StatusTagType } from '@/components/MkStatusTag.vue';
import MkStatusTag from '@/components/MkStatusTag.vue';
import MkSearchBar from '@/components/MkSearchBar.vue';
import { computed, inject, markRaw, nextTick, onActivated, onBeforeUnmount, onDeactivated, onMounted, ref, useId, useTemplateRef, watch } from 'vue';
import type { entities } from 'misskey-js';
import XProductDetail from './product-detail.vue';
import MkButton from '@/components/MkButton.vue';
import MkPageHeader from '@/components/global/MkPageHeader.vue';
import MkInfo from '@/components/MkInfo.vue';
import MkA from '@/components/global/MkA.vue';
import MkPagination from '@/components/MkPagination.vue';
import { $i } from '@/i.js';
import { i18n } from '@/i18n.js';
import { definePage } from '@/page.js';
import { misskeyApi } from '@/utility/misskey-api.js';
import { PagedPaginator } from '@/utility/paged-paginator.js';
import * as os from '@/os.js';
import { prefer } from '@/preferences.js';
import { miLocalStorage } from '@/local-storage.js';
import { DI } from '@/di.js';
import { useRouter } from '@/router.js';
import { pleaseLogin } from '@/utility/please-login.js';
import { confirmPayment } from '@/utility/payment-confirmation.js';
import { toCoinUnits } from '@/utility/coins.js';

type Product = entities.ProductsListResponse['items'][number];
type PendingPurchase = {
	request: entities.OrdersPurchaseRequest;
	name: string;
	type: Product['type'];
};
const props = defineProps<{ productId?: string }>();
const account = $i ? { id: $i.id, username: $i.username, token: $i.token } : null;
const sessionValid = ref(true);
const router = useRouter();
const storageKey = account ? `order-purchase:${account.id}` as const : null;
const pageActive = inject(DI.pageActive, ref(true));
const detailProduct = ref<Product | null>(null);
const points = ref<number | null>(null);
const quantities = ref<Record<string, number>>(Object.create(null));
const failedImages = ref<Record<string, boolean>>(Object.create(null));
const detailLoading = ref(false);
const purchasing = ref(false);
const detailLoadError = ref(false);
const purchaseError = ref('');
const storageError = ref(false);
const pendingPurchase = ref<PendingPurchase | null>(null);
const query = ref('');
const searchQuery = ref('');
const mobileSearchOpen = ref(false);
const searchFormId = useId();
const searchInput = useTemplateRef('searchInput');
const searchToggle = useTemplateRef<HTMLButtonElement>('searchToggle');
const sort = ref<'latest' | 'priceAsc' | 'priceDesc'>('latest');
const sortMenuOpen = ref(false);
const categoryMenuOpen = ref(false);
const productType = ref<'all' | Product['type']>('all');
const category = ref<string | null>(null);
const paginator = markRaw(new PagedPaginator('products/list', {
	computedParams: computed(() => ({
		query: query.value || undefined,
		type: productType.value === 'all' ? undefined : productType.value,
		category: category.value ?? undefined,
		sort: sort.value,
	})),
}));
const products = paginator.items;
const currentProduct = computed(() => detailProduct.value?.id === props.productId ? detailProduct.value : products.value.find(product => product.id === props.productId));
const loading = computed(() => paginator.fetching.value || !!props.productId && detailLoading.value);
const loadError = computed(() => paginator.error.value || !!props.productId && detailLoadError.value);
const filtered = computed(() => query.value !== '' || productType.value !== 'all' || category.value !== null);
let active = true;
let disposed = false;
let confirming = false;
let confirmationController: AbortController | null = null;
let loadGeneration = 0;

function currentAccount(): boolean {
	if (!account || !sessionValid.value || $i?.id !== account.id || $i.token !== account.token) return false;
	try {
		const raw = miLocalStorage.getItem('account');
		const saved = raw == null ? null : JSON.parse(raw) as { id?: unknown; token?: unknown } | null;
		return saved?.id === account.id && saved?.token === account.token;
	} catch { return false; }
}

function checkAccount() {
	if (account && !currentAccount()) {
		sessionValid.value = false;
		cancelConfirmation();
	}
}

function readPending(): PendingPurchase | null {
	if (storageKey == null) return null;
	const raw = miLocalStorage.getItem(storageKey);
	if (raw === null) return null;
	const saved = JSON.parse(raw) as PendingPurchase;
	const request = saved?.request;
	if (!request || typeof request.productId !== 'string' || request.productId.length > 64
		|| !Number.isInteger(request.quantity) || request.quantity < 1 || request.quantity > 1000000
		|| !Number.isSafeInteger(request.expectedPrice) || request.expectedPrice < 1 || request.expectedPrice > 1000000
		|| request.expectedPrice * request.quantity > 2000000000
		|| typeof request.expectedVersion !== 'string' || request.expectedVersion.length < 1 || request.expectedVersion.length > 64
		|| typeof request.requestId !== 'string' || !/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(request.requestId)
		|| typeof saved.name !== 'string'
		|| !['physical', 'virtual'].includes(saved.type)) {
		throw new Error('Invalid pending purchase');
	}
	return { name: saved.name, type: saved.type, request: {
		productId: request.productId, quantity: request.quantity, expectedPrice: request.expectedPrice,
		expectedVersion: request.expectedVersion, requestId: request.requestId,
	} };
}

function restorePending() {
	try {
		pendingPurchase.value = readPending();
		storageError.value = false;
	} catch { storageError.value = true; }
}

function clearPending(requestId: string) {
	if (storageKey == null) return;
	try {
		if (readPending()?.request.requestId === requestId) miLocalStorage.removeItem(storageKey);
		restorePending();
	} catch { storageError.value = true; }
}

restorePending();

const categories = computed(() => paginator.response.value?.categories ?? []);
watch(paginator.response, result => {
	if (!result) return;
	points.value = result.points;
	failedImages.value = Object.create(null);
	if (!pendingPurchase.value) {
		for (const product of result.items) quantities.value[product.id] = Math.max(1, Math.min(getQuantity(product), product.maxQuantity));
	}
});

const typeTabs = [
	{ key: 'all', title: i18n.ts.all },
	{ key: 'virtual', title: i18n.ts._marketplace.virtualFilter },
	{ key: 'physical', title: i18n.ts._marketplace.physicalType },
];

function selectProductType(key: string) {
	if (key === 'all' || key === 'virtual' || key === 'physical') productType.value = key;
}

const sortOptions = [
	{ value: 'latest', label: i18n.ts._marketplace.defaultSort },
	{ value: 'priceAsc', label: i18n.ts._marketplace.priceAsc },
	{ value: 'priceDesc', label: i18n.ts._marketplace.priceDesc },
] as const;
const sortLabel = computed(() => sortOptions.find(option => option.value === sort.value)!.label);
const categoryLabel = computed(() => category.value ?? i18n.ts._marketplace.categoryLabel);

function search() {
	query.value = searchQuery.value.trim();
}

function clearSearch() {
	searchQuery.value = '';
	query.value = '';
}

async function openMobileSearch() {
	mobileSearchOpen.value = true;
	await nextTick();
	if (mobileSearchOpen.value) searchInput.value?.focus({ preventScroll: true });
}

async function closeMobileSearch(event?: MouseEvent | KeyboardEvent) {
	if (event instanceof KeyboardEvent && event.isComposing) return;
	if (!mobileSearchOpen.value) return;
	event?.preventDefault();
	event?.stopPropagation();
	mobileSearchOpen.value = false;
	await nextTick();
	if (!mobileSearchOpen.value && searchToggle.value?.getClientRects().length) searchToggle.value.focus({ preventScroll: true });
}

watch(searchQuery, value => {
	if (value.trim() === '') query.value = '';
});

async function showCategoryMenu(ev: MouseEvent) {
	if (categoryMenuOpen.value) return;
	categoryMenuOpen.value = true;
	try {
		await os.popupMenu([
			{
				text: i18n.ts.all,
				active: category.value === null,
				action: () => { category.value = null; },
			},
			...categories.value.map(value => ({
				text: value,
				active: category.value === value,
				action: () => { category.value = value; },
			})),
		], ev.currentTarget ?? ev.target, { anchorAlign: 'end' });
	} finally {
		categoryMenuOpen.value = false;
	}
}

async function showSortMenu(ev: MouseEvent) {
	if (sortMenuOpen.value) return;
	sortMenuOpen.value = true;
	try {
		await os.popupMenu(sortOptions.map(option => ({
			text: option.label,
			active: sort.value === option.value,
			action: () => { sort.value = option.value; },
		})), ev.currentTarget ?? ev.target, { anchorAlign: 'end' });
	} finally {
		sortMenuOpen.value = false;
	}
}

function statusBadge(product: Product): { label: string; type: StatusTagType } | null {
	if (product.remainingStock === 0 || product.unavailableReason === 'sold-out') return { label: i18n.ts._marketplace.soldOut, type: 'danger' };
	if (product.unavailableReason === 'purchase-limit' || product.remainingAllowance === 0) return { label: i18n.ts._marketplace.reachedLimit, type: 'warning' };
	if (product.remainingStock !== null && product.remainingStock <= 5) return { label: i18n.tsx._marketplace.stockRemaining({ count: product.remainingStock }), type: 'warning' };
	if (product.perUserLimit > 0) return { label: i18n.tsx._marketplace.limited({ count: product.perUserLimit }), type: 'primary' };
	return null;
}

function cardLimitHint(product: Product, badge: { label: string; type: StatusTagType } | null): string | null {
	if (product.perUserLimit <= 0) return null;
	if (product.unavailableReason === 'purchase-limit' || product.remainingAllowance === 0) return i18n.ts._marketplace.reachedLimit;
	if (product.remainingAllowance != null) return `${i18n.ts._marketplace.remainingAllowance} ${product.remainingAllowance.toLocaleString()}`;
	return badge?.type === 'primary' ? null : i18n.tsx._marketplace.limited({ count: product.perUserLimit });
}

function cardUnavailable(product: Product): boolean {
	return product.isOwner || product.maxQuantity === 0 || product.unavailableReason === 'sold-out' || product.unavailableReason === 'purchase-limit' || product.remainingAllowance === 0;
}

function cardActionLabel(product: Product): string {
	if (product.isOwner) return i18n.ts._marketplace.ownProduct;
	if (product.remainingStock === 0 || product.unavailableReason === 'sold-out') return i18n.ts._marketplace.soldOut;
	if (product.unavailableReason === 'purchase-limit' || product.remainingAllowance === 0) return i18n.ts._marketplace.reachedLimit;
	if (product.maxQuantity === 0) return i18n.ts._marketplace.unavailable;
	return i18n.ts._marketplace.redeemNow;
}

const cards = computed(() => products.value.map(product => {
	const badge = statusBadge(product);
	return {
		product,
		badge,
		limitHint: cardLimitHint(product, badge),
		unavailable: cardUnavailable(product),
		actionLabel: cardActionLabel(product),
	};
}));

function clearFilters() {
	query.value = '';
	searchQuery.value = '';
	sort.value = 'latest';
	productType.value = 'all';
	category.value = null;
}

function typeName(product: Product) { return product.type === 'physical' ? i18n.ts._marketplace.physicalType : i18n.ts._marketplace.virtualType; }

function icon(product: Product) { return product.type === 'physical' ? 'ti ti-package' : 'ti ti-gift'; }

function stockInfo(product: Product): string {
	if (product.remainingStock !== null) return i18n.tsx._marketplace.stockRemaining({ count: product.remainingStock });
	return i18n.ts._marketplace.unlimitedStock;
}

function getQuantity(product: Product): number {
	if (pendingPurchase.value?.request.productId === product.id) return pendingPurchase.value.request.quantity;
	return Math.min(1000000, Math.max(1, Math.floor(Number(quantities.value[product.id]) || 1)));
}

function setQuantity(product: Product, value: number | Event) {
	if (pendingPurchase.value || purchasing.value || confirming) {
		if (typeof value !== 'number') (value.target as HTMLInputElement).value = String(getQuantity(product));
		return;
	}
	const raw = typeof value === 'number' ? value : Math.floor(Number((value.target as HTMLInputElement).value));
	const quantity = Math.min(1000000, Math.max(1, Math.min(Number.isFinite(raw) ? raw : 1, product.maxQuantity)));
	quantities.value[product.id] = quantity;
	if (typeof value !== 'number') (value.target as HTMLInputElement).value = String(quantity);
}

function canPurchase(product: Product): boolean {
	return active && pageActive.value && !product.isOwner && !pendingPurchase.value && !storageError.value && !loadError.value && !loading.value && product.maxQuantity > 0 && getQuantity(product) <= product.maxQuantity && (account == null || currentAccount() && points.value != null && points.value >= product.price * getQuantity(product)) && !purchasing.value;
}

function purchaseLabel(product: Product) {
	if (product.isOwner) return i18n.ts._marketplace.ownProduct;
	if (product.unavailableReason === 'sold-out') return i18n.ts._marketplace.soldOut;
	if (product.unavailableReason === 'purchase-limit') return i18n.ts._marketplace.reachedLimit;
	if (product.maxQuantity === 0) return i18n.ts._marketplace.unavailable;
	if (account && (points.value ?? 0) < product.price * getQuantity(product)) return i18n.ts._marketplace.insufficientPoints;
	return i18n.ts._marketplace.redeemNow;
}

function load() { return props.productId ? loadDetail() : paginator.reload(); }

async function loadDetail() {
	const productId = props.productId;
	if (!productId || !active || !pageActive.value) return;
	const generation = ++loadGeneration;
	detailLoading.value = true;
	detailLoadError.value = false;
	try {
		const [, detail] = await Promise.all([
			paginator.reload(),
			misskeyApi('products/show', { productId }).catch(error => {
				if (error?.code === 'NO_SUCH_MARKETPLACE_PRODUCT') return null;
				throw error;
			}),
		]);
		if (!active || !pageActive.value || generation !== loadGeneration) return;
		detailProduct.value = detail;
		if (detail && !pendingPurchase.value) quantities.value[detail.id] = Math.max(1, Math.min(getQuantity(detail), detail.maxQuantity));
	} catch {
		if (active && pageActive.value && generation === loadGeneration) detailLoadError.value = true;
	} finally {
		if (generation === loadGeneration) detailLoading.value = false;
	}
}

function purchaseErrorMessage(cause: unknown): string {
	const code = (cause as { code?: string } | null)?.code;
	if (code === 'MARKETPLACE_INSUFFICIENT_POINTS') return i18n.ts._marketplace.insufficientPoints;
	if (code === 'MARKETPLACE_PRODUCT_CHANGED') return i18n.ts._marketplace.priceChanged;
	if (code === 'MARKETPLACE_LIMIT_EXCEEDED') return i18n.ts._marketplace.limitExceeded;
	if (code === 'NO_SUCH_MARKETPLACE_PRODUCT') return i18n.ts._marketplace.unavailable;
	if (code === 'MARKETPLACE_REQUEST_CONFLICT') return i18n.ts._marketplace.requestConflict;
	if (code === 'MARKETPLACE_SELLER_BALANCE_LIMIT') return i18n.ts._marketplace.sellerBalanceLimit;
	if (code === 'MARKETPLACE_NOT_ALLOWED') return i18n.ts._marketplace.purchaseNotAllowed;
	if (code === 'PLATFORM_BALANCE_LIMIT') return i18n.ts._payments.platformBalanceLimit;
	return i18n.ts._marketplace.purchaseFailed;
}

async function purchase(product: Product) {
	if (!props.productId || confirming || !canPurchase(product)) return;
	if (account == null) {
		await pleaseLogin();
		return;
	}
	if (!navigator.locks || !crypto.randomUUID) {
		purchaseError.value = i18n.ts._marketplace.securePurchaseUnavailable;
		return;
	}
	confirming = true;
	const pending: PendingPurchase = {
		name: product.name, type: product.type,
		request: { productId: product.id, quantity: getQuantity(product), expectedPrice: product.price, expectedVersion: product.version, requestId: crypto.randomUUID() },
	};
	const payer = { id: account.id, username: account.username, token: account.token };
	const controller = new AbortController();
	confirmationController = controller;
	let savedSession: string | null = null;
	const current = () => {
		try {
			return !controller.signal.aborted && active && pageActive.value && props.productId === pending.request.productId && currentAccount() && miLocalStorage.getItem('account') === savedSession;
		} catch { return false; }
	};
	try {
		savedSession = miLocalStorage.getItem('account');
		const { quantity, expectedPrice } = pending.request;
		const confirmed = await confirmPayment({
			title: pending.name,
			amount: toCoinUnits(expectedPrice) * quantity / 100,
			account: payer,
			recipient: product.seller ? `@${product.seller.username}` : i18n.ts._marketplace.unavailableSeller,
			description: pending.type === 'physical' ? i18n.ts._marketplace.physicalDelivery : i18n.ts._marketplace.automaticDelivery,
			details: [
				{ label: i18n.ts._marketplace.quantity, value: quantity.toLocaleString() },
				{ label: i18n.ts._marketplace.productPrice, value: `${expectedPrice.toLocaleString()} ${i18n.ts._wallet.currencyPoints}` },
			],
			isCurrent: current,
			signal: controller.signal,
		});
		if (!confirmed || !current()) return;
		purchasing.value = true;
		await withPurchaseLock(async () => { if (current()) await submit(pending, false, payer.token); });
	} catch (cause) { purchaseError.value = purchaseErrorMessage(cause); } finally {
		if (confirmationController === controller) confirmationController = null;
		confirming = false;
		purchasing.value = false;
	}
}

async function retryPurchase() {
	if (!currentAccount() || !active || !pageActive.value || confirming || purchasing.value || !pendingPurchase.value) return;
	const pending = pendingPurchase.value;
	purchasing.value = true;
	try {
		await withPurchaseLock(() => submit(pending, true));
	} catch (cause) { purchaseError.value = purchaseErrorMessage(cause); } finally { purchasing.value = false; }
}

async function withPurchaseLock(action: () => Promise<void>) {
	if (storageKey == null) return;
	// 同一账户的多个标签页串行保存请求，避免互相覆盖未确认的扣款。
	if (!navigator.locks) {
		purchaseError.value = i18n.ts._marketplace.securePurchaseUnavailable;
		return;
	}
	await navigator.locks.request(storageKey, action);
}

async function submit(pending: PendingPurchase, retrying: boolean, token = account?.token) {
	if (storageKey == null || !active || !pageActive.value || !currentAccount()) return;
	restorePending();
	if (storageError.value) return;
	if (retrying ? pendingPurchase.value?.request.requestId !== pending.request.requestId : pendingPurchase.value != null) return;
	if (!retrying) {
		try {
			// 必须先落盘再扣款；接口会注入凭据，因此仅向它传请求副本。
			miLocalStorage.setItem(storageKey, JSON.stringify(pending));
			pendingPurchase.value = pending;
		} catch { storageError.value = true; return; }
	}
	purchaseError.value = '';
	try {
		const result = await misskeyApi('orders/purchase', { ...pending.request }, token);
		// 离开后被销毁的页面不消费回执，重新进入时仍可用原请求取回发货内容。
		if (disposed || !currentAccount()) return;
		clearPending(pending.request.requestId);
		points.value = result.points;
		if (active && pageActive.value) router.pushByPath(`/orders/${encodeURIComponent(result.orderId)}/result`);
	} catch (cause) {
		if (!currentAccount()) return;
		const code = (cause as { code?: string } | null)?.code ?? '';
		// 这些错误发生在事务中的幂等查询之后，可确定未成交；认证或限流失败不能证明旧请求未扣款。
		const rejectedAfterLookup = ['MARKETPLACE_INSUFFICIENT_POINTS', 'NO_SUCH_MARKETPLACE_PRODUCT', 'MARKETPLACE_PRODUCT_CHANGED', 'MARKETPLACE_LIMIT_EXCEEDED', 'MARKETPLACE_SELLER_BALANCE_LIMIT', 'PLATFORM_BALANCE_LIMIT'].includes(code);
		const rejectedBeforePurchase = ['MARKETPLACE_NOT_ALLOWED', 'INVALID_PARAM', 'RATE_LIMIT_EXCEEDED', 'CREDENTIAL_REQUIRED', 'AUTHENTICATION_FAILED', 'YOUR_ACCOUNT_SUSPENDED', 'USER_IS_DELETED', 'YOUR_ACCOUNT_MOVED', 'ACCESS_DENIED', 'PERMISSION_DENIED', 'ROLE_PERMISSION_DENIED'].includes(code);
		if (rejectedAfterLookup || (!retrying && rejectedBeforePurchase)) clearPending(pending.request.requestId);
		if (!disposed) purchaseError.value = purchaseErrorMessage(cause);
	} finally {
		if (active && currentAccount()) await load();
	}
}

function refresh() {
	checkAccount();
	if (!active || !pageActive.value || purchasing.value || loading.value) return;
	restorePending();
	void load();
}

function refreshOnActivation() {
	checkAccount();
	if (!active || !pageActive.value || purchasing.value || loading.value) return;
	restorePending();
	if (props.productId) void loadDetail();
}

function onStorage(event: StorageEvent) {
	if (event.key === 'account' || event.key === null) checkAccount();
	if (event.key === storageKey || event.key === null) refresh();
}

function invalidateLoad() { loadGeneration++; detailLoading.value = false; paginator.invalidate(); }

function cancelConfirmation() { confirmationController?.abort(); confirmationController = null; }

function deactivate() { active = false; cancelConfirmation(); invalidateLoad(); }

watch(pageActive, value => { if (value) refreshOnActivation(); else { cancelConfirmation(); invalidateLoad(); } });
watch(() => [$i?.id, $i?.token], checkAccount, { flush: 'sync' });
watch(() => props.productId, productId => { cancelConfirmation(); invalidateLoad(); if (productId) void loadDetail(); }, { immediate: true });
onMounted(() => {
	window.addEventListener('focus', refresh);
	window.addEventListener('online', refresh);
	window.addEventListener('storage', onStorage);
});
onActivated(() => { const wasInactive = !active; active = true; if (wasInactive) refreshOnActivation(); });
onDeactivated(deactivate);
onBeforeUnmount(() => {
	disposed = true;
	deactivate();
	window.removeEventListener('focus', refresh);
	window.removeEventListener('online', refresh);
	window.removeEventListener('storage', onStorage);
});
definePage(() => ({ title: currentProduct.value?.name ?? i18n.ts._marketplace.title, documentTitle: props.productId ? currentProduct.value?.name ?? null : undefined, icon: 'ti ti-shopping-bag' }));
</script>

<style lang="scss" module>
.root {
	container-type: inline-size;
	max-width: var(--MI-pageWidth);
	margin-inline: auto;
	box-sizing: border-box;
}

.content {
	padding-bottom: var(--MI-pageBottomInset, 32px);
}

.srOnly {
	position: absolute;
	width: 1px;
	height: 1px;
	padding: 0;
	margin: -1px;
	overflow: hidden;
	clip-path: inset(50%);
	white-space: nowrap;
}

.feedback {
	display: flex;
	flex-wrap: wrap;
	align-items: center;
	gap: 8px;
	padding: var(--MI-cardPadding);
	margin: 0 0 var(--MI-cardGap);
	border-radius: var(--MI-cardRadius);
	line-height: 1.6;
}

.pendingText { flex: 1 1 240px; }
.pendingText p { margin: 0; overflow-wrap: anywhere; }

.error { color: var(--MI_THEME-error); background: color-mix(in srgb, var(--MI_THEME-error) 10%, var(--MI_THEME-panel)); }
.pending { color: var(--MI_THEME-warn); background: color-mix(in srgb, var(--MI_THEME-warn) 12%, var(--MI_THEME-panel)); }

.controls {
	display: flex;
	align-items: center;
	gap: 8px;
	min-width: 0;
	margin-inline-start: auto;
}

.search {
	--MI-searchHeight: 36px;
	display: flex;
	align-items: center;
	flex: 0 1 240px;
	width: 240px;
	max-width: 100%;
	min-width: 0;
	font-size: 1rem;
}

.searchToggle, .searchClose {
	display: none;
	flex-shrink: 0;
	place-items: center;
	width: 36px;
	height: 36px;
	border-radius: var(--MI-radius);
	color: var(--MI_THEME-fgTransparentWeak);
	&:hover { background: var(--MI_THEME-panelHighlight); }
	&:focus-visible { outline: 2px solid var(--MI_THEME-focus); outline-offset: 2px; }
}

.menuTrigger {
	flex-shrink: 0;
	display: inline-flex;
	align-items: center;
	gap: 4px;
	height: 36px;
	padding: 0 6px;
	border: 0;
	background: transparent;
	color: var(--MI_THEME-fgTransparent);
	white-space: nowrap;
	font-size: 1rem;
	font-weight: 500;

	&:hover, &[aria-expanded='true'] { color: var(--MI_THEME-fg); }
	> span { max-width: 120px; overflow: hidden; text-overflow: ellipsis; }
	> i { font-size: 1rem; }
}

.sortMobileIcon { display: none; }

.productGrid {
	display: grid;
	grid-template-columns: repeat(4, minmax(0, 1fr));
	gap: var(--MI-cardGap);
	align-items: stretch;
}

.card {
	display: flex;
	flex-direction: column;
	min-width: 0;
	box-sizing: border-box;
	overflow: hidden;
	border-radius: var(--MI-cardRadius);
	background: var(--MI_THEME-panel);
	transition: box-shadow .16s ease;

	&:hover {
		box-shadow: 0 6px 18px color-mix(in srgb, var(--MI_THEME-shadow) 32%, transparent);
	}
}

.visual {
	position: relative;
	display: grid;
	place-items: center;
	aspect-ratio: 16 / 10;
	overflow: hidden;
	background: radial-gradient(circle at 20% 20%, var(--MI_THEME-accentedBg), transparent 70%), linear-gradient(135deg, var(--MI_THEME-panelHighlight), var(--MI_THEME-panel));

	> img {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
		object-fit: cover;
	}
}

.glyph { display: grid; place-items: center; color: var(--MI_THEME-accent); font-size: 32px; }
.visualBadges { position: absolute; inset: 8px 8px auto; display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 4px; }
.typeBadge { display: inline-flex; align-items: center; gap: 4px; max-width: 100%; padding: 2px 8px; box-sizing: border-box; border-radius: 999px; color: var(--MI_THEME-fg); background: color-mix(in srgb, var(--MI_THEME-panel) 86%, transparent); backdrop-filter: blur(12px) saturate(1.4); -webkit-backdrop-filter: blur(12px) saturate(1.4); font-size: .86rem; font-weight: 500; line-height: 1.4; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }

.soldOut .visual > img { opacity: .65; }

.body {
	display: flex;
	flex-direction: column;
	flex: 1;
	gap: 6px;
	padding: 12px;

	h2 {
		overflow: hidden;
		margin: 0;
		font-size: 1.05rem;
		font-weight: 600;
		line-height: 1.4;
	}

	h2 a { display: -webkit-box; overflow: hidden; text-overflow: ellipsis; color: inherit; text-decoration: none; -webkit-box-orient: vertical; -webkit-line-clamp: 2; line-clamp: 2; overflow-wrap: anywhere; }
}

.desc {
	display: -webkit-box;
	overflow: hidden;
	text-overflow: ellipsis;
	margin: 0;
	color: var(--MI_THEME-fgTransparent);
	font-size: .92rem;
	line-height: 1.5;
	-webkit-box-orient: vertical;
	-webkit-line-clamp: 2;
	line-clamp: 2;
	overflow-wrap: anywhere;
}

.cardMeta {
	display: flex;
	flex-wrap: wrap;
	align-items: center;
	gap: 2px 10px;
	margin-top: auto;
	padding-top: 2px;
	color: var(--MI_THEME-fgTransparentWeak);
	font-size: .86rem;
	line-height: 1.45;
	overflow-wrap: anywhere;

	> span { display: inline-flex; align-items: center; gap: 4px; max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
}

.limitWarn { color: var(--MI_THEME-warn); }

.footer { display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 6px; margin-top: 6px; }
.price { display: inline-flex; align-items: baseline; flex-wrap: wrap; min-width: 0; max-width: 100%; gap: 4px; color: var(--MI_THEME-accent); font-size: .88rem; font-variant-numeric: tabular-nums; }
.price strong { font-size: 1.18rem; font-weight: 700; line-height: 1.2; letter-spacing: -.02em; overflow-wrap: anywhere; }
.price > span { color: var(--MI_THEME-fgTransparent); }
.redeem {
	flex-shrink: 0;
	min-width: 0;
	border-radius: var(--MI-radius);
}

.menuTrigger:focus-visible, .visual:focus-visible, .body h2 a:focus-visible, .redeem:focus-visible {
	outline: 2px solid var(--MI_THEME-focus);
	outline-offset: 2px;
}

.visual:focus-visible { outline-offset: -3px; }

.stateCard {
	display: flex;
	flex-direction: column;
	align-items: center;
	justify-content: center;
	gap: 14px;
	min-height: 260px;
	padding: 32px var(--MI-cardPadding);
	box-sizing: border-box;
	border-radius: var(--MI-cardRadius);
	background: var(--MI_THEME-panel);
	text-align: center;

	> i { color: var(--MI_THEME-fgTransparentWeak); font-size: 36px; }
	h2 { margin: 0; font-size: 1em; font-weight: 600; }
}

.loadingState {
	display: flex;
	align-items: center;
	justify-content: center;
	min-height: 260px;
}

.still * { transition: none !important; }
@media (prefers-reduced-motion: reduce) { .root * { transition: none !important; } }

@container (max-width: 820px) {
	.productGrid { grid-template-columns: repeat(3, minmax(0, 1fr)); }
}

@container (max-width: 620px) {
	.productGrid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
}

@container (max-width: 480px) {
	.productGrid { grid-template-columns: 1fr; }
	.card { display: grid; grid-template-columns: 108px minmax(0, 1fr); }
	.visual { aspect-ratio: auto; }
	.glyph { font-size: 28px; }
	.visualBadges { justify-content: flex-start; }
}

@container (max-width: 360px) {
	.card { grid-template-columns: 92px minmax(0, 1fr); }
}

@container (max-width: 600px) {
	.controls { flex: 0 0 auto; flex-wrap: nowrap; width: auto; gap: 6px; margin-inline-start: 0; }
	.search { display: none; }
	.searchToggle { display: grid; }
	.sortMobileIcon { display: inline; }
	.sortButton { width: 36px; padding: 0; justify-content: center; }
	.sortButton > span, .sortChevron { display: none; }

	.mobileSearchOpen {
		.categoryTrigger, .sortButton, .searchToggle { display: none; }
		.controls { flex: 1; min-width: 0; }
		.search { display: flex; flex: 1; width: 100%; max-width: none; }
		.searchClose { display: grid; }
	}
}
</style>

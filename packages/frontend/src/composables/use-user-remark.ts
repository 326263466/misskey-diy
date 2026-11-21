/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { computed, inject, onActivated, onDeactivated, reactive, ref, toValue, watch } from 'vue';
import type { ComputedRef, MaybeRefOrGetter } from 'vue';
import { emojiRegex } from '@misskey-dev/emoji-data/regex';
import { $i } from '@/i.js';
import { miLocalStorage } from '@/local-storage.js';
import { useStream } from '@/stream.js';
import { misskeyApi } from '@/utility/misskey-api.js';
import { initializeAccountReconnectSync } from '@/utility/account-reconnect-sync.js';
import { DI } from '@/di.js';

export type UserRemarkAccount = Readonly<{ id: string; token: string; generation: number }>;
export const USER_REMARK_MAX_LENGTH = 12;
type RemarkUpdate = { userId: string; remarkName: string | null };
type TargetJob = {
	revision: number;
	write: number;
	refreshPending: boolean;
	pending?: Promise<void>;
	controller?: AbortController;
};
type RemarkScope = {
	account: UserRemarkAccount;
	names: Map<string, string | null>;
	loading: Set<string>;
	failed: Set<string>;
	loaded: Set<string>;
	active: Map<string, number>;
	jobs: Map<string, TargetJob>;
	disposeStorage: () => void;
	disposeStream?: () => void;
};

// Only an opened profile loads its target. No global aliasing or private persistence.
const generation = ref(0);
let scope: RemarkScope | undefined;
let blockedAccount: { id: string; token: string } | undefined;

function accountMatches(account: Pick<UserRemarkAccount, 'id' | 'token'>): boolean {
	if (!$i?.id || !$i.token || $i.id !== account.id || $i.token !== account.token) return false;
	if (blockedAccount?.id === account.id && blockedAccount.token === account.token) return false;
	try {
		const saved = miLocalStorage.getItemAsJson('account');
		return saved?.id === account.id && saved.token === account.token;
	} catch {
		return false;
	}
}

function disposeScope(): void {
	const previous = scope;
	scope = undefined;
	for (const job of previous?.jobs.values() ?? []) job.controller?.abort();
	previous?.disposeStream?.();
	previous?.disposeStorage();
	previous?.names.clear();
	generation.value++;
}

function activeScope(): RemarkScope | undefined {
	void generation.value;
	if (scope && !accountMatches(scope.account)) disposeScope();
	if (!$i?.id || !$i.token || !accountMatches($i)) return undefined;
	if (!scope) {
		const account = { id: $i.id, token: $i.token, generation: generation.value };
		const onStorage = (event: StorageEvent) => {
			if ((event.key === 'account' || event.key === null) && !accountMatches(account)) disposeScope();
		};
		window.addEventListener('storage', onStorage);
		scope = {
			account, names: reactive(new Map()), loading: reactive(new Set()), failed: reactive(new Set()), loaded: reactive(new Set()),
			active: new Map(), jobs: new Map(),
			disposeStorage: () => window.removeEventListener('storage', onStorage),
		};
	}
	return scope;
}

export function captureUserRemarkAccount(): UserRemarkAccount | null {
	return activeScope()?.account ?? null;
}

export function isUserRemarkAccountCurrent(account: UserRemarkAccount | null): account is UserRemarkAccount {
	return account !== null && account.generation === generation.value && accountMatches(account);
}

function isScopeCurrent(current: RemarkScope): boolean {
	return scope === current && isUserRemarkAccountCurrent(current.account);
}

function targetJob(current: RemarkScope, userId: string): TargetJob {
	let job = current.jobs.get(userId);
	if (!job) {
		job = { revision: 0, write: 0, refreshPending: false };
		current.jobs.set(userId, job);
	}
	return job;
}

function applyUpdate(current: RemarkScope, update: RemarkUpdate): void {
	if (!isScopeCurrent(current)) return;
	// Ignore unrelated targets; this profile field never downloads everyone else's remarks.
	const job = current.jobs.get(update.userId);
	if (!job) return;
	job.revision++;
	current.names.set(update.userId, update.remarkName);
	current.failed.delete(update.userId);
}

function initializeStream(current: RemarkScope): void {
	if (current.disposeStream) return;
	const stream = useStream();
	const main = stream.useChannel('main');
	const onUpdate = (update: RemarkUpdate) => applyUpdate(current, update);
	main.on('userRemarkUpdated', onUpdate);
	const sync = () => Promise.resolve().then(() => isScopeCurrent(current)
		? Promise.all([...current.active.keys()].map(id => loadUserRemark(id, { force: true }))) : undefined);
	const disposeReconnect = initializeAccountReconnectSync(stream, sync);
	let needsInitialConnection = stream.state !== 'connected';
	const onDisconnected = () => { needsInitialConnection = false; };
	const onInitialConnection = () => {
		if (!needsInitialConnection) return;
		needsInitialConnection = false;
		// SDK subscribes channels after _connected_. Confirm the HTTP snapshot afterwards.
		void sync().catch(() => {});
	};
	stream.on('_connected_', onInitialConnection);
	stream.on('_disconnected_', onDisconnected);
	current.disposeStream = () => {
		main.off('userRemarkUpdated', onUpdate);
		main.dispose();
		stream.off('_connected_', onInitialConnection);
		stream.off('_disconnected_', onDisconnected);
		disposeReconnect();
	};
}

export function loadUserRemark(userId: string, options: { force?: boolean } = {}): Promise<void> {
	const current = activeScope();
	if (!current) return Promise.resolve();
	const job = targetJob(current, userId);
	initializeStream(current);
	if (job.pending) {
		if (options.force) job.refreshPending = true;
		return job.pending;
	}
	if (current.loaded.has(userId) && !options.force) return Promise.resolve();
	current.loading.add(userId);
	current.failed.delete(userId);
	const pending = (async () => {
		try {
			do {
				job.refreshPending = false;
				const revision = job.revision;
				job.controller = new AbortController();
				const entries = await misskeyApi('users/remarks', { userId, limit: 100 }, current.account.token, job.controller.signal);
				if (!isScopeCurrent(current)) return;
				if (job.revision === revision) current.names.set(userId, entries.find(entry => entry.targetUserId === userId)?.remarkName ?? null);
				current.loaded.add(userId);
			} while (job.refreshPending && isScopeCurrent(current));
		} catch (error) {
			if (!isScopeCurrent(current)) return;
			current.failed.add(userId);
			throw error;
		} finally {
			job.controller = undefined;
			job.pending = undefined;
			current.loading.delete(userId);
		}
	})();
	job.pending = pending;
	return pending;
}

export function getUserRemarkName(userId: string): string | null {
	return activeScope()?.names.get(userId) ?? null;
}

export function isUserRemarkLoading(userId: string): boolean {
	return activeScope()?.loading.has(userId) ?? false;
}

export function hasUserRemarkLoadFailed(userId: string): boolean {
	return activeScope()?.failed.has(userId) ?? false;
}

export function useUserRemark(userId: MaybeRefOrGetter<string | null | undefined>): ComputedRef<string | null> {
	const pageActive = inject(DI.pageActive, ref(true));
	const activated = ref(true);
	onActivated(() => { activated.value = true; });
	onDeactivated(() => { activated.value = false; });
	watch([() => toValue(userId), generation, () => $i?.id, () => $i?.token, () => activated.value && pageActive.value] as const, ([id, , , , active], _previous, onCleanup) => {
		const current = activeScope();
		if (!id || !current || !active) return;
		const wasInactive = !current.active.has(id);
		current.active.set(id, (current.active.get(id) ?? 0) + 1);
		// A closed profile has no stream subscription; reopen with a fresh target snapshot.
		void loadUserRemark(id, { force: wasInactive }).catch(() => {});
		onCleanup(() => {
			const count = (current.active.get(id) ?? 1) - 1;
			if (count > 0) current.active.set(id, count);
			else current.active.delete(id);
			if (current.active.size === 0) {
				current.disposeStream?.();
				current.disposeStream = undefined;
			}
		});
	}, { immediate: true });
	return computed(() => {
		const id = toValue(userId);
		return id ? getUserRemarkName(id) : null;
	});
}

export function isValidUserRemarkName(value: string): boolean {
	const nonEmojiText = value.replace(new RegExp(emojiRegex.source, 'g'), emoji => /\p{Emoji}/u.test(emoji) ? '' : emoji);
	return Array.from(value).length <= USER_REMARK_MAX_LENGTH && !/[\p{Cc}\p{Cf}\p{Cs}\p{Zl}\p{Zp}\p{Default_Ignorable_Code_Point}\u2800]/u.test(nonEmojiText);
}

export async function updateUserRemark(userId: string, remarkName: string | null): Promise<RemarkUpdate> {
	if (remarkName !== null && !isValidUserRemarkName(remarkName)) throw new TypeError('Invalid remark name');
	const current = activeScope();
	if (!current) throw new DOMException('Account changed', 'AbortError');
	const job = targetJob(current, userId);
	initializeStream(current);
	const revision = job.revision;
	const write = ++job.write;
	const result = await misskeyApi('users/update-remark', { userId, remarkName: remarkName?.trim() || null }, current.account.token);
	if (!isScopeCurrent(current)) throw new DOMException('Account changed', 'AbortError');
	if (job.write === write && job.revision === revision) applyUpdate(current, result);
	return result;
}

export function resetUserRemarks(): void {
	// The old page's $i survives until reload; it must not reload the signed-out viewer.
	blockedAccount = $i?.token ? { id: $i.id, token: $i.token } : undefined;
	disposeScope();
}

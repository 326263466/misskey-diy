/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { computed, reactive } from 'vue';
import type { ComputedRef, MaybeRefOrGetter } from 'vue';
import { toValue } from 'vue';
import { captureUserRemarkAccount, isUserRemarkAccountCurrent } from '@/composables/use-user-remark.js';
import type { UserRemarkAccount } from '@/composables/use-user-remark.js';
import { misskeyApi } from '@/utility/misskey-api.js';

type NoteSource = { id: string; memo?: string | null } | null | undefined;
type NoteJob = { revision: number; refreshPending: boolean; pending?: Promise<void> };
const notes = reactive(new Map<string, string>());
const jobs = new Map<string, NoteJob>();
let owner: UserRemarkAccount | null = null;

function selectOwner(account: UserRemarkAccount): void {
	if (owner === account) return;
	notes.clear();
	jobs.clear();
	owner = account;
}

function noteJob(userId: string): NoteJob {
	let job = jobs.get(userId);
	if (!job) {
		job = { revision: 0, refreshPending: false };
		jobs.set(userId, job);
	}
	return job;
}

export function publishPrivateUserNote(userId: string, memo: string, account: UserRemarkAccount): void {
	if (!isUserRemarkAccountCurrent(account)) return;
	selectOwner(account);
	noteJob(userId).revision++;
	notes.set(userId, memo);
}

export function loadPrivateUserNote(userId: string, account: UserRemarkAccount | null = captureUserRemarkAccount(), options: { force?: boolean } = {}): Promise<void> {
	if (!isUserRemarkAccountCurrent(account)) return Promise.resolve();
	selectOwner(account);
	const job = noteJob(userId);
	if (job.pending) {
		if (options.force) job.refreshPending = true;
		return job.pending;
	}
	if (notes.has(userId) && !options.force) return Promise.resolve();
	const pending = (async () => {
		do {
			job.refreshPending = false;
			const revision = job.revision;
			const user = await misskeyApi('users/show', { userId }, account.token);
			if (!isUserRemarkAccountCurrent(account) || owner !== account) return;
			if (job.revision === revision) notes.set(userId, user.memo ?? '');
		} while (job.refreshPending);
	})().finally(() => { job.pending = undefined; });
	job.pending = pending;
	return pending;
}

export function usePrivateUserNote(source: MaybeRefOrGetter<NoteSource>): ComputedRef<string | null> {
	const account = captureUserRemarkAccount();
	return computed(() => {
		if (!isUserRemarkAccountCurrent(account)) return null;
		selectOwner(account);
		const user = toValue(source);
		if (!user) return null;
		return notes.get(user.id) ?? user.memo ?? null;
	});
}

/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

/** Short-lived, bounded search results. A canceled subscriber cannot cancel other consumers. */
export function createSearchCache<T>({ ttl = 30_000, capacity = 40 } = {}) {
	const entries = new Map<string, { expires: number; value: T }>();
	const pending = new Map<string, { controller: AbortController; promise: Promise<T>; subscribers: number }>();

	function get(key: string): T | undefined {
		const entry = entries.get(key);
		if (!entry) return undefined;
		entries.delete(key);
		if (entry.expires <= Date.now()) return undefined;
		entries.set(key, entry);
		return entry.value;
	}

	function set(key: string, value: T): void {
		entries.delete(key);
		entries.set(key, { expires: Date.now() + ttl, value });
		while (entries.size > capacity) entries.delete(entries.keys().next().value!);
	}

	function clear(): void {
		entries.clear();
		for (const entry of pending.values()) entry.controller.abort();
		pending.clear();
	}

	function fetch(key: string, loader: (signal: AbortSignal) => Promise<T>, signal: AbortSignal): Promise<T> {
		if (signal.aborted) return Promise.reject(new DOMException('Aborted', 'AbortError'));
		const cached = get(key);
		if (cached !== undefined) return Promise.resolve(cached);
		let entry = pending.get(key);
		if (!entry) {
			const controller = new AbortController();
			const promise = Promise.resolve().then(() => loader(controller.signal)).then(value => {
				if (!controller.signal.aborted) set(key, value);
				return value;
			}).finally(() => {
				if (pending.get(key)?.controller === controller) pending.delete(key);
			});
			entry = { controller, promise, subscribers: 0 };
			pending.set(key, entry);
		}
		const request = entry;
		request.subscribers++;
		return new Promise<T>((resolve, reject) => {
			let settled = false;
			const release = () => {
				if (settled) return;
				settled = true;
				signal.removeEventListener('abort', abort);
				if (--request.subscribers === 0 && pending.get(key) === request) {
					pending.delete(key);
					request.controller.abort();
				}
			};
			const abort = () => { release(); reject(new DOMException('Aborted', 'AbortError')); };
			signal.addEventListener('abort', abort, { once: true });
			request.promise.then(value => { release(); resolve(value); }, error => { release(); reject(error); });
		});
	}

	return { get, set, fetch, clear };
}

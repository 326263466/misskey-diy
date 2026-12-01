/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import * as Misskey from 'misskey-js';
import { ref, toRaw } from 'vue';
import { apiUrl } from '@@/js/config.js';
import { $i } from '@/i.js';
import { getAccountSessionErrorReason, markAccountSessionErrorHandled } from '@/utility/account-session-error.js';
import { getUserAgentClientHints } from '@/utility/get-user-environment.js';
import { globalEvents } from '@/events.js';
export const pendingApiRequestsCount = ref(0);

const httpErrors = new WeakMap<object, number>();

export function getApiErrorStatus(error: unknown): number | undefined {
	return typeof error === 'object' && error != null ? httpErrors.get(toRaw(error)) : undefined;
}

async function readApiError(res: Response): Promise<{ code?: string }> {
	// A proxy can return an HTML error page instead of Misskey's JSON envelope.
	const body = await res.json().catch((err: unknown) => {
		if (!(err instanceof SyntaxError)) throw err;
		return null;
	});
	const error = body?.error != null && typeof body.error === 'object' ? body.error : new Error(`HTTP ${res.status}`);
	httpErrors.set(error, res.status);
	if (error.code === 'LOGIN_REQUIRED') globalEvents.emit('siteLoginRequired');
	return error;
}

// Implements Misskey.api.ApiClient.request
export function misskeyApi<
	ResT = void,
	E extends keyof Misskey.Endpoints = keyof Misskey.Endpoints,
	P extends Misskey.Endpoints[E]['req'] = Misskey.Endpoints[E]['req'],
	_ResT = ResT extends void ? Misskey.api.SwitchCaseResponseType<E, P> : ResT,
>(
	endpoint: E,
	data: P & { i?: string | null; } = {} as any,
	token?: string | null | undefined,
	signal?: AbortSignal,
): Promise<_ResT> {
	if (endpoint.includes('://')) throw new Error('invalid endpoint');
	pendingApiRequestsCount.value++;

	const onFinally = () => {
		pendingApiRequestsCount.value--;
	};

	const promise = new Promise<_ResT>((resolve, reject) => {
		// Append a credential
		if ($i) data.i = $i.token;
		if (token !== undefined) data.i = token;
		const requestToken = data.i;
		const requestBody = JSON.stringify(data);

		const sendRequest = async () => {
			const headers: Record<string, string> = {
				'Content-Type': 'application/json',
			};
			if (endpoint === 'signin-flow' || endpoint === 'signin-with-passkey' || endpoint === 'signup-pending') {
				const clientHints = await getUserAgentClientHints(signal);
				if (clientHints != null) headers['x-misskey-client-hints'] = JSON.stringify(clientHints);
			}
			return window.fetch(`${apiUrl}/${endpoint}`, {
				method: 'POST',
				body: requestBody,
				credentials: 'omit',
				cache: 'no-cache',
				headers,
				signal,
			});
		};

		sendRequest().then(async (res) => {
			if (res.status === 200) {
				resolve(await res.json());
			} else if (res.status === 204) {
				resolve(undefined as _ResT); // void -> undefined
			} else {
				const error = await readApiError(res);
				if (res.status >= 400 && res.status < 500 && $i && requestToken === $i.token && getAccountSessionErrorReason(error)) {
					// Mark before rejecting so API dialogs do not duplicate the session alert.
					markAccountSessionErrorHandled(error);
					// Keep the API module independent of account/UI initialization. Do not
					// keep the failed request pending while waiting for user acknowledgement.
					void import('@/accounts.js')
						.then(({ handleInvalidSession }) => handleInvalidSession(error, requestToken))
						.catch(err => console.error('Failed to recover the invalid session', err));
				}
				reject(error);
			}
		}).catch(reject);
	});

	promise.then(onFinally, onFinally);

	return promise;
}

// Implements Misskey.api.ApiClient.request
export function misskeyApiGet<
	ResT = void,
	E extends keyof Misskey.Endpoints = keyof Misskey.Endpoints,
	P extends Misskey.Endpoints[E]['req'] = Misskey.Endpoints[E]['req'],
	_ResT = ResT extends void ? Misskey.api.SwitchCaseResponseType<E, P> : ResT,
>(
	endpoint: E,
	data: P = {} as any,
	signal?: AbortSignal,
): Promise<_ResT> {
	pendingApiRequestsCount.value++;

	const onFinally = () => {
		pendingApiRequestsCount.value--;
	};

	const query = new URLSearchParams(data as any);

	const promise = new Promise<_ResT>((resolve, reject) => {
		// Send request
		window.fetch(`${apiUrl}/${endpoint}?${query}`, {
			method: 'GET',
			credentials: 'omit',
			cache: 'default',
			signal,
		}).then(async (res) => {
			if (res.status === 200) {
				resolve(await res.json());
			} else if (res.status === 204) {
				resolve(undefined as _ResT); // void -> undefined
			} else {
				reject(await readApiError(res));
			}
		}).catch(reject);
	});

	promise.then(onFinally, onFinally);

	return promise;
}

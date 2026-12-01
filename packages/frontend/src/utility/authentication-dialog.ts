/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

export type AuthenticationMode = 'signin' | 'signup' | 'forgot-password';

export function getAuthenticationMode(fullPath: string): AuthenticationMode | null {
	const url = new URL(fullPath, 'https://local.invalid');
	const mode = url.pathname === '/' ? url.searchParams.get('auth') : null;
	return mode === 'signin' || mode === 'signup' || mode === 'forgot-password' ? mode : null;
}

export function consumeAuthenticationRequest(fullPath: string, loggedIn: boolean, replace: (path: string) => void, open: (mode: AuthenticationMode) => void): void {
	const mode = getAuthenticationMode(fullPath);
	if (!mode) return;
	const url = new URL(fullPath, 'https://local.invalid');
	url.searchParams.delete('auth');
	replace(`${url.pathname}${url.search}${url.hash}`);
	if (!loggedIn) open(mode);
}

let openingOrOpen = false;

export async function openAuthentication(mode: AuthenticationMode = 'signin'): Promise<void> {
	if (openingOrOpen) return;
	openingOrOpen = true;
	try {
		const { popupAsyncWithDialog } = await import('@/os.js');
		const { dispose } = await popupAsyncWithDialog(import('@/components/MkSigninDialog.vue').then(module => module.default), {
			initialMode: mode,
			autoSet: true,
		}, {
			closed: () => {
				openingOrOpen = false;
				dispose();
			},
		});
	} catch (error) {
		openingOrOpen = false;
		throw error;
	}
}

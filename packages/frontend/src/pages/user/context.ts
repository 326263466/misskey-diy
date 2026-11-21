/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import type { ComputedRef, InjectionKey, ShallowRef } from 'vue';
import type * as Misskey from 'misskey-js';
import type { PathResolvedResult } from '@/lib/nirax.js';

const PROFILE_PAGES = ['home', 'notes', 'pages', 'gallery', 'clips', 'reactions', 'lists', 'flashs', 'activity', 'achievements'] as const;

export function normalizeUserPage(page: unknown): typeof PROFILE_PAGES[number] {
	return PROFILE_PAGES.find(candidate => candidate === page) ?? 'home';
}

export function isUserOverviewRoute(resolved: PathResolvedResult): boolean {
	return resolved.route.name === 'user' && normalizeUserPage(resolved.child?.props.get('page')) === 'home';
}

export const userPageContext = Symbol() as InjectionKey<{
	user: ComputedRef<Misskey.entities.UserDetailed | null>;
	refreshUser: () => Promise<void>;
	toolbarTarget: Readonly<ShallowRef<HTMLElement | null>>;
}>;

/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { computed, defineComponent, inject, provide, toValue } from 'vue';
import type { InjectionKey, MaybeRefOrGetter } from 'vue';

const adminPresentation: InjectionKey<MaybeRefOrGetter<boolean>> = Symbol('adminPresentation');

export function useAdminPresentation(override?: () => boolean | undefined) {
	const context = inject(adminPresentation, false);
	return computed(() => override?.() ?? toValue(context));
}

export function provideAdminPresentation(value: MaybeRefOrGetter<boolean>) {
	provide(adminPresentation, value);
}

export function isAdminPresentationAnchor(anchor: unknown) {
	return anchor instanceof Element && anchor.closest('[data-admin-presentation]') !== null;
}

// 动态弹窗在公共宿主中挂载，每个记录单独提供打开时的界面样式。
export const PopupPresentation = defineComponent({
	props: { admin: Boolean },
	setup(props, { slots }) {
		provideAdminPresentation(() => props.admin);
		return () => slots.default?.();
	},
});

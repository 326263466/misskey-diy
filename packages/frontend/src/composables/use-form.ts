/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { computed, reactive, ref, watch } from 'vue';
import type { Reactive } from 'vue';
import { deepEqual } from '@/utility/deep-equal';

function copy<T>(v: T): T {
	return JSON.parse(JSON.stringify(v));
}

function unwrapReactive<T>(v: Reactive<T>): T {
	return JSON.parse(JSON.stringify(v));
}

export function useForm<T extends Record<string, any>>(initialState: T, save: (newState: T) => Promise<void>) {
	const currentState = reactive<T>(copy(initialState));
	const previousState = reactive<T>(copy(initialState));
	const saving = ref(false);
	let pendingSave: Promise<void> | undefined;

	const modifiedStates = reactive<Record<keyof T, boolean>>((() => {
		const obj: Record<keyof T, boolean> = {} as Record<keyof T, boolean>;
		for (const key in initialState) {
			obj[key] = false;
		}
		return obj;
	})());
	const modified = computed(() => Object.values(modifiedStates).some(v => v));
	const modifiedCount = computed(() => Object.values(modifiedStates).filter(v => v).length);

	watch([currentState, previousState], () => {
		for (const key in modifiedStates) {
			(modifiedStates as any)[key] = !deepEqual(currentState[key], previousState[key]);
		}
	}, { deep: true });

	function _save(): Promise<void> {
		if (pendingSave) return pendingSave;
		const submitted = unwrapReactive(currentState);
		saving.value = true;
		pendingSave = Promise.resolve().then(() => save(copy(submitted))).then(() => {
			Object.assign(previousState, copy(submitted));
		}).finally(() => {
			saving.value = false;
			pendingSave = undefined;
		});
		return pendingSave;
	}

	function discard() {
		if (saving.value) return;
		for (const key in currentState) {
			currentState[key] = copy(previousState[key]);
		}
	}

	return {
		state: currentState,
		savedState: previousState,
		saving,
		modifiedStates,
		modified,
		modifiedCount,
		save: _save,
		discard,
	};
}

/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

// TODO: なんでもかんでもos.tsに突っ込むのやめたいのでよしなに分割する

import { markRaw, ref, reactive, defineAsyncComponent, nextTick, computed } from 'vue';
import * as Misskey from 'misskey-js';
import type { Component, CSSProperties, MaybeRef, Ref } from 'vue';
import type { ComponentEmit, ComponentProps as CP } from 'vue-component-type-helpers';
import type { Form, GetFormResultType } from '@/utility/form.js';
import type { MenuItem } from '@/types/menu.js';
import type { MenuAlign, MenuSide } from '@/utility/menu-position.js';
import type { PostFormDialogController, PostFormProps } from '@/types/post-form.js';
import type { UploaderFeatures } from '@/composables/use-uploader.js';
import type { MkSelectItem } from '@/components/MkSelect.vue';
import type { OptionValue } from '@/types/option-value.js';
import type { MkDialogProgress, MkDialogReturnType } from '@/components/MkDialog.vue';
import type { OverloadToUnion } from '@/types/overload-to-union.js';
import type MkRoleSelectDialog_TypeReferenceOnly from '@/components/MkRoleSelectDialog.vue';
import type MkEmojiPickerDialog_TypeReferenceOnly from '@/components/MkEmojiPickerDialog.vue';
import { misskeyApi } from '@/utility/misskey-api.js';
import { prefer } from '@/preferences.js';
import { i18n } from '@/i18n.js';
import { isBlockedRelationError } from '@/utility/user-blocking.js';
import MkPostFormDialog from '@/components/MkPostFormDialog.vue';
import MkWaitingDialog from '@/components/MkWaitingDialog.vue';
import MkPageWindow from '@/components/MkPageWindow.vue';
import MkToast from '@/components/MkToast.vue';
import MkDialog from '@/components/MkDialog.vue';
import MkPopupMenu from '@/components/MkPopupMenu.vue';
import MkContextMenu from '@/components/MkContextMenu.vue';
import { copyToClipboard } from '@/utility/copy-to-clipboard.js';
import { pleaseLogin } from '@/utility/please-login.js';
import { showMovedDialog } from '@/utility/show-moved-dialog.js';
import { getHTMLElementOrNull } from '@/utility/get-dom-node-or-null.js';
import { focusParent } from '@/utility/focus.js';
import { isAccountSessionErrorHandled } from '@/utility/account-session-error.js';
import { deviceKind } from '@/utility/device-kind.js';
import { mainRouter } from '@/router.js';

export const openingWindowsCount = ref(0);

export type ApiWithDialogCustomErrors = Record<string, { title?: string; text: string; }>;
export const apiWithDialog = (<E extends keyof Misskey.Endpoints>(
	endpoint: E,
	data: Misskey.Endpoints[E]['req'] & { i?: string | null },
	token?: string | null | undefined,
	customErrors?: ApiWithDialogCustomErrors,
	options?: { toastOnInternalError?: boolean },
) => {
	const promise = misskeyApi<void, E>(endpoint, data, token);
	promiseDialog(promise, null, async (err) => {
		if (isAccountSessionErrorHandled(err)) return;
		let title: string | undefined;
		let text = [err.message, err.id].filter(Boolean).join('\n') || i18n.ts.somethingHappened;
		if (err.code === 'INTERNAL_ERROR') {
			title = i18n.ts.internalServerError;
			text = i18n.ts.internalServerErrorDescription;
			if (options?.toastOnInternalError) {
				toast([title, text].join('\n'), 'error');
				return;
			}
			const date = new Date().toISOString();
			const { result } = await actions({
				type: 'error',
				title,
				text,
				actions: [{
					value: 'ok',
					text: i18n.ts.gotIt,
					primary: true,
				}, {
					value: 'copy',
					text: i18n.ts.copyErrorInfo,
				}],
			});
			if (result === 'copy') {
				copyToClipboard(`Endpoint: ${endpoint}\nInfo: ${JSON.stringify(err.info)}\nDate: ${date}`);
			}
			return;
		} else if (err.code === 'CHAT_ROOM_FULL') {
			text = i18n.ts._chat.roomFull;
		} else if (isBlockedRelationError(err) && !customErrors?.[err.id]) {
			text = i18n.ts.blockedRelation;
		} else if (err.code === 'RATE_LIMIT_EXCEEDED') {
			title = i18n.ts.cannotPerformTemporary;
			text = i18n.ts.cannotPerformTemporaryDescription;
		} else if (err.code === 'INVALID_PARAM') {
			title = i18n.ts.invalidParamError;
			text = i18n.ts.invalidParamErrorDescription;
		} else if (err.code === 'ROLE_PERMISSION_DENIED') {
			title = i18n.ts.permissionDeniedError;
			text = i18n.ts.permissionDeniedErrorDescription;
		} else if (err.code?.startsWith('TOO_MANY')) {
			title = i18n.ts.youCannotCreateAnymore;
			text = `${i18n.ts.error}: ${err.id}`;
		} else if (err.message?.startsWith('Unexpected token')) {
			title = i18n.ts.gotInvalidResponseError;
			text = i18n.ts.gotInvalidResponseErrorDescription;
		} else if (customErrors && customErrors[err.id] != null) {
			title = customErrors[err.id].title;
			text = customErrors[err.id].text;
		}
		toast([title, text].filter(Boolean).join('\n'), 'error');
	});

	return promise;
});

export function promiseDialog<T extends Promise<any>>(
	promise: T,
	onSuccess?: ((res: Awaited<T>) => void) | null,
	onFailure?: ((err: Misskey.api.APIError) => void) | null,
	text?: string,
): T {
	const showing = ref(true);

	promise.then(res => {
		showing.value = false;
		onSuccess?.(res);
	}).catch(err => {
		showing.value = false;
		if (onFailure) {
			onFailure(err);
		} else if (!isAccountSessionErrorHandled(err)) {
			alert({
				type: 'error',
				text: err,
			});
		}
	});

	if (text?.trim()) {
		const { dispose } = popup(MkWaitingDialog, {
			success: false,
			showing: showing,
			text: text,
		}, {
			closed: () => dispose(),
		});
	}

	return promise;
}

let popupIdCount = 0;
export const popups = ref<{
	id: number;
	component: Component;
	props: Record<string, any>;
	events: Record<string, any>;
}[]>([]);

const zIndexes = reactive({
	veryLow: 500000,
	low: 1000000,
	middle: 2000000,
	high: 3000000,
});
export const toastZIndex = computed(() => zIndexes.high + 1);

export function claimZIndex(priority: keyof typeof zIndexes = 'low'): number {
	zIndexes[priority] += 100;
	return zIndexes[priority];
}

// props に ref を許可するようにする
type PropsWithRefs<P> = { [K in keyof P]: MaybeRef<P[K]> };
type ComponentProps<T extends Component> = PropsWithRefs<CP<T>>;

// 関数の引数が any[] (もっとも広義なもの) かどうかを判定し、any[] の場合は排除 (never) するヘルパー
type FilterSpecificFunc<T> = T extends (...args: any[]) => void
	? (any[] extends Parameters<T> ? never : T)
	: T;

// オブジェクトの各プロパティに対して再帰的、あるいは単純に適用する型関数
type CleanFunctions<T> = {
	[K in keyof T]: T[K] extends (...args: any[]) => any
		? FilterSpecificFunc<T[K]>
		: T[K];
};

// emitの関数群をオブジェクト型に変換する（InstanceType<Component>['$emit']はFunctionalComponent = ジェネリックコンポーネントでは使用できない）
type ComponentEmitsObject<C extends Component, IE = OverloadToUnion<ComponentEmit<C>>> = CleanFunctions<{
	[K in IE extends (evName: infer U, ...args: any[]) => any ? U & PropertyKey : never]: IE extends (evName: K, ...args: infer A) => infer R
		? (...args: A) => R
		: (...args: any[]) => void;
}>;

// NOTE: ジェネリック型つきのコンポーネントでは、emitsの型推論がうまく働かない（型変数を取り出すことはできないため）
// NOTE: emitsがOverloadToUnionで対応しているオーバーロードの数を超える場合は、OverloadToUnionの個数を増やせばOK
export function popup<T extends Component>(
	component: T,
	props: ComponentProps<T>,
	events: Partial<ComponentEmitsObject<T>> = {},
): { dispose: () => void } {
	markRaw(component);

	const id = ++popupIdCount;
	const dispose = () => {
		nextTick(() => {
			popups.value = popups.value.filter(p => p.id !== id);
		});
	};
	const state = {
		component,
		props,
		events,
		id,
	};

	popups.value.push(state);

	return {
		dispose,
	};
}

export async function popupAsyncWithDialog<T extends Component>(
	componentFetching: Promise<T>,
	props: ComponentProps<T>,
	events: Partial<ComponentEmitsObject<T>> = {},
	signal?: AbortSignal,
): Promise<{ dispose: () => void }> {
	signal?.throwIfAborted();
	let component: T;
	let closeWaiting = () => { };

	const timer = window.setTimeout(() => {
		closeWaiting = waiting();
	}, 100); // コンポーネントがキャッシュされている場合にもwaitingが表示されて画面がちらつくのを防止するためにラグを追加
	const stopWaiting = () => { window.clearTimeout(timer); closeWaiting(); };
	signal?.addEventListener('abort', stopWaiting, { once: true });

	try {
		component = await componentFetching;
		signal?.throwIfAborted();
	} catch (err) {
		if (!signal?.aborted) alert({
			type: 'error',
			title: i18n.ts.somethingHappened,
			text: 'CODE: ASYNC_COMP_LOAD_FAIL',
		});
		throw err;
	} finally {
		signal?.removeEventListener('abort', stopWaiting);
		stopWaiting();
	}

	return popup(component, props, events);
}

export function pageWindow(path: string, options?: { plainCanvas?: boolean }) {
	if (!mainRouter.checkBeforeNavigate(path)) return;
	if (deviceKind === 'smartphone' || window.innerWidth <= 500) {
		mainRouter.pushByPath(path, 'forcePage');
		return;
	}
	const { dispose } = popup(MkPageWindow, {
		initialPath: path,
		plainCanvas: options?.plainCanvas,
	}, {
		closed: () => dispose(),
	});
}

function showToast(message: string, status: 'info' | 'success' | 'warning' | 'error', onClosed?: () => void): { dispose: () => void } {
	const previousToasts = popups.value.filter(item => item.component === MkToast);
	popups.value = popups.value.filter(item => item.component !== MkToast);
	for (const previous of previousToasts) previous.events.closed?.();
	let closed = false;
	const { dispose } = popup(MkToast, {
		message,
		status,
	}, {
		closed: close,
	});

	function close(): void {
		if (closed) return;
		closed = true;
		dispose();
		onClosed?.();
	}

	return { dispose: close };
}

export function toast(message: string, status: 'info' | 'success' | 'warning' | 'error' = 'info') {
	return showToast(message, status);
}

export function alert(props: {
	closeOnBackdrop?: boolean;
	type?: 'error' | 'info' | 'success' | 'warning' | 'waiting' | 'question';
	title?: string;
	text?: string;
	progress?: MkDialogProgress;
}): Promise<void> {
	return new Promise(resolve => {
		const { dispose } = popup(MkDialog, props, {
			done: () => {
				resolve();
			},
			closed: () => dispose(),
		});
	});
}

export function confirm(props: {
	closeOnBackdrop?: boolean;
	useHistory?: boolean;
	type: 'error' | 'info' | 'success' | 'warning' | 'waiting' | 'question';
	title?: string;
	text?: string;
	okText?: string;
	cancelText?: string;
}): Promise<{ canceled: boolean }> {
	return new Promise(resolve => {
		const { dispose } = popup(MkDialog, {
			...props,
			showCancelButton: true,
		}, {
			done: result => {
				resolve(result ? result : { canceled: true });
			},
			closed: () => dispose(),
		});
	});
}

type ActionsAction = {
	value: string;
	text: string;
	primary?: boolean;
	danger?: boolean;
};

export function actions<const T extends ActionsAction[]>(props: {
	closeOnBackdrop?: boolean;
	type: 'error' | 'info' | 'success' | 'warning' | 'waiting' | 'question';
	title?: string;
	text?: string;
	actions: T;
}): Promise<MkDialogReturnType<T[number]['value']>> {
	return new Promise(resolve => {
		const { dispose } = popup(MkDialog, {
			...props,
			actions: props.actions.map(a => ({
				text: a.text,
				primary: a.primary,
				danger: a.danger,
				callback: () => {
					resolve({ canceled: false, result: a.value });
				},
			})),
		}, {
			done: result => {
				resolve(result as MkDialogReturnType<T[number]['value']>);
			},
			closed: () => dispose(),
		});
	});
}

// default が指定されていたら result は null になり得ないことを保証する overload function
export function inputText(props: {
	closeOnBackdrop?: boolean;
	type?: 'text' | 'email' | 'password' | 'url' | 'search';
	title?: string;
	text?: string;
	placeholder?: string | null;
	autocomplete?: string;
	default: string;
	minLength?: number;
	maxLength?: number;
}): Promise<MkDialogReturnType<string>>;
// min lengthが指定されてたら result は null になり得ないことを保証する overload function
export function inputText(props: {
	closeOnBackdrop?: boolean;
	type?: 'text' | 'email' | 'password' | 'url' | 'search';
	title?: string;
	text?: string;
	placeholder?: string | null;
	autocomplete?: string;
	default?: string;
	minLength: number;
	maxLength?: number;
}): Promise<MkDialogReturnType<string>>;
export function inputText(props: {
	closeOnBackdrop?: boolean;
	type?: 'text' | 'email' | 'password' | 'url' | 'search';
	title?: string;
	text?: string;
	placeholder?: string | null;
	autocomplete?: string;
	default?: string | null;
	minLength?: number;
	maxLength?: number;
}): Promise<MkDialogReturnType<string | null>>;
export function inputText(props: {
	closeOnBackdrop?: boolean;
	type?: 'text' | 'email' | 'password' | 'url' | 'search';
	title?: string;
	text?: string;
	placeholder?: string | null;
	autocomplete?: string;
	default?: string | null;
	minLength?: number;
	maxLength?: number;
}): Promise<MkDialogReturnType<string | null>> {
	return new Promise(resolve => {
		const { dispose } = popup(MkDialog, {
			closeOnBackdrop: props.closeOnBackdrop,
			title: props.title,
			text: props.text,
			input: {
				type: props.type,
				placeholder: props.placeholder,
				autocomplete: props.autocomplete,
				default: props.default ?? null,
				minLength: props.minLength,
				maxLength: props.maxLength,
			},
		}, {
			done: result => {
				resolve(result as MkDialogReturnType<string | null>);
			},
			closed: () => dispose(),
		});
	});
}

// default が指定されていたら result は null になり得ないことを保証する overload function
export function inputNumber(props: {
	closeOnBackdrop?: boolean;
	title?: string;
	text?: string;
	placeholder?: string | null;
	autocomplete?: string;
	default: number;
}): Promise<MkDialogReturnType<number>>;
export function inputNumber(props: {
	closeOnBackdrop?: boolean;
	title?: string;
	text?: string;
	placeholder?: string | null;
	autocomplete?: string;
	default?: number | null;
}): Promise<MkDialogReturnType<number | null>>;
export function inputNumber(props: {
	closeOnBackdrop?: boolean;
	title?: string;
	text?: string;
	placeholder?: string | null;
	autocomplete?: string;
	default?: number | null;
}): Promise<MkDialogReturnType<number | null>> {
	return new Promise(resolve => {
		const { dispose } = popup(MkDialog, {
			closeOnBackdrop: props.closeOnBackdrop,
			title: props.title,
			text: props.text,
			input: {
				type: 'number',
				placeholder: props.placeholder,
				autocomplete: props.autocomplete,
				default: props.default ?? null,
			},
		}, {
			done: result => {
				resolve(result as MkDialogReturnType<number | null>);
			},
			closed: () => dispose(),
		});
	});
}

export function inputDatetime(props: {
	closeOnBackdrop?: boolean;
	title?: string;
	text?: string;
	placeholder?: string | null;
	default?: string | null;
}): Promise<MkDialogReturnType<Date>> {
	return new Promise(resolve => {
		const { dispose } = popup(MkDialog, {
			closeOnBackdrop: props.closeOnBackdrop,
			title: props.title,
			text: props.text,
			input: {
				type: 'datetime-local',
				placeholder: props.placeholder,
				default: props.default ?? null,
			},
		}, {
			done: result => {
				resolve(result != null && typeof result.result === 'string' ? { result: new Date(result.result), canceled: false } : { result: undefined, canceled: true });
			},
			closed: () => dispose(),
		});
	});
}

export function authenticateDialog(): Promise<{
	canceled: true; result: undefined;
} | {
	canceled: false; result: { password: string; token: string | null; };
}> {
	return new Promise(resolve => {
		const { dispose } = popup(defineAsyncComponent(() => import('@/components/MkPasswordDialog.vue')), {}, {
			done: result => {
				resolve(result ? { canceled: false, result } : { canceled: true, result: undefined });
			},
			closed: () => dispose(),
		});
	});
}

export function select<C extends OptionValue, D extends C | null = null>(props: {
	closeOnBackdrop?: boolean;
	title?: string;
	text?: string;
	default?: D;
	items: (MkSelectItem<C> | undefined)[];
}): Promise<MkDialogReturnType<Exclude<D, undefined> extends null ? C | null : C>> {
	return new Promise(resolve => {
		const { dispose } = popup(MkDialog, {
			closeOnBackdrop: props.closeOnBackdrop,
			title: props.title,
			text: props.text,
			select: {
				items: props.items.filter(x => x !== undefined),
				default: props.default ?? null,
			},
		}, {
			done: result => {
				resolve(result as MkDialogReturnType<Exclude<D, undefined> extends null ? C | null : C>);
			},
			closed: () => dispose(),
		});
	});
}

// 成功反馈统一用 toast，不再弹出需等待关闭的对勾弹窗；调用方应尽量传入说明结果的文案。
export function success(message: string = i18n.ts.operationSucceeded): Promise<void> {
	return new Promise(resolve => {
		showToast(message, 'success', resolve);
	});
}

export function waiting(options: { text?: string } = {}) {
	window.document.body.setAttribute('inert', 'true');

	const showing = ref(true);
	const isSuccess = ref(false);

	function done(doneOptions: { success?: boolean } = {}) {
		if (doneOptions.success) {
			isSuccess.value = true;
			window.setTimeout(() => {
				showing.value = false;
			}, 1000);
		} else {
			showing.value = false;
		}
	}

	// NOTE: dynamic importすると挙動がおかしくなる(showingの変更が伝播しない)
	const { dispose } = popup(MkWaitingDialog, {
		success: isSuccess,
		showing: showing,
		text: options.text,
	}, {
		closed: () => {
			window.document.body.removeAttribute('inert');
			dispose();
		},
	});

	return done;
}

export function form<F extends Form>(title: string, f: F, options: { closeOnBackdrop?: boolean } = {}): Promise<{ canceled: true, result?: undefined } | { canceled?: false, result: GetFormResultType<F> }> {
	return new Promise(resolve => {
		const { dispose } = popup(defineAsyncComponent(() => import('@/components/MkFormDialog.vue')), { title, form: f, ...options }, {
			done: result => {
				resolve(result as { canceled?: false, result: GetFormResultType<F> });
			},
			closed: () => dispose(),
		});
	});
}

type SelectUserOptions = { title?: string; includeSelf?: boolean; localOnly?: boolean; excludeUserIds?: string[]; candidates?: Misskey.entities.UserLite[] };

export function selectUser(opts: SelectUserOptions & { requireDetails: true; signal?: AbortSignal }): Promise<Misskey.entities.UserDetailed | null>;
export function selectUser(opts?: SelectUserOptions & { requireDetails?: false; signal?: AbortSignal }): Promise<Misskey.entities.UserLite | null>;
export async function selectUser(opts: SelectUserOptions & { requireDetails?: boolean; signal?: AbortSignal } = {}): Promise<Misskey.entities.UserLite | null> {
	const { signal, ...dialogProps } = opts;
	if (signal?.aborted) return null;
	return new Promise(resolve => {
		let settled = false;
		const { dispose } = popup(defineAsyncComponent(() => import('@/components/MkUserSelectDialog.vue')), dialogProps, {
			ok: user => finish(user),
			cancel: () => finish(null),
			closed: () => { finish(null); dispose(); },
		});

		function finish(user: Misskey.entities.UserLite | null) {
			if (settled) return;
			settled = true;
			signal?.removeEventListener('abort', abort);
			const result = user != null && dialogProps.candidates != null && !dialogProps.candidates.some(candidate => candidate.id === user.id) ? null : user;
			resolve(result);
		}

		function abort() { finish(null); dispose(); }

		signal?.addEventListener('abort', abort, { once: true });
	});
}

export async function selectRole(params: ComponentProps<typeof MkRoleSelectDialog_TypeReferenceOnly>): Promise<
	{ canceled: true; result: undefined; } |
	{ canceled: false; result: Misskey.entities.Role[] }
> {
	return new Promise((resolve) => {
		const { dispose } = popup(defineAsyncComponent(() => import('@/components/MkRoleSelectDialog.vue')), params, {
			done: roles => {
				resolve({ canceled: false, result: roles });
			},
			close: () => {
				resolve({ canceled: true, result: undefined });
			},
			closed: () => dispose(),
		});
	});
}

export async function pickEmoji(anchorElement: HTMLElement, opts: ComponentProps<typeof MkEmojiPickerDialog_TypeReferenceOnly>): Promise<string> {
	return new Promise(resolve => {
		const { dispose } = popup(defineAsyncComponent(() => import('@/components/MkEmojiPickerDialog.vue')), {
			anchorElement,
			...opts,
		}, {
			done: emoji => {
				resolve(emoji);
			},
			closed: () => dispose(),
		});
	});
}

export async function cropImageFile<F extends File | Blob>(imageFile: F, options: {
	aspectRatio: number | null;
}): Promise<F> {
	return new Promise(resolve => {
		const { dispose } = popup(defineAsyncComponent(() => import('@/components/MkCropperDialog.vue')), {
			imageFile: imageFile,
			aspectRatio: options.aspectRatio,
		}, {
			ok: x => {
				resolve(x as F);
			},
			closed: () => dispose(),
		});
	});
}

export function popupMenu(items: (MenuItem | null)[], anchorElement?: HTMLElement | EventTarget | null, options?: {
	align?: string;
	anchorAlign?: MenuAlign;
	placement?: MenuSide;
	matchAnchorWidth?: boolean;
	width?: number;
	style?: CSSProperties;
	closeRequested?: Readonly<Ref<boolean>>;
	onClosing?: () => void;
	onClosed?: () => void;
	onAction?: () => void;
	onBackdropClick?: (event: MouseEvent) => void;
	/** 默认关闭其他菜单面板；抽屉中的子菜单接替父菜单显示，需设为 false。 */
	exclusive?: boolean;
	debugDisablePredictionCone?: boolean;
	debugShowPredictionCone?: boolean;
}): Promise<void> {
	if (!(anchorElement instanceof HTMLElement)) {
		anchorElement = null;
	}

	let returnFocusTo = getHTMLElementOrNull(anchorElement) ?? getHTMLElementOrNull(window.document.activeElement);
	return new Promise(resolve => nextTick(() => {
		if (options?.closeRequested?.value) {
			resolve();
			options.onClosed?.();
			return;
		}
		if (options?.exclusive !== false) closeOtherMenus();
		const internalCloseRequested = ref(false);
		const closeRequested = computed(() => internalCloseRequested.value || options?.closeRequested?.value === true);
		const requestClose = () => { internalCloseRequested.value = true; };
		openMenuClosers.add(requestClose);
		const { dispose } = popup(MkPopupMenu, {
			items: items.filter(x => x != null),
			anchorElement,
			width: options?.width,
			menuStyle: options?.style,
			align: options?.align,
			anchorAlign: options?.anchorAlign,
			placement: options?.placement,
			matchAnchorWidth: options?.matchAnchorWidth,
			returnFocusTo,
			closeRequested,
			debugDisablePredictionCone: options?.debugDisablePredictionCone,
			debugShowPredictionCone: options?.debugShowPredictionCone,
		}, {
			closed: () => {
				openMenuClosers.delete(requestClose);
				resolve();
				dispose();
				returnFocusTo = null;
				options?.onClosed?.();
			},
			closing: () => {
				options?.onClosing?.();
			},
			actioned: () => {
				options?.onAction?.();
			},
			click: (event?: MouseEvent) => {
				if (event) options?.onBackdropClick?.(event);
			},
		});
	}));
}

let closeContextMenu: ((restoreFocus?: boolean) => void) | null = null;
const openMenuClosers = new Set<() => void>();

// 新菜单出现前收起其他菜单面板。新面板挂载后已成为最上层，点击外部只会关闭它，旧面板会残留。
function closeOtherMenus() {
	closeContextMenu?.(false);
	for (const close of [...openMenuClosers]) close();
}

export function contextMenu(items: MenuItem[], ev: PointerEvent): Promise<void> {
	closeOtherMenus();

	if (
		prefer.s.contextMenu === 'native' ||
		(prefer.s.contextMenu === 'appWithShift' && !ev.shiftKey)
	) {
		return Promise.resolve();
	}

	let returnFocusTo = getHTMLElementOrNull(ev.currentTarget ?? ev.target) ?? getHTMLElementOrNull(window.document.activeElement);
	ev.preventDefault();
	return new Promise(resolve => {
		let dispose: (() => void) | undefined;
		let closed = false;
		const close = (restoreFocus = true) => {
			if (closed) return;
			closed = true;
			if (closeContextMenu === close) closeContextMenu = null;
			resolve();
			dispose?.();

			// 替换菜单时不恢复旧焦点，避免干扰新菜单。
			if (restoreFocus && returnFocusTo != null) focusParent(returnFocusTo, true, false);
			returnFocusTo = null;
		};
		closeContextMenu = close;

		nextTick(() => {
			if (closed) return;
			({ dispose } = popup(MkContextMenu, {
				items,
				ev,
			}, {
				closed: (restoreFocus) => close(restoreFocus),
			}));
		});
	});
}

type PostFormSession = {
	key: string;
	ready: Promise<PostFormDialogController>;
	closed: Promise<void>;
};
let postFormSession: PostFormSession | undefined;
let openingPostForm = Promise.resolve();

export async function post(props: PostFormProps = {}): Promise<void> {
	const isLoggedIn = await pleaseLogin({
		openOnRemote: (props.initialText || props.initialNote ? {
			type: 'share',
			params: {
				text: props.initialText ?? props.initialNote?.text ?? '',
				visibility: props.initialVisibility ?? props.initialNote?.visibility ?? 'public',
				localOnly: (props.initialLocalOnly || props.initialNote?.localOnly) ? '1' : '0',
			},
		} : undefined),
	});
	if (!isLoggedIn) return;

	showMovedDialog();
	let session: PostFormSession | undefined;
	const opening = openingPostForm.then(async () => {
		const { resumeDraft: _draft, initialMinimized: _minimized, ...context } = props;
		const key = JSON.stringify(Object.entries(context)
			.filter(([name, value]) => value != null && name !== 'autofocus' && name !== 'fixed' && !(name === 'instant' && value === false))
			.sort(([left], [right]) => left.localeCompare(right)));
		if (postFormSession) {
			const existing = postFormSession;
			const controller = await existing.ready;
			controller.restore();
			if (existing.key === key || Object.values(props).every(value => value == null)) {
				session = existing;
				return;
			}
			if (!await controller.close()) {
				session = existing;
				return;
			}
			await existing.closed;
		}
		let resolveReady!: (controller: PostFormDialogController) => void;
		let resolveClosed!: () => void;
		const current: PostFormSession = {
			key,
			ready: new Promise(resolve => { resolveReady = resolve; }),
			closed: new Promise(resolve => { resolveClosed = resolve; }),
		};
		postFormSession = session = current;
		const { dispose } = popup(MkPostFormDialog, props, {
			ready: resolveReady,
			closed: () => {
				if (postFormSession === current) postFormSession = undefined;
				dispose();
				resolveClosed();
			},
		});
	});
	openingPostForm = opening.catch(() => {});
	await opening;
	return session?.closed;
}

/*
export function checkExistence(fileData: ArrayBuffer): Promise<any> {
	return new Promise((resolve, reject) => {
		const data = new FormData();
		data.append('md5', getMD5(fileData));

		api('drive/files/find-by-hash', {
			md5: getMD5(fileData)
		}).then(resp => {
			resolve(resp.length > 0 ? resp[0] : null);
		});
	});
}*/

export function chooseFileFromPc(
	options: {
		multiple?: boolean;
		accept?: string;
	} = {},
): Promise<File[]> {
	return new Promise((res, rej) => {
		const input = window.document.createElement('input');
		input.type = 'file';
		input.accept = options.accept ?? '';
		input.multiple = options.multiple ?? false;
		const finish = (files: File[]) => {
			input.onchange = null;
			input.oncancel = null;
			if ((window as any).__misskey_input_ref__ === input) {
				(window as any).__misskey_input_ref__ = null;
			}
			res(files);
		};
		input.onchange = () => finish(Array.from(input.files ?? []));
		input.oncancel = () => finish([]);

		// https://qiita.com/fukasawah/items/b9dc732d95d99551013d
		// iOS Safari で正常に動かす為のおまじない
		(window as any).__misskey_input_ref__ = input;

		input.click();
	});
}

export async function launchUploader(
	files: File[],
	options?: {
		folderId?: string | null;
		multiple?: boolean;
		features?: UploaderFeatures;
	},
): Promise<Misskey.entities.DriveFile[]> {
	return new Promise((res, rej) => {
		if (files.length === 0) return res([]);
		let dispose: (() => void) | undefined;
		let closed = false;
		popupAsyncWithDialog(import('@/components/MkUploaderDialog.vue').then(x => x.default), {
			files: markRaw(files),
			folderId: options?.folderId,
			multiple: options?.multiple,
			features: options?.features,
		}, {
			done: driveFiles => {
				res(driveFiles);
			},
			canceled: () => res([]),
			closed: () => {
				if (closed) return;
				closed = true;
				res([]);
				dispose?.();
			},
		}).then(d => {
			dispose = d.dispose;
			if (closed) dispose();
		}, rej);
	});
}

export const pageFolderTeleportCount = ref(0);

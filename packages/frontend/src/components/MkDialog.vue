<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<MkModal ref="modal" :preferType="'dialog'" :zPriority="'high'" :useHistory="useHistory" :closeOnBackdrop="(closeOnBackdrop ?? (!input || !!dateType)) && cancelableByBgClick" @click="cancel()" @closed="emit('closed')" @esc="cancel()">
	<div class="_dialogSurface" :class="[$style.root, { [$style.dateDialog]: dateType }]">
		<div v-if="icon" :class="[$style.icon, $style[type]]">
			<i :class="icon"></i>
		</div>
		<div
			v-else-if="!input && !select"
			:class="[$style.icon, $style[type]]"
		>
			<MkSystemIcon v-if="type === 'success'" :class="$style.iconInner" style="width: 45px;" type="success"/>
			<MkSystemIcon v-else-if="type === 'error'" :class="$style.iconInner" style="width: 45px;" type="error"/>
			<MkSystemIcon v-else-if="type === 'warning'" :class="$style.iconInner" style="width: 45px;" type="warn"/>
			<MkSystemIcon v-else-if="type === 'info'" :class="$style.iconInner" style="width: 45px;" type="info"/>
			<MkSystemIcon v-else-if="type === 'question'" :class="$style.iconInner" style="width: 45px;" type="question"/>
			<MkLoading v-else-if="type === 'waiting'" :class="$style.iconInner" :em="true"/>
		</div>
		<header v-if="title" :class="$style.title" class="_selectable"><Mfm :text="title"/></header>
		<div v-if="text" :class="$style.text" class="_selectable"><Mfm :text="text"/></div>
		<div v-if="progress" :class="$style.progressBlock">
			<progress :value="progress.value" :max="progress.max" :aria-label="progress.label ?? undefined"></progress>
			<span v-if="progress.label" :class="$style.progressLabel">{{ progress.label }}</span>
		</div>
		<MkDatePicker v-if="dateType" :modelValue="String(inputValue ?? '')" :type="dateType" embedded @update:modelValue="inputValue = $event" @validity="dateValid = $event" @close="cancel"/>
		<MkInput v-else-if="input" v-model="inputValue" autofocus :type="input.type || 'text'" :placeholder="input.placeholder || undefined" :autocomplete="input.autocomplete" :maxLength="input.maxLength" @keydown="onInputKeydown">
			<template v-if="input.type === 'password'" #prefix><i class="ti ti-lock"></i></template>
			<!-- maxLength 已限制输入，不会超出；字数不足的提示预留固定位置，出现和消失都不挤动布局。只要求非空时禁用确定按钮即可，不占位。 -->
			<template v-if="input.minLength && input.minLength > 1" #caption>
				<span :style="{ visibility: okButtonDisabledReason === 'charactersBelow' ? 'visible' : 'hidden' }" v-text="i18n.tsx._dialog.charactersBelow({ current: Array.from(String(inputValue ?? '')).length, min: input.minLength })"></span>
			</template>
		</MkInput>
		<MkSelect v-if="select" v-model="selectedValue" :items="selectDef" autofocus></MkSelect>
		<div v-if="(showOkButton || showCancelButton) && !actions" :class="$style.buttons">
			<MkButton v-if="showOkButton" data-testid="modal-dialog-ok" inline primary rounded :autofocus="!input && !select" :disabled="okButtonDisabledReason != null" @click="ok">{{ okText ?? ((showCancelButton || input || select) ? i18n.ts.ok : i18n.ts.gotIt) }}</MkButton>
			<MkButton v-if="showCancelButton || input || select" data-testid="modal-dialog-cancel" inline rounded @click="cancel">{{ cancelText ?? i18n.ts.cancel }}</MkButton>
		</div>
		<div v-if="actions" :class="$style.buttons">
			<MkButton v-for="action in actions" :key="action.text" inline rounded :primary="action.primary" :danger="action.danger" @click="() => { action.callback(); modal?.close(); }">{{ action.text }}</MkButton>
		</div>
	</div>
</MkModal>
</template>

<script lang="ts">
export type Result = string | number | true | null;
export type MkDialogReturnType<T = Result> = { canceled: true, result: undefined } | { canceled: false, result: T };
export type MkDialogProgress = {
	value: number;
	max: number;
	label?: string;
};
</script>

<script lang="ts" setup>
import { ref, useTemplateRef, computed } from 'vue';
import MkModal from '@/components/MkModal.vue';
import MkButton from '@/components/MkButton.vue';
import MkInput from '@/components/MkInput.vue';
import MkDatePicker from '@/components/MkDatePicker.vue';
import MkSelect from '@/components/MkSelect.vue';
import type { MkSelectItem } from '@/components/MkSelect.vue';
import type { OptionValue } from '@/types/option-value.js';
import { useMkSelect } from '@/composables/use-mkselect.js';
import { i18n } from '@/i18n.js';

type Input = {
	type?: 'text' | 'number' | 'password' | 'email' | 'url' | 'date' | 'time' | 'search' | 'datetime-local';
	placeholder?: string | null;
	autocomplete?: string;
	default: string | number | null;
	minLength?: number;
	maxLength?: number;
};

type Select = {
	items: MkSelectItem[];
	default: OptionValue | null;
};

const props = withDefaults(defineProps<{
	type?: 'success' | 'error' | 'warning' | 'info' | 'question' | 'waiting';
	title?: string;
	text?: string;
	progress?: MkDialogProgress;
	input?: Input;
	select?: Select;
	icon?: string;
	actions?: {
		text: string;
		primary?: boolean,
		danger?: boolean,
		callback: (...args: unknown[]) => void;
	}[];
	showOkButton?: boolean;
	showCancelButton?: boolean;
	cancelableByBgClick?: boolean;
	closeOnBackdrop?: boolean;
	useHistory?: boolean;
	okText?: string;
	cancelText?: string;
}>(), {
	type: 'info',
	showOkButton: true,
	showCancelButton: false,
	cancelableByBgClick: true,
	closeOnBackdrop: undefined,
});

const emit = defineEmits<{
	(ev: 'done', v: MkDialogReturnType): void;
	(ev: 'closed'): void;
}>();

const modal = useTemplateRef('modal');

const inputValue = ref<string | number | null>(props.input?.default ?? null);
const dateType = computed(() => props.input?.type === 'date' || props.input?.type === 'time' || props.input?.type === 'datetime-local' ? props.input.type : null);
const dateValid = ref(true);

const okButtonDisabledReason = computed<null | 'charactersExceeded' | 'charactersBelow' | 'invalidDate'>(() => {
	if (dateType.value && !dateValid.value) return 'invalidDate';
	if (props.input) {
		if (props.input.minLength) {
			if (inputValue.value == null || Array.from(String(inputValue.value)).length < props.input.minLength) {
				return 'charactersBelow';
			}
		}
		if (props.input.maxLength) {
			if (inputValue.value && Array.from(String(inputValue.value)).length > props.input.maxLength) {
				return 'charactersExceeded';
			}
		}
	}

	return null;
});

const {
	def: selectDef,
	model: selectedValue,
} = useMkSelect({
	items: computed(() => props.select?.items ?? []),
	initialValue: props.select?.default ?? null,
});

// overload function を使いたいので lint エラーを無視する
function done(canceled: true): void;
function done(canceled: false, result: Result): void; // eslint-disable-line no-redeclare

function done(canceled: boolean, result?: Result): void { // eslint-disable-line no-redeclare
	emit('done', { canceled, result } as MkDialogReturnType);
	modal.value?.close();
}

async function ok() {
	if (!props.showOkButton) return;

	const result =
		props.input ? inputValue.value :
		props.select ? selectedValue.value :
		true;
	done(false, result);
}

function cancel() {
	done(true);
}

function onInputKeydown(evt: KeyboardEvent) {
	if (evt.key === 'Enter' && okButtonDisabledReason.value === null) {
		evt.preventDefault();
		evt.stopPropagation();
		ok();
	}
}
</script>

<style lang="scss" module>
@use '@/styles/dialog.scss' as dialog;

.root {
	@include dialog.surface;
	position: relative;
	margin: auto;
	padding: var(--MI-cardPadding);
	min-width: min(320px, 100%);
	max-width: min(480px, 100%);
	box-sizing: border-box;
	text-align: center;
}

.icon {
	display: grid;
	place-items: center;
	width: 64px;
	height: 64px;
	margin: 0 auto 16px;
	border-radius: 50%;
	background: radial-gradient(circle at 30% 20%, var(--MI_THEME-panel), color-mix(in srgb, var(--MI-dialogTone) 12%, var(--MI_THEME-panel)));
	font-size: 24px;

	&.info,
	&.question,
	&.waiting {
		color: var(--MI-dialogInk);
	}

	&.success {
		color: var(--MI_THEME-success);
	}

	&.warning {
		color: var(--MI_THEME-warn);
	}

	&.error {
		color: var(--MI_THEME-error);
	}

	& + .title {
		margin-top: 8px;
	}
}

// 仅覆盖弹窗内图标的默认色，不影响其他页面的 MkSystemIcon。
.root .icon > .iconInner {
	color: inherit;
}

.dateDialog {
	width: 336px;
	min-width: 0;
	max-width: calc(100vw - 32px);
}

.iconInner {
	display: block;
	margin: 0 auto;
}

.title {
	margin: 0 0 8px 0;
	font-weight: bold;
	font-size: 1.2em;
	line-height: 1.5;

	& + .text {
		margin-top: 8px;
	}
}

.text {
	color: color-mix(in srgb, var(--MI_THEME-fg) 82%, transparent);
	margin: 16px 0 0 0;
	line-height: 1.7;
	overflow-wrap: anywhere;
}

.progressBlock {
	margin: 16px 0 0 0;
	display: flex;
	flex-direction: column;
	gap: 8px;
	align-items: center;
}

.progressLabel {
	font-size: .85em;
	color: var(--MI_THEME-fgTransparentWeak);
}

.buttons {
	@include dialog.actions;
	margin-top: 24px;
}
</style>

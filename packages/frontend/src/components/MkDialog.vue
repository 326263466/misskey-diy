<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<MkModal ref="modal" :admin="adminSurface" :preferType="'dialog'" :zPriority="'high'" :useHistory="useHistory" :closeOnBackdrop="(closeOnBackdrop ?? (!input || !!dateType)) && cancelableByBgClick" @click="cancel()" @closed="emit('closed')" @esc="cancel()">
	<div :class="[adminSurface ? ['_adminDialogSurface', $style.messageBox] : ['_dialogSurface', $style.root, { [$style.actionDialog]: actions, [$style.dateDialog]: dateType, [$style.inputDialog]: input && !dateType }], { [$style.compact]: compactDialog }]" :role="adminSurface ? 'dialog' : undefined" :aria-modal="adminSurface || undefined" :aria-labelledby="adminSurface ? headingId : undefined">
		<header v-if="adminSurface" :class="$style.messageHeader">
			<h2 :id="headingId" class="_selectable"><Mfm :text="title || (type === 'error' ? i18n.ts.error : showCancelButton || input || select ? i18n.ts.confirm : i18n.ts.info)"/></h2>
			<MkCloseButton v-if="showCancelButton || checkboxLabel || input || select || actions" :class="$style.messageClose" @click="cancel"/>
		</header>
		<div v-else-if="icon" :class="[$style.icon, $style[type]]">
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
		<MkCloseButton v-if="!adminSurface && checkboxLabel" :class="$style.close" @click="cancel"/>
		<header v-if="!adminSurface && title" :class="$style.title" class="_selectable"><Mfm :text="title"/></header>
		<div :class="adminSurface ? [$style.messageBody, '_gaps_s'] : undefined">
			<div v-if="text" :class="adminSurface ? $style.messageText : $style.text" class="_selectable">
				<i v-if="adminSurface && messageIcon" :class="[messageIcon, $style.messageIcon, $style[type]]" aria-hidden="true"></i>
				<Mfm :text="text"/>
			</div>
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
			<label v-if="checkboxLabel" :class="$style.checkbox">
				<input v-model="checked" type="checkbox">
				{{ checkboxLabel }}
			</label>
		</div>
		<div v-if="(showOkButton || showCancelButton) && !actions" :class="adminSurface ? $style.messageButtons : $style.buttons">
			<MkButton v-if="adminSurface && (showCancelButton || input || select)" data-testid="modal-dialog-cancel" inline @click="cancel">{{ cancelText ?? i18n.ts.cancel }}</MkButton>
			<MkButton v-if="showOkButton" data-testid="modal-dialog-ok" inline primary :rounded="!adminSurface" :autofocus="!input && !select" :disabled="okButtonDisabledReason != null" @click="ok">{{ okText ?? defaultOkText }}</MkButton>
			<MkButton v-if="!adminSurface && (showCancelButton || input || select)" data-testid="modal-dialog-cancel" inline rounded @click="cancel">{{ cancelText ?? i18n.ts.cancel }}</MkButton>
		</div>
		<div v-if="actions" :class="adminSurface ? $style.messageButtons : ['_buttonsCenter', $style.actionButtons]">
			<MkButton v-for="action in actions" :key="action.text" inline :small="!adminSurface" :primary="action.primary" :danger="action.danger" @click="() => { action.callback(); modal?.close(); }">{{ action.text }}</MkButton>
		</div>
	</div>
</MkModal>
</template>

<script lang="ts">
export type Result = string | number | true | null;
export type MkDialogReturnType<T = Result> = { canceled: true, result: undefined } | { canceled: false, result: T, checked?: boolean };
export type MkDialogProgress = {
	value: number;
	max: number;
	label?: string;
};
</script>

<script lang="ts" setup>
import { useAdminPresentation } from '@/admin/context.js';
import { ref, useId, useTemplateRef, computed } from 'vue';
import * as mfm from 'mfm-js';
import MkModal from '@/components/MkModal.vue';
import MkButton from '@/components/MkButton.vue';
import MkCloseButton from '@/components/MkCloseButton.vue';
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
	admin?: boolean;
	compact?: boolean;
	type?: 'success' | 'error' | 'warning' | 'info' | 'question' | 'waiting';
	title?: string;
	text?: string;
	progress?: MkDialogProgress;
	input?: Input;
	select?: Select;
	checkboxLabel?: string;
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
	admin: undefined,
	compact: undefined,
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
const adminSurface = useAdminPresentation(() => props.admin);
const compactDialog = computed(() => {
	if (props.compact != null) return props.compact;
	if (adminSurface.value || props.type !== 'info' || !props.text?.trim() || props.input || props.select || props.checkboxLabel || props.progress || props.actions || props.showCancelButton) return false;
	const content = [props.title, props.text].filter(Boolean).join('\n');
	return Array.from(content).length <= 120 && content.split('\n').length <= 3 && mfm.parse(content).every(node => node.type === 'text');
});
const headingId = useId();
const messageIcon = computed(() => props.icon ?? ({
	warning: 'ti ti-alert-triangle',
	error: 'ti ti-circle-x',
	success: 'ti ti-circle-check',
	info: props.input || props.select ? null : 'ti ti-info-circle',
	question: 'ti ti-help-circle',
	waiting: 'ti ti-clock',
})[props.type]);

const inputValue = ref<string | number | null>(props.input?.default ?? null);
const checked = ref(false);
const dateType = computed(() => props.input?.type === 'date' || props.input?.type === 'time' || props.input?.type === 'datetime-local' ? props.input.type : null);
const dateValid = ref(true);
const defaultOkText = computed(() => {
	if (props.select || dateType.value) return i18n.ts._dialog.confirmSelection;
	if (props.input) return i18n.ts._dialog.confirmInput;
	return props.showCancelButton || props.checkboxLabel ? i18n.ts.ok : i18n.ts.gotIt;
});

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

function done(response: MkDialogReturnType): void {
	emit('done', response);
	modal.value?.close();
}

async function ok() {
	if (!props.showOkButton) return;

	const result =
		props.input ? inputValue.value :
		props.select ? selectedValue.value :
		true;
	const response = { canceled: false, result } as const;
	done(props.checkboxLabel ? { ...response, checked: checked.value } : response);
}

function cancel() {
	done({ canceled: true, result: undefined });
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
@use '@/admin/styles/dialog.scss' as adminDialog;

.messageBox {
	@include adminDialog.surface;
	position: relative;
	box-sizing: border-box;
	width: min(440px, 100%);
	min-width: 0;
	padding: 0;
	overflow: clip;
	font-size: 14px;
	text-align: start;
	overflow-wrap: anywhere;
}

.messageHeader {
	@include adminDialog.header;
	display: flex;
	align-items: center;
	justify-content: space-between;
	gap: 12px;

	> h2 {
		@include adminDialog.title;
		min-width: 0;
	}
}

.messageClose {
	@include adminDialog.closeButton;
	font-size: 16px;
}

.messageBody {
	@include adminDialog.body;
}

.messageText {
	display: flex;
	align-items: center;
	gap: 10px;
	padding: 0;
	line-height: 1.6;
}

.messageIcon {
	flex-shrink: 0;
	color: var(--MI_THEME-infoFg);
	font-size: 20px;

	&.warning { color: var(--MI_THEME-warn); }
	&.error { color: var(--MI_THEME-error); }
	&.success { color: var(--MI_THEME-success); }
}

.messageButtons {
	@include adminDialog.footer;
	display: flex;
	flex-wrap: wrap;
	justify-content: end;
	gap: 8px;
}

.root {
	@include dialog.surface;
	position: relative;
	padding: var(--MI-cardPadding);
	min-width: min(320px, 100%);
	max-width: min(400px, 100%);
	box-sizing: border-box;
	text-align: center;
}

.close {
	position: absolute;
	inset-block-start: var(--MI-marginHalf);
	inset-inline-end: var(--MI-marginHalf);
}

.checkbox {
	display: flex;
	align-items: center;
	gap: .5em;
	width: fit-content;
	max-width: 100%;
	min-height: 24px;
	margin: var(--MI-margin) auto 0;
	font-size: .9em;
	cursor: pointer;

	> input {
		margin: 0;
		accent-color: var(--MI-dialogInk, var(--MI_THEME-accent));
	}
}

.icon {
	display: grid;
	place-items: center;
	width: 45px;
	height: 45px;
	margin: 0 auto 16px;
	font-size: 32px;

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

.actionDialog {
	width: max-content;
	max-width: 100%;
	overflow-wrap: anywhere;

	.text { max-inline-size: 64ch; margin-inline: auto; }
}

.inputDialog {
	width: min(360px, 100%);
	min-width: 0;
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

	& + .text,
	& + div > .text {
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

.actionButtons {
	margin-top: var(--MI-margin);
	> * { max-width: 100%; }
}

.compact {
	width: min(320px, 100%);
	min-width: 0;
	padding: var(--MI-margin);

	.icon {
		width: 32px;
		height: 32px;
		margin-bottom: var(--MI-marginHalf);
		font-size: 24px;
	}

	.iconInner {
		max-width: 32px;
		max-height: 32px;
	}

	.title { font-size: 1.1em; }
	.text { font-size: .9em; }
	.buttons { margin-top: var(--MI-margin); }
}
</style>

<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<div ref="rootEl" :class="$style.root">
	<ul :class="$style.choices">
		<li v-for="(choice, index) in choices" :key="index" :class="$style.choice">
			<MkInput :class="$style.choiceInput" small :modelValue="choice" :error="choiceErrors?.[index]" @update:modelValue="onInput(index, $event)">
				<template #label>{{ i18n.tsx._poll.choiceN({ n: index + 1 }) }}</template>
			</MkInput>
			<button type="button" class="_button _iconButton" :class="$style.remove" :aria-label="`${i18n.ts.remove} ${i18n.tsx._poll.choiceN({ n: index + 1 })}`" @click="remove(index)">
				<i class="ti ti-x" aria-hidden="true"></i>
			</button>
		</li>
	</ul>
	<p v-if="choicesError" :id="choicesErrorId" role="alert" :class="$style.error">{{ choicesError }}</p>
	<button ref="addButton" type="button" class="_textButton" :class="$style.add" :disabled="choices.length >= 10" :aria-describedby="choicesError ? choicesErrorId : undefined" @click="add"><i class="ti ti-plus" aria-hidden="true"></i> {{ choices.length < 10 ? i18n.ts.add : i18n.ts._poll.noMore }}</button>
	<div :class="$style.settings">
		<div :class="$style.settingsRow">
			<MkSwitch v-model="multiple" :class="$style.multiple">{{ i18n.ts._poll.canMultipleVote }}</MkSwitch>
			<MkSelect v-model="expiration" :items="expirationDef" :class="$style.expiration" small>
				<template #label>{{ i18n.ts._poll.expiration }}</template>
			</MkSelect>
		</div>
		<div v-if="expiration === 'at'" :class="$style.deadline">
			<MkInput v-model="atDate" small type="date" :class="$style.input" :error="expirationError">
				<template #label>{{ i18n.ts._poll.deadlineDate }}</template>
			</MkInput>
			<MkInput v-model="atTime" small type="time" :class="$style.input" :error="expirationError">
				<template #label>{{ i18n.ts._poll.deadlineTime }}</template>
			</MkInput>
		</div>
		<div v-else-if="expiration === 'after'" :class="$style.deadline">
			<MkInput v-model="after" small type="number" :min="1" :step="1" :class="$style.input" :error="expirationError">
				<template #label>{{ i18n.ts._poll.duration }}</template>
			</MkInput>
			<MkSelect v-model="unit" :items="unitDef" small :class="$style.input">
				<template #label>{{ i18n.ts._poll.durationUnit }}</template>
			</MkSelect>
		</div>
	</div>
</div>
</template>

<script lang="ts" setup>
import { ref, useId, useTemplateRef, watch } from 'vue';
import MkInput from './MkInput.vue';
import MkSelect from './MkSelect.vue';
import MkSwitch from './MkSwitch.vue';
import { formatDateTimeString } from '@/utility/format-time-string.js';
import { addTime } from '@/utility/time.js';
import { i18n } from '@/i18n.js';
import { useMkSelect } from '@/composables/use-mkselect.js';

export type PollEditorModelValue = {
	expiresAt: number | null;
	expiredAfter: number | null;
	choices: string[];
	multiple: boolean;
};

const props = defineProps<{
	modelValue: PollEditorModelValue;
	choiceErrors?: (string | null)[];
	choicesError?: string | null;
	expirationError?: string | null;
}>();
const emit = defineEmits<{
	(ev: 'update:modelValue', v: PollEditorModelValue): void;
}>();

const choices = ref([...props.modelValue.choices]);
const rootEl = useTemplateRef('rootEl');
const addButton = useTemplateRef('addButton');
const choicesErrorId = useId();
const multiple = ref(props.modelValue.multiple);
const {
	model: expiration,
	def: expirationDef,
} = useMkSelect({
	items: [
		{ label: i18n.ts._poll.infinite, value: 'infinite' },
		{ label: i18n.ts._poll.at, value: 'at' },
		{ label: i18n.ts._poll.after, value: 'after' },
	],
	initialValue: 'infinite',
});
const atDate = ref(formatDateTimeString(addTime(new Date(), 1, 'day'), 'yyyy-MM-dd'));
const atTime = ref('00:00');
const after = ref(1);
const {
	model: unit,
	def: unitDef,
} = useMkSelect({
	items: [
		{ label: i18n.ts._time.second, value: 'second' },
		{ label: i18n.ts._time.minute, value: 'minute' },
		{ label: i18n.ts._time.hour, value: 'hour' },
		{ label: i18n.ts._time.day, value: 'day' },
	],
	initialValue: 'day',
});

if (props.modelValue.expiresAt != null) {
	expiration.value = 'at';
	const expiresAt = new Date(props.modelValue.expiresAt);
	atDate.value = formatDateTimeString(expiresAt, 'yyyy-MM-dd');
	atTime.value = formatDateTimeString(expiresAt, 'HH:mm');
} else if (typeof props.modelValue.expiredAfter === 'number') {
	expiration.value = 'after';
	after.value = props.modelValue.expiredAfter / 1000;
	unit.value = 'second';
} else {
	expiration.value = 'infinite';
}

function onInput(i: number, value: string) {
	choices.value[i] = value;
}

function add() {
	if (choices.value.length >= 10) return;
	choices.value.push('');
}

function remove(i: number) {
	choices.value = choices.value.filter((_, _i) => _i !== i);
}

function get(): PollEditorModelValue {
	const calcAt = () => {
		const date = new Date(`${atDate.value}T${atTime.value}`);
		if (formatDateTimeString(date, 'yyyy-MM-dd') !== atDate.value || formatDateTimeString(date, 'HH:mm') !== atTime.value) return NaN;
		return date.getTime();
	};

	const calcAfter = () => {
		if (!Number.isSafeInteger(after.value) || after.value < 1) return NaN;
		const multiplier = { second: 1000, minute: 60000, hour: 3600000, day: 86400000 };
		return after.value * multiplier[unit.value];
	};

	return {
		choices: [...choices.value],
		multiple: multiple.value,
		expiresAt: expiration.value === 'at' ? calcAt() : null,
		expiredAfter: expiration.value === 'after' ? calcAfter() : null,
	};
}

watch([choices, multiple, expiration, atDate, atTime, after, unit], () => emit('update:modelValue', get()), {
	deep: true,
});

function focusInvalid() {
	const choicesTarget = props.choicesError && !props.choiceErrors?.some(Boolean)
		? addButton.value?.disabled ? rootEl.value?.querySelector<HTMLInputElement>('input') : addButton.value
		: null;
	const target = choicesTarget ?? rootEl.value?.querySelector<HTMLInputElement>('input[aria-invalid="true"]');
	target?.focus();
	target?.scrollIntoView({ block: 'nearest' });
}

defineExpose({ focusInvalid });
</script>

<style lang="scss" module>
.root { display: grid; gap: var(--MI-marginHalf); min-width: 0; container-type: inline-size; }
.choices { display: grid; grid-template-columns: fit-content(35%) minmax(0, 1fr) 32px; align-items: center; gap: var(--MI-marginHalf); margin: 0; padding: 0; list-style: none; }
.choice { display: grid; grid-column: 1 / -1; grid-template-columns: subgrid; align-items: center; min-width: 0; }
.choiceInput { display: grid; grid-column: span 2; grid-template-columns: subgrid; align-items: center; min-width: 0; }
.choiceInput > [id$="-label"], .expiration > [id$="-label"] { padding: 0; overflow-wrap: anywhere; }
.choiceInput > [id$="-error"] { grid-column: 1 / -1; }
.error { margin: 0; color: var(--MI_THEME-error); font-size: .85em; line-height: 1.4; }
.remove { align-self: start; width: 32px; height: 32px; color: var(--MI_THEME-fgTransparentWeak); }
.add { justify-self: start; min-height: 28px; font-size: .9em; }
.settings { display: grid; gap: var(--MI-marginHalf); padding-top: var(--MI-marginHalf); border-top: var(--MI-divider); }
.settingsRow { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: var(--MI-marginHalf); }
.multiple { align-items: center; }
.expiration { display: grid; grid-template-columns: fit-content(40%) minmax(6em, 1fr); align-items: center; gap: var(--MI-marginHalf); min-width: 0; }
.deadline { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); align-items: end; gap: var(--MI-marginHalf); }
.input { min-width: 0; }
@container (max-width: 270px) {
	.expiration { width: 100%; }
	.deadline { grid-template-columns: minmax(0, 1fr); }
}
</style>

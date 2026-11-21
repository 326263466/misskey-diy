<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<MkModalWindow ref="dialogEl" :width="440" :height="420" autoHeight :closeButtonRight="true" headerIcon="ti ti-calendar-time" @close="cancel" @closed="emit('closed')">
	<template #header>{{ i18n.ts.schedulePost }}</template>
	<form :id="formId" :class="$style.content" @submit.prevent="save">
		<label :class="$style.row">
			<span :class="$style.label"><i class="ti ti-calendar" aria-hidden="true"></i>{{ i18n.ts._datePicker.date }}</span>
			<input v-model="date" :class="$style.input" type="date" required :min="minimumDate" max="9999-12-31" :aria-describedby="descriptionId" :aria-invalid="validationMessage != null || undefined">
		</label>
		<label :class="$style.row">
			<span :class="$style.label"><i class="ti ti-clock" aria-hidden="true"></i>{{ i18n.ts._poll.deadlineTime }}</span>
			<input v-model="time" :class="$style.input" type="time" required step="60" :aria-describedby="descriptionId" :aria-invalid="validationMessage != null || undefined">
		</label>
		<div :class="[$style.row, $style.timezone]">
			<span :class="$style.label"><i class="ti ti-world" aria-hidden="true"></i>{{ i18n.ts._widgetOptions._clock.timezone }}</span>
			<span :class="$style.zoneValue">{{ timeZone }}</span>
		</div>
		<p :id="descriptionId" :class="[$style.description, { [$style.invalid]: validationMessage != null }]" role="status">{{ validationMessage ?? i18n.tsx.scheduleToPostOnX({ x: formattedDate }) }}</p>
	</form>
	<template #footer>
		<div class="_dialogActions">
			<MkButton rounded @click="cancel">{{ i18n.ts.cancel }}</MkButton>
			<MkButton rounded primary type="submit" :form="formId" :disabled="validationMessage != null || closing">{{ i18n.ts.confirm }}</MkButton>
		</div>
	</template>
</MkModalWindow>
</template>

<script lang="ts" setup>
import { computed, onBeforeUnmount, onMounted, ref, useId, useTemplateRef } from 'vue';
import { dateTimeFormat, timeZone } from '@@/js/intl-const.js';
import MkModalWindow from '@/components/MkModalWindow.vue';
import MkButton from '@/components/MkButton.vue';
import { i18n } from '@/i18n.js';

const props = defineProps<{ initialValue?: number }>();
const emit = defineEmits<{
	(ev: 'done', value: number): void;
	(ev: 'closed'): void;
}>();
const dialogEl = useTemplateRef('dialogEl');
const formId = useId();
const descriptionId = useId();
const now = ref(Date.now());
const initial = new Date(props.initialValue != null && Number.isFinite(props.initialValue) && Number.isFinite(new Date(props.initialValue).getTime())
	? props.initialValue : Math.ceil((now.value + 60 * 60 * 1000) / 60_000) * 60_000);
const pad = (value: number) => String(value).padStart(2, '0');
const dateString = (value: Date) => `${String(value.getFullYear()).padStart(4, '0')}-${pad(value.getMonth() + 1)}-${pad(value.getDate())}`;
const timeString = (value: Date) => `${pad(value.getHours())}:${pad(value.getMinutes())}`;
const initialDate = dateString(initial);
const initialTime = timeString(initial);
const date = ref(initialDate);
const time = ref(initialTime);
const closing = ref(false);
const minimumDate = computed(() => dateString(new Date(now.value)));
const timestamp = computed(() => {
	if (!/^\d{4}-\d{2}-\d{2}$/.test(date.value) || !/^\d{2}:\d{2}$/.test(time.value)) return NaN;
	const value = new Date(`${date.value}T${time.value}`);
	// Reject invalid calendar dates and nonexistent local times during DST changes.
	if (!Number.isFinite(value.getTime()) || value.getFullYear() < 1 || dateString(value) !== date.value || timeString(value) !== time.value) return NaN;
	return date.value === initialDate && time.value === initialTime ? initial.getTime() : value.getTime();
});
const validationMessage = computed(() => !Number.isFinite(timestamp.value)
	? i18n.ts._widgetCountdown.invalidDate
	: timestamp.value <= now.value ? i18n.ts._widgetCountdown.futureDateRequired : null);
const formattedDate = computed(() => Number.isFinite(timestamp.value) ? dateTimeFormat.format(timestamp.value) : '');
let clock: number | undefined;

onMounted(() => { clock = window.setInterval(() => { now.value = Date.now(); }, 1000); });
onBeforeUnmount(() => { if (clock != null) window.clearInterval(clock); });

function save() {
	if (closing.value) return;
	now.value = Date.now();
	if (validationMessage.value != null) return;
	closing.value = true;
	emit('done', timestamp.value);
	dialogEl.value?.close();
}

function cancel() {
	if (closing.value) return;
	closing.value = true;
	dialogEl.value?.close();
}
</script>

<style lang="scss" module>
@use '@/styles/input.scss' as input;

.content { padding: 0 var(--MI-cardPadding, 18px); }
.row { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1.7fr); align-items: center; gap: 12px; min-height: 56px; border-bottom: var(--MI-divider); }
.label { display: flex; align-items: center; gap: 8px; min-width: 0; color: var(--MI_THEME-fgTransparentWeak); }
.input { @include input.field; box-sizing: border-box; width: 100%; min-width: 0; min-height: 36px; padding: 6px 10px; border-radius: var(--MI-radius); font: inherit; color: var(--MI_THEME-fg); }
.timezone { min-height: 44px; border-bottom: 0; font-size: 0.9em; }
.zoneValue { min-width: 0; overflow-wrap: anywhere; text-align: end; color: var(--MI_THEME-fgTransparentWeak); }
.description { margin: 4px 0 var(--MI-cardPadding, 18px); line-height: 1.6; font-size: 0.85em; color: var(--MI_THEME-fgTransparentWeak); }
.invalid { color: var(--MI_THEME-error); }

@container (max-width: 340px) {
	.row { grid-template-columns: minmax(0, 1fr) minmax(0, 2fr); gap: 8px; }
	.label { gap: 6px; }
}
</style>

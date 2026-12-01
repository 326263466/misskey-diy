<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<MkModalWindow ref="dialogEl" :width="440" :height="540" autoHeight :closeButtonRight="true" headerIcon="ti ti-calendar-time" @close="cancel" @closed="emit('closed')">
	<template #header>{{ i18n.ts.schedulePost }}</template>
	<form :id="formId" :class="$style.content" novalidate @submit.prevent="save">
		<MkDatePicker v-model="dateTime" type="datetime-local" :min="minimumDate" embedded @validity="pickerValid = $event" @close="cancel"/>
		<div :class="$style.timezone">
			<span :class="$style.label"><i class="ti ti-world" aria-hidden="true"></i>{{ i18n.ts._widgetOptions._clock.timezone }}</span>
			<span :class="$style.zoneValue">{{ timeZone }}</span>
		</div>
		<p v-if="pickerValid" :class="[$style.description, { [$style.invalid]: validationMessage != null }]" role="status">{{ validationMessage ?? i18n.tsx.scheduleToPostOnX({ x: formattedDate }) }}</p>
	</form>
	<template #footer>
		<div class="_buttonsCenter">
			<MkButton small @click="cancel">{{ i18n.ts.cancel }}</MkButton>
			<MkButton small primary type="submit" :form="formId" :disabled="!pickerValid || validationMessage != null || closing">{{ i18n.ts.schedulePost }}</MkButton>
		</div>
	</template>
</MkModalWindow>
</template>

<script lang="ts" setup>
import { computed, onBeforeUnmount, onMounted, ref, useId, useTemplateRef } from 'vue';
import { dateTimeFormat, timeZone } from '@@/js/intl-const.js';
import MkModalWindow from '@/components/MkModalWindow.vue';
import MkButton from '@/components/MkButton.vue';
import MkDatePicker from '@/components/MkDatePicker.vue';
import { i18n } from '@/i18n.js';

const props = defineProps<{ initialValue?: number }>();
const emit = defineEmits<{
	(ev: 'done', value: number): void;
	(ev: 'closed'): void;
}>();
const dialogEl = useTemplateRef('dialogEl');
const formId = useId();
const now = ref(Date.now());
const initial = new Date(props.initialValue != null && Number.isFinite(props.initialValue) && Number.isFinite(new Date(props.initialValue).getTime())
	? props.initialValue : Math.ceil((now.value + 60 * 60 * 1000) / 60_000) * 60_000);
const pad = (value: number) => String(value).padStart(2, '0');
const dateString = (value: Date) => `${String(value.getFullYear()).padStart(4, '0')}-${pad(value.getMonth() + 1)}-${pad(value.getDate())}`;
const localMinute = (value: Date) => `${dateString(value)}T${pad(value.getHours())}:${pad(value.getMinutes())}`;
const initialMinute = localMinute(initial);
const dateTime = ref(initialMinute);
const pickerValid = ref(false);
const closing = ref(false);
const minimumDate = computed(() => `${dateString(new Date(now.value))}T00:00`);
const timestamp = computed(() => {
	const value = new Date(dateTime.value);
	// Reject invalid calendar dates and nonexistent local times during DST changes.
	if (!Number.isFinite(value.getTime()) || localMinute(value) !== dateTime.value) return NaN;
	return dateTime.value === initialMinute ? initial.getTime() : value.getTime();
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
	if (!pickerValid.value || validationMessage.value != null) return;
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
.content { padding: var(--MI-marginHalf) var(--MI-cardPadding) 0; }
.timezone { display: flex; align-items: center; justify-content: space-between; gap: var(--MI-marginHalf); min-height: 44px; font-size: 0.9em; }
.label { display: flex; align-items: center; gap: 8px; min-width: 0; color: var(--MI_THEME-fgTransparentWeak); }
.zoneValue { min-width: 0; overflow-wrap: anywhere; text-align: end; color: var(--MI_THEME-fgTransparentWeak); }
.description { margin: 4px 0 var(--MI-cardPadding, 18px); line-height: 1.6; font-size: 0.85em; color: var(--MI_THEME-fgTransparentWeak); }
.invalid { color: var(--MI_THEME-error); }
</style>

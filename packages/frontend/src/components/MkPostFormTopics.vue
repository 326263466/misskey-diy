<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<div v-if="enabled && draftTokens.length" ref="root" :class="$style.root" :aria-label="i18n.ts._topics.title" role="group">
	<span v-if="tags.length > MAX_TOPICS" role="alert" :class="$style.limit">{{ i18n.ts._topics.singleLimit }}</span>
	<span v-for="token in draftTokens" :key="token.key" :class="[$style.chip, { [$style.invalidChip]: !token.valid }]">
		<i :class="[$style.icon, token.valid ? 'ti ti-hash' : 'ti ti-alert-triangle']" :title="token.valid ? undefined : i18n.ts._topics.invalid" aria-hidden="true"></i>
		<span :class="$style.name" :title="token.valid ? `#${token.label}` : `${token.label}\n${i18n.ts._topics.invalid}`">{{ token.label }}</span>
		<button type="button" class="_button" :class="$style.remove" :disabled="disabled" :aria-label="i18n.tsx._topics.remove({ tag: token.label })" data-topic-remove @click="remove(token.key)"><i class="ti ti-x" aria-hidden="true"></i></button>
	</span>
</div>
</template>

<script lang="ts" setup>
import { computed, defineAsyncComponent, nextTick, onBeforeUnmount, ref, toRef, useTemplateRef, watch } from 'vue';
import { i18n } from '@/i18n.js';
import * as os from '@/os.js';
import { MAX_TOPICS, parseTopic, parseTopics, topicKey } from '@/utility/topic-picker.js';

const model = defineModel<string>({ required: true });
const enabled = defineModel<boolean>('enabled', { required: true });
const props = defineProps<{ disabled?: boolean }>();
const emit = defineEmits<{ (ev: 'openChange', value: boolean): void; (ev: 'empty'): void }>();
const root = useTemplateRef('root');
const tags = computed(() => parseTopics(model.value));
const selected = computed(() => enabled.value ? tags.value : []);
const draftTokens = computed(() => {
	const seen = new Set<string>();
	return model.value.split(/\s+/u).filter(Boolean).flatMap(raw => {
		const tag = parseTopic(raw);
		const key = topicKey(tag ?? raw);
		if (seen.has(key)) return [];
		seen.add(key);
		return [{ key, label: tag ?? raw, valid: tag != null }];
	});
});
const isOpen = ref(false);
let disposePicker: (() => void) | undefined;

function close(): void {
	disposePicker?.();
	disposePicker = undefined;
	isOpen.value = false;
	emit('openChange', false);
}

function open(target: HTMLElement): void {
	if (props.disabled || isOpen.value) return;
	isOpen.value = true;
	emit('openChange', true);
	const { dispose } = os.popup(defineAsyncComponent(() => import('@/components/MkTopicPicker.vue')), {
		anchorElement: target,
		selected,
		disabled: toRef(props, 'disabled'),
	}, {
		choose: chooseTopic,
		remove: removeFromPicker,
		closed: close,
	});
	disposePicker = dispose;
}

function chooseTopic(value: string): void {
	if (props.disabled || !isOpen.value) return;
	const tag = parseTopic(value);
	if (tag == null || selected.value.some(existing => topicKey(existing) === topicKey(tag))) return;
	// 替换有效话题，保留旧草稿中的无效原词，供用户继续处理。
	const invalidTokens = enabled.value ? model.value.split(/\s+/u).filter(raw => raw && parseTopic(raw) == null) : [];
	model.value = [...invalidTokens, `#${tag}`].join(' ');
	enabled.value = true;
}

function removeTopic(key: string): string {
	// Keep untouched draft tokens verbatim instead of rewriting the entire draft.
	const remaining = model.value.split(/\s+/u).filter(value => topicKey(parseTopic(value) ?? value) !== key).join(' ').trim();
	model.value = remaining;
	if (remaining === '') enabled.value = false;
	return remaining;
}

function removeFromPicker(value: string): void {
	if (props.disabled || !isOpen.value) return;
	const tag = parseTopic(value);
	if (tag == null || !selected.value.some(existing => topicKey(existing) === topicKey(tag))) return;
	if (removeTopic(topicKey(tag)) === '') emit('empty');
}

function remove(key: string): void {
	if (props.disabled) return;
	const index = draftTokens.value.findIndex(token => token.key === key);
	const remaining = removeTopic(key);
	void nextTick(() => {
		if (remaining === '') { emit('empty'); return; }
		const buttons = root.value?.querySelectorAll<HTMLButtonElement>('[data-topic-remove]');
		buttons?.[Math.min(index, buttons.length - 1)]?.focus();
	});
}

watch(() => props.disabled, disabled => { if (disabled) close(); });
onBeforeUnmount(close);
defineExpose({ open });
</script>

<style lang="scss" module>
.root {
	display: flex;
	flex: 0 1 auto;
	align-items: center;
	flex-wrap: wrap;
	gap: 6px;
	min-width: 0;
	max-height: 130px;
	overflow-y: auto;
	font-size: 13px;
	line-height: 1.25;
}

.limit { width: 100%; color: var(--MI_THEME-error); }

.chip {
	display: inline-flex;
	align-items: center;
	gap: 4px;
	flex: 0 1 auto;
	max-width: 100%;
	min-width: 0;
	box-sizing: border-box;
	padding: 2px 6px;
	border-radius: calc(var(--MI-radius) / 3);
	color: var(--MI_THEME-fgTransparentWeak);
	background: var(--MI_THEME-buttonBg);
}

.icon { flex-shrink: 0; font-size: 12px; color: inherit; }

.name {
	min-width: 0;
	overflow: hidden;
	text-overflow: ellipsis;
	white-space: nowrap;
}

.invalidChip {
	color: var(--MI_THEME-warn);
	background: color-mix(in srgb, var(--MI_THEME-warn) 8%, var(--MI_THEME-panel));
	.icon, .remove { color: inherit; }
}

.remove {
	display: grid;
	place-items: center;
	flex-shrink: 0;
	width: 20px;
	height: 20px;
	color: inherit;
	> i { font-size: 12px; }

	&:enabled:hover { background: var(--MI_THEME-buttonHoverBg); }
	&:focus-visible { outline: 2px solid var(--MI_THEME-focus); outline-offset: -2px; }
	&:disabled { opacity: .4; }
}
</style>

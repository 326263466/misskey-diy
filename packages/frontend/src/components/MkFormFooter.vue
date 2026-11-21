<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<div v-if="form.modified.value || confirming || saved" :class="$style.root">
	<div v-if="form.modified.value" :class="[$style.text, { [$style.animated]: prefer.r.animation.value }]">{{ i18n.tsx.thereAreNChanges({ n: form.modifiedCount.value }) }}</div>
	<div style="margin-left: auto;" class="_buttons">
		<MkButton danger :disabled="confirming || form.saving.value || !form.modified.value" @click="form.discard"><i class="ti ti-x" aria-hidden="true"></i> {{ i18n.ts.discard }}</MkButton>
		<MkButton primary :disabled="!canSaving || !form.modified.value" :wait="confirming || form.saving.value" :success="saved" @click="save">
			<i class="ti ti-check" aria-hidden="true"></i> {{ i18n.ts.save }}
			<template #success><i class="ti ti-check" aria-hidden="true"></i> {{ i18n.ts.saved }}</template>
		</MkButton>
	</div>
</div>
</template>

<script lang="ts" setup>
import { nextTick, onBeforeUnmount, ref, watch } from 'vue';
import MkButton from './MkButton.vue';
import type { useForm } from '@/composables/use-form.js';
import { i18n } from '@/i18n.js';
import { prefer } from '@/preferences.js';

const props = withDefaults(defineProps<{
	form: ReturnType<typeof useForm>;
	canSaving?: boolean;
}>(), {
	canSaving: true,
});

const saved = ref(false);
const confirming = ref(false);
let active = true;
let version = 0;
let timer: number | undefined;

function reset() {
	window.clearTimeout(timer);
	saved.value = false;
}

watch(() => props.form.modified.value, reset, { flush: 'sync' });
watch(() => props.form, () => {
	version++;
	confirming.value = false;
	reset();
}, { flush: 'sync' });
onBeforeUnmount(() => {
	active = false;
	window.clearTimeout(timer);
});

async function save() {
	const form = props.form;
	if (confirming.value || form.saving.value || !form.modified.value || !props.canSaving) return;
	reset();
	const currentVersion = ++version;
	confirming.value = true;
	try {
		await form.save();
		await nextTick();
		if (!active || currentVersion !== version || form.modified.value) return;
		saved.value = true;
		timer = window.setTimeout(reset, 1500);
	} catch {
		// 保存函数负责错误提示，底栏保留修改和重试入口。
	} finally {
		if (active && currentVersion === version) confirming.value = false;
	}
}
</script>

<style lang="scss" module>
.root {
	display: flex;
	align-items: center;
}

.text {
	color: var(--MI_THEME-warn);
	font-size: 90%;
}

@media (prefers-reduced-motion: no-preference) {
	.animated { animation: modified-blink 2s infinite; }
}

@keyframes modified-blink {
	0% { opacity: 1; }
	50% { opacity: 0.5; }
	100% { opacity: 1; }
}
</style>

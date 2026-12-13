<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<MkModalWindow
	ref="dialog"
	:closeOnBackdrop="closeOnBackdrop"
	:width="dialogWidth"
	:canClose="false"
	:withOkButton="true"
	:okButtonDisabled="!canSave"
	@ok="ok()"
	@close="cancel()"
	@esc="cancel()"
	@closed="emit('closed')"
>
	<template #header>
		{{ title }}
	</template>

	<div class="_spacer _spacerCard">
		<MkForm v-model="values" :form="form" @canSaveStateChange="onCanSaveStateChanged"/>
	</div>
</MkModalWindow>
</template>

<script lang="ts" setup>
import { computed, ref, useTemplateRef } from 'vue';
import { useAdminPresentation } from '@/admin/context.js';
import type { Form } from '@/utility/form.js';
import MkModalWindow from '@/components/MkModalWindow.vue';
import MkForm from '@/components/MkForm.vue';

const props = withDefaults(defineProps<{
	title: string;
	form: Form;
	closeOnBackdrop?: boolean;
}>(), {
	closeOnBackdrop: false,
});

const emit = defineEmits<{
	(ev: 'done', v: {
		canceled: true;
	} | {
		result: Record<string, any>;
	}): void;
	(ev: 'closed'): void;
}>();

const dialog = useTemplateRef('dialog');
const adminSurface = useAdminPresentation();
const dialogWidth = computed(() => {
	if (adminSurface.value) return 520;
	// 根据字段结构决定宽度，避免填写时随条件字段的显隐跳动。
	const fields = Object.values(props.form);
	if (fields.length !== 1) return 450;
	const field = fields[0];
	switch (field.type) {
		case 'string': return field.treatAsMfm ? 450 : 400;
		case 'number':
		case 'boolean':
		case 'enum':
		case 'radio':
		case 'range': return 400;
		default: return 450;
	}
});

const values = ref((() => {
	const obj: Record<string, any> = {};
	for (const item in props.form) {
		if ('default' in props.form[item]) {
			obj[item] = props.form[item].default ?? null;
		} else {
			obj[item] = null;
		}
	}
	return obj;
})());

const canSave = ref(true);

function onCanSaveStateChanged(newCanSave: boolean) {
	canSave.value = newCanSave;
}

function ok() {
	if (!canSave.value) return;

	emit('done', {
		result: values.value,
	});
	dialog.value?.close();
}

function cancel() {
	emit('done', {
		canceled: true,
	});
	dialog.value?.close();
}
</script>

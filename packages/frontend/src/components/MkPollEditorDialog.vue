<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<MkModalWindow ref="dialogEl" :width="400" :closeOnBackdrop="false" :headerIcon="navigationIcons.poll" @close="cancel" @closed="emit('closed')">
	<template #header>{{ i18n.ts.poll }}</template>
	<form :id="formId" :class="$style.content" novalidate @submit.prevent="save">
		<MkPollEditor ref="editorEl" v-model="draft" :choiceErrors="validationErrors?.choices" :choicesError="validationErrors?.choicesMessage" :expirationError="validationErrors?.expiration"/>
	</form>
	<template #footer>
		<div :class="$style.actions">
			<button v-if="poll != null" type="button" class="_textButton" :class="$style.removePoll" @click="remove">{{ i18n.ts._poll.removePoll }}</button>
			<MkButton type="submit" :form="formId" small primary :disabled="closing">{{ i18n.ts.apply }}</MkButton>
		</div>
	</template>
</MkModalWindow>
</template>

<script lang="ts" setup>
import { computed, nextTick, ref, useId, useTemplateRef, watch } from 'vue';
import MkModalWindow from '@/components/MkModalWindow.vue';
import MkPollEditor from '@/components/MkPollEditor.vue';
import type { PollEditorModelValue } from '@/components/MkPollEditor.vue';
import MkButton from '@/components/MkButton.vue';
import { i18n } from '@/i18n.js';
import { navigationIcons } from '@/navigation-icons.js';

const props = defineProps<{
	poll: PollEditorModelValue | null;
}>();

const emit = defineEmits<{
	(ev: 'done', value: PollEditorModelValue | null): void;
	(ev: 'closed'): void;
}>();

const dialogEl = useTemplateRef('dialogEl');
const editorEl = useTemplateRef('editorEl');
const formId = useId();
const draft = ref<PollEditorModelValue>(props.poll == null
	? { choices: ['', ''], multiple: false, expiresAt: null, expiredAfter: null }
	: { ...props.poll, choices: [...props.poll.choices] });
const normalized = computed(() => ({ ...draft.value, choices: draft.value.choices.map(choice => choice.trim()).filter(Boolean) }));
type PollValidationErrors = { choices: (string | null)[]; choicesMessage: string | null; expiration: string | null };
const validationErrors = ref<PollValidationErrors | null>(null);
const closing = ref(false);

watch(draft, () => {
	if (validationErrors.value != null) validationErrors.value = validate(draft.value);
}, { deep: true });

function validate(value: PollEditorModelValue): PollValidationErrors {
	const trimmed = value.choices.map(choice => choice.trim());
	const count = trimmed.filter(Boolean).length;
	const choices = trimmed.map(choice => {
		if (!choice) return count < 2 ? i18n.ts._poll.noOnlyOneChoice : null;
		if ([...choice].length > 50) return i18n.ts._poll.choiceTooLong;
		if (trimmed.filter(other => other === choice).length > 1) return i18n.ts._poll.duplicateChoices;
		return null;
	});
	const choicesMessage = count > 10 ? i18n.ts._poll.noMore
		: count < 2 && !choices.some(Boolean) ? i18n.ts._poll.noOnlyOneChoice : null;
	const invalidExpiration = (value.expiresAt != null && (!Number.isSafeInteger(value.expiresAt) || !Number.isFinite(new Date(value.expiresAt).getTime()) || value.expiresAt <= Date.now()))
		|| (value.expiredAfter != null && (!Number.isSafeInteger(value.expiredAfter) || value.expiredAfter < 1 || !Number.isFinite(new Date(Date.now() + value.expiredAfter).getTime())));
	return { choices, choicesMessage, expiration: invalidExpiration ? i18n.ts._poll.invalidExpiration : null };
}

async function save() {
	if (closing.value) return;
	// 弹窗打开期间也可能到期，保存时重新检查当前时间。
	const errors = validationErrors.value = validate(draft.value);
	if (errors.choices.some(Boolean) || errors.choicesMessage || errors.expiration) {
		await nextTick();
		if (!closing.value) editorEl.value?.focusInvalid();
		return;
	}
	closing.value = true;
	emit('done', { ...normalized.value, choices: [...normalized.value.choices] });
	dialogEl.value?.close();
}

function remove() {
	if (closing.value || props.poll == null) return;
	closing.value = true;
	emit('done', null);
	dialogEl.value?.close();
}

function cancel() {
	if (closing.value) return;
	closing.value = true;
	dialogEl.value?.close();
}
</script>

<style lang="scss" module>
.content { padding: var(--MI-margin) var(--MI-cardPadding) 0; }
.actions { display: flex; flex-wrap: wrap; justify-content: flex-end; align-items: center; gap: var(--MI-marginHalf); }
.removePoll { margin-inline-end: auto; min-height: 32px; color: var(--MI_THEME-error); font-size: .9em; }
</style>

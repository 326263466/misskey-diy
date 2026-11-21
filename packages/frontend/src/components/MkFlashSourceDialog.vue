<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<MkModalWindow
	ref="dialogEl"
	:width="900"
	:height="680"
	autoHeight
	headerIcon="ti ti-code"
	closeButtonRight
	:returnFocusTo="returnFocusTo"
	role="dialog"
	aria-modal="true"
	:aria-label="i18n.ts.sourceCode"
	@close="close"
	@esc="close"
	@closed="emit('closed')"
>
	<template #header>{{ i18n.ts.sourceCode }}</template>
	<template v-if="isOwner" #headerActions>
		<MkButton small transparent @click="emit('edit')"><i class="ti ti-pencil" aria-hidden="true"></i>{{ i18n.ts.edit }}</MkButton>
	</template>
	<div v-if="isOwner" :class="$style.body">
		<MkCode :code="flash.script" lang="is" scrollable/>
	</div>
</MkModalWindow>
</template>

<script lang="ts" setup>
import { computed, useTemplateRef, watch } from 'vue';
import type * as Misskey from 'misskey-js';
import MkButton from '@/components/MkButton.vue';
import MkCode from '@/components/MkCode.vue';
import MkModalWindow from '@/components/MkModalWindow.vue';
import { $i } from '@/i.js';
import { i18n } from '@/i18n.js';

const props = defineProps<{
	flash: Misskey.entities.Flash;
	returnFocusTo?: HTMLElement | null;
}>();

const emit = defineEmits<{
	(ev: 'closed'): void;
	(ev: 'edit'): void;
}>();

const dialogEl = useTemplateRef('dialogEl');
const isOwner = computed(() => $i != null && $i.id === props.flash.userId);

function close() {
	dialogEl.value?.close();
}

watch(isOwner, owner => { if (!owner) close(); });
</script>

<style lang="scss" module>
.body {
	padding: var(--MI-cardPadding);
}
</style>

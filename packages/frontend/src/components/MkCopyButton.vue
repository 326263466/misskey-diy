<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<MkButton
	v-tooltip="iconOnly ? (copied ? i18n.ts._share.copied : label ?? i18n.ts.copy) : undefined"
	:class="[$style.root, { [$style.text]: textOnly }]"
	:iconOnly="iconOnly"
	:disabled="disabled || !text"
	:wait="copying"
	:success="copied"
	:aria-label="copied ? i18n.ts._share.copied : label ?? i18n.ts.copy"
	@click="copy"
>
	<i :class="icon ?? 'ti ti-copy'" aria-hidden="true"></i><span v-if="!iconOnly">{{ label ?? i18n.ts.copy }}</span>
	<template #success><i class="ti ti-check" aria-hidden="true"></i><span v-if="!iconOnly">{{ i18n.ts._share.copied }}</span></template>
</MkButton>
</template>

<script lang="ts" setup>
import { onBeforeUnmount, ref, watch } from 'vue';
import MkButton from '@/components/MkButton.vue';
import { i18n } from '@/i18n.js';
import { copyToClipboard } from '@/utility/copy-to-clipboard.js';
import * as os from '@/os.js';

const props = defineProps<{
	text: string | null;
	label?: string;
	errorText?: string;
	icon?: string;
	iconOnly?: boolean;
	textOnly?: boolean;
	disabled?: boolean;
}>();

const copied = ref(false);
const copying = ref(false);
let active = true;
let version = 0;
let timer: number | undefined;

function reset() {
	version++;
	window.clearTimeout(timer);
	copied.value = false;
}

watch(() => props.text, reset, { flush: 'sync' });
onBeforeUnmount(() => {
	active = false;
	window.clearTimeout(timer);
});

async function copy() {
	if (copying.value || props.disabled || !props.text) return;
	reset();
	const currentVersion = version;
	copying.value = true;
	const success = await copyToClipboard(props.text, { showToast: false });
	if (!active) return;
	copying.value = false;
	if (currentVersion !== version) return;
	if (!success) {
		os.toast(props.errorText ?? i18n.ts.somethingHappened, 'error');
		return;
	}
	copied.value = true;
	timer = window.setTimeout(() => { copied.value = false; }, 1500);
}
</script>

<style lang="scss" module>
.root.text {
	display: inline-flex;
	align-items: center;
	justify-content: center;
	padding: 0;
	background: transparent;
	font-size: inherit;
	vertical-align: middle;

	&:not(:disabled, [aria-disabled='true']):is(:hover, :active) {
		background: transparent;
	}
}
</style>

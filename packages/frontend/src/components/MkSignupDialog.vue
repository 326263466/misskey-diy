<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<MkModalWindow
	ref="dialog"
	:closeOnBackdrop="false"
	:width="500"
	:height="600"
	:autoHeight="true"
	@close="onClose"
	@closed="emit('closed')"
>
	<template #header>{{ i18n.ts.signup }}</template>

	<div ref="contentEl" :class="$style.content" :inert="changingStep">
		<KeepAlive>
			<XServerRules v-if="!isAcceptedServerRule" @done="changeStep(true)" @cancel="onClose"/>
			<XSignup v-else :autoSet="autoSet" @back="changeStep(false)" @signup="onSignup" @signupEmailPending="onSignupEmailPending"/>
		</KeepAlive>
	</div>
</MkModalWindow>
</template>

<script lang="ts" setup>
import { nextTick, onBeforeUnmount, useTemplateRef, ref } from 'vue';
import * as Misskey from 'misskey-js';
import { scrollToTop } from '@@/js/scroll.js';
import XSignup from '@/components/MkSignupDialog.form.vue';
import XServerRules from '@/components/MkSignupDialog.rules.vue';
import MkModalWindow from '@/components/MkModalWindow.vue';
import { i18n } from '@/i18n.js';
import { prefer } from '@/preferences.js';

const props = withDefaults(defineProps<{
	autoSet?: boolean;
}>(), {
	autoSet: false,
});

const emit = defineEmits<{
	(ev: 'done', res: Misskey.entities.SignupResponse): void;
	(ev: 'cancelled'): void;
	(ev: 'closed'): void;
}>();

const dialog = useTemplateRef('dialog');
const contentEl = useTemplateRef('contentEl');

const isAcceptedServerRule = ref(false);
const changingStep = ref(false);
let heightAnimation: Animation | null = null;

async function changeStep(accepted: boolean) {
	const content = contentEl.value;
	if (!content || changingStep.value || isAcceptedServerRule.value === accepted) return;

	const previousHeight = content.offsetHeight;
	changingStep.value = true;
	isAcceptedServerRule.value = accepted;
	await nextTick();
	if (!content.isConnected) return;

	scrollToTop(content, { behavior: 'instant' });
	if (prefer.s.animation && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
		// 仅在切换时从旧内容高度过渡到新高度，结束后恢复自适应。
		heightAnimation = content.animate([
			{ height: `${previousHeight}px` },
			{ height: `${content.offsetHeight}px` },
		], { duration: 250, easing: 'cubic-bezier(0,0,.35,1)' });
		await heightAnimation.finished.catch(() => {});
		heightAnimation = null;
	}

	changingStep.value = false;
	await nextTick();
	content.querySelector<HTMLElement>('input:not([disabled]), button:not([disabled])')?.focus({ preventScroll: true });
}

onBeforeUnmount(() => {
	heightAnimation?.cancel();
});

function onClose() {
	emit('cancelled');
	dialog.value?.close();
}

function onSignup(res: Misskey.entities.SignupResponse) {
	emit('done', res);
	dialog.value?.close();
}

function onSignupEmailPending() {
	dialog.value?.close();
}
</script>

<style lang="scss" module>
.content {
	overflow: clip;
}
</style>

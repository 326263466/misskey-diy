<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<MkModal ref="modal" preferType="dialog" zPriority="high" instant :closeOnBackdrop="success" @click="success && done()" @esc="success && done()" @closed="emit('closed')">
	<div :class="[$style.root, { _dialogSurface: !!text || success, [$style.iconOnly]: !text || success, [$style.spinnerOnly]: !text && !success }]">
		<i v-if="success" :class="[$style.icon, $style.success]" class="ti ti-check"></i>
		<MkLoading v-else :class="$style.waiting" em :colored="!!text" :variant="loadingVariant"/>
		<div v-if="text && !success" :class="$style.text">{{ text }}<MkEllipsis/></div>
	</div>
</MkModal>
</template>

<script lang="ts" setup>
import { watch, useTemplateRef } from 'vue';
import MkModal from '@/components/MkModal.vue';

const modal = useTemplateRef('modal');

const props = withDefaults(defineProps<{
	success: boolean;
	showing: boolean;
	text?: string | null;
	loadingVariant?: 'bars' | 'spinner';
}>(), {
	loadingVariant: 'bars',
});

const emit = defineEmits<{
	(ev: 'done'): void;
	(ev: 'closed'): void;
}>();

function done() {
	emit('done');
	modal.value?.close();
}

watch([() => props.showing, modal], ([showing, dialog]) => {
	if (!showing && dialog) done();
}, { flush: 'post' });
</script>

<style lang="scss" module>
@use '@/styles/dialog.scss' as dialog;

.root {
	margin: auto;
	position: relative;
	padding: var(--MI-cardPadding);
	box-sizing: border-box;
	text-align: center;
	color: var(--MI_THEME-fg);
	border-radius: var(--MI-radius);
	width: 250px;

	&:not(.spinnerOnly) {
		@include dialog.surface;
	}

	&.iconOnly {
		padding: 0;
		width: 96px;
		height: 96px;
		display: flex;
		align-items: center;
		justify-content: center;
	}

	&.spinnerOnly {
		width: auto;
		height: auto;
		background: transparent;
		border-radius: 0;
		color: var(--MI_THEME-fgOnAccent);
	}
}

.icon {
	font-size: 32px;

	&.success {
		color: var(--MI_THEME-accent);
	}
}

.waiting {
	font-size: 24px;
	filter: drop-shadow(0 1px 2px var(--MI_THEME-shadow));
}

.text {
	margin-top: 16px;
}
</style>

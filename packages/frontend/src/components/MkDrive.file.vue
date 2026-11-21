<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<div
	:class="[$style.root, { [$style.isSelected]: isSelected, [$style.isDisabled]: isDisabled }]"
	role="button"
	:tabindex="isDisabled ? -1 : 0"
	:aria-label="file.name"
	:aria-pressed="selectMode ? isSelected : undefined"
	:aria-disabled="isDisabled"
	:draggable="!isDisabled"
	:title="title"
	@click="onClick"
	@keydown.enter.self.prevent="onClick"
	@keydown.space.self.prevent="onClick"
	@contextmenu.stop="onContextmenu"
	@dragstart="onDragstart"
	@dragend="onDragend"
>
	<span v-if="isSelected" :class="$style.selectionIndicator" aria-hidden="true"><i class="ti ti-check"></i></span>
	<div style="pointer-events: none;">
		<div v-if="$i?.avatarId == file.id" :class="[$style.label]">
			<img :class="$style.labelImg" src="/client-assets/label.svg"/>
			<p :class="$style.labelText">{{ i18n.ts.avatar }}</p>
		</div>
		<div v-if="$i?.bannerId == file.id" :class="[$style.label]">
			<img :class="$style.labelImg" src="/client-assets/label.svg"/>
			<p :class="$style.labelText">{{ i18n.ts.banner }}</p>
		</div>
		<div v-if="file.isSensitive" :class="[$style.label, $style.red]">
			<img :class="$style.labelImg" src="/client-assets/label-red.svg"/>
			<p :class="$style.labelText">{{ i18n.ts.sensitive }}</p>
		</div>

		<MkDriveFileThumbnail :class="$style.thumbnail" :file="file" fit="contain"/>

		<p :class="$style.name">
			<span>{{ file.name.lastIndexOf('.') != -1 ? file.name.substring(0, file.name.lastIndexOf('.')) : file.name }}</span>
			<span v-if="file.name.lastIndexOf('.') != -1" style="opacity: 0.5;">{{ file.name.substring(file.name.lastIndexOf('.')) }}</span>
		</p>
	</div>
</div>
</template>

<script lang="ts" setup>
import { computed } from 'vue';
import * as Misskey from 'misskey-js';
import MkDriveFileThumbnail from '@/components/MkDriveFileThumbnail.vue';
import bytes from '@/filters/bytes.js';
import { i18n } from '@/i18n.js';
import { $i } from '@/i.js';
import { setDragData } from '@/drag-and-drop.js';

const props = withDefaults(defineProps<{
	file: Misskey.entities.DriveFile;
	isSelected?: boolean;
	isDisabled?: boolean;
	selectMode?: boolean;
}>(), {
	isSelected: false,
	isDisabled: false,
	selectMode: false,
});

const emit = defineEmits<{
	(ev: 'click', event: MouseEvent | KeyboardEvent): void;
	(ev: 'contextmenu', event: PointerEvent): void;
	(ev: 'dragstart', dragEvent: DragEvent): void;
	(ev: 'dragend'): void;
}>();

const title = computed(() => `${props.file.name}\n${props.file.type} ${bytes(props.file.size)}`);

function onClick(ev: MouseEvent | KeyboardEvent) {
	if (props.isDisabled) return;
	emit('click', ev);
}

function onContextmenu(ev: PointerEvent) {
	if (props.isDisabled) return;
	emit('contextmenu', ev);
}

function onDragstart(ev: DragEvent) {
	if (props.isDisabled) {
		ev.preventDefault();
		return;
	}

	if (ev.dataTransfer) {
		ev.dataTransfer.effectAllowed = 'move';
		setDragData(ev, 'driveFiles', [props.file]);
	}
	emit('dragstart', ev);
}

function onDragend() {
	emit('dragend');
}
</script>

<style lang="scss" module>
.root {
	position: relative;
	padding: 8px 0 6px;
	border-radius: 8px;
	cursor: pointer;

	&:hover:not(.isSelected):not(.isDisabled) {
		background: var(--MI_THEME-panelHighlight);
	}

	&:focus-visible {
		outline: 2px solid var(--MI_THEME-focus);
		outline-offset: 2px;
	}

	&.isSelected {
		background: var(--MI_THEME-accent);

		.label {
			&::before,
			&::after {
				display: none;
			}
		}

		.name {
			color: var(--MI_THEME-fgOnAccent);
		}

		.thumbnail {
			color: var(--MI_THEME-fgOnAccent);
		}
	}

	&.isDisabled {
		cursor: not-allowed;

		.thumbnail {
			opacity: 0.5;
		}

		.name {
			opacity: 0.5;
		}
	}
}

.selectionIndicator {
	position: absolute;
	top: 8px;
	right: 8px;
	z-index: 3;
	display: grid;
	place-items: center;
	width: 24px;
	height: 24px;
	border-radius: var(--MI-radius);
	background: var(--MI_THEME-panel);
	color: var(--MI_THEME-accent);
	pointer-events: none;
}

.label {
	position: absolute;
	top: 0;
	left: 0;
	pointer-events: none;

	&::before,
	&::after {
		content: "";
		display: block;
		position: absolute;
		z-index: 1;
		background: #0c7ac9;
	}

	&::before {
		top: 0;
		left: 57px;
		width: 28px;
		height: 8px;
	}

	&::after {
		top: 57px;
		left: 0;
		width: 8px;
		height: 28px;
	}

	&.red {
		&::before,
		&::after {
			background: #c12113;
		}
	}
}

.labelImg {
	position: absolute;
	z-index: 2;
	top: 0;
	left: 0;
}

.labelText {
	position: absolute;
	z-index: 3;
	top: 19px;
	left: -28px;
	width: 120px;
	margin: 0;
	text-align: center;
	line-height: 28px;
	color: #fff;
	transform: rotate(-45deg);
}

.thumbnail {
	width: 110px;
	height: 110px;
	margin: auto;
}

.name {
	display: -webkit-box;
	-webkit-box-orient: vertical;
	-webkit-line-clamp: 2;
	margin: 8px 0 0 0;
	padding: 0 2px;
	font-size: 82%;
	line-height: 1.4;
	text-align: center;
	word-break: break-all;
	color: var(--MI_THEME-fg);
	overflow: hidden;
}
</style>

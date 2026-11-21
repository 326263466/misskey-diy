<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<div :class="[$style.root, { [$style.compact]: toolbar }]" @dragover="onDragover" @drop="onDrop">
	<slot name="header"></slot>
	<div :class="$style.field">
		<textarea ref="inputEl" v-model="text" class="_mfm" :class="[$style.input, inputClass]" :rows="rows ?? 2" :disabled="disabled" :readonly="readonly || choosingEmoji" :placeholder="placeholder" :aria-label="label ?? i18n.ts.text" :aria-invalid="length > maxLength" :aria-describedby="showCounter ? counterId : undefined" data-testid="post-form-text" @paste="onPaste" @compositionupdate="imeText = $event.data" @compositionend="imeText = ''" @keydown="onKeydown"></textarea>
		<MkEmojiInputOverlay :inputElement="inputEl" :text="text"/>
		<slot name="footer"></slot>
		<span v-if="showCounter" :id="counterId" class="_inputCounter" :class="{ _inputCounterOver: length > maxLength }">{{ length }}/{{ maxLength }}</span>
	</div>
	<template v-if="toolbar">
		<div :class="{ [$style.attachmentsBefore]: attachmentsBefore }">
			<slot name="attachments">
				<MkPostFormAttaches v-model="files" :disabled="disabled || choosingEmoji" :removable="attachmentsBefore" @detach="detach" @changeSensitive="(file, value) => file.isSensitive = value"/>
				<MkUploaderItems v-if="uploader && uploader.items.value.length" :items="uploader.items.value" @showMenu="showUploadMenu" @showMenuViaContextmenu="showUploadMenu"/>
			</slot>
		</div>
		<div :class="$style.toolbar">
			<div :class="$style.tools">
				<slot name="tools" :toolClass="$style.tool">
					<button v-if="emoji" v-tooltip="i18n.ts.emoji" type="button" class="_button" :class="$style.tool" :aria-label="i18n.ts.emoji" :disabled="disabled || readonly || choosingEmoji" @click="insertEmoji"><i class="ti ti-mood-happy" aria-hidden="true"></i></button>
					<button v-if="images" v-tooltip="i18n.ts.attachFile" type="button" class="_button" :class="$style.tool" :aria-label="i18n.ts.attachFile" aria-haspopup="menu" :disabled="imageSelectionDisabled" @click="chooseAttachment"><i class="ti ti-upload" aria-hidden="true"></i></button>
				</slot>
			</div>
			<slot name="actions" :valid="valid" :busy="busy"></slot>
		</div>
	</template>
</div>
</template>

<script lang="ts" setup>
import { computed, inject, nextTick, onActivated, onBeforeUnmount, onDeactivated, onMounted, ref, useId, useTemplateRef, watch } from 'vue';
import type { entities } from 'misskey-js';
import MkEmojiInputOverlay from '@/components/MkEmojiInputOverlay.vue';
import MkPostFormAttaches from '@/components/MkPostFormAttaches.vue';
import MkUploaderItems from '@/components/MkUploaderItems.vue';
import { $i } from '@/i.js';
import { i18n } from '@/i18n.js';
import { navigationIcons } from '@/navigation-icons.js';
import { Autocomplete } from '@/utility/autocomplete.js';
import { emojiPicker } from '@/utility/emoji-picker.js';
import { pleaseLogin } from '@/utility/please-login.js';
import { useUploader } from '@/composables/use-uploader.js';
import type { UploaderItem } from '@/composables/use-uploader.js';
import { chooseDriveFile } from '@/utility/drive.js';
import { DI } from '@/di.js';
import * as os from '@/os.js';

const props = withDefaults(defineProps<{
	maxLength: number;
	maxFiles?: number;
	attachmentsBefore?: boolean;
	textLength?: number;
	rows?: number;
	disabled?: boolean;
	readonly?: boolean;
	placeholder?: string;
	label?: string;
	inputClass?: string;
	toolbar?: boolean;
	emoji?: boolean;
	images?: boolean;
	autocomplete?: boolean;
	/** 附件上传和草稿由外层发布表单管理。 */
	managed?: boolean;
}>(), { toolbar: true, emoji: true, images: true, autocomplete: true, maxFiles: 16 });
const text = defineModel<string>({ required: true });
const files = defineModel<entities.DriveFile[]>('files', { default: () => [] });
const emit = defineEmits<{ (event: 'submit'): void }>();
const inputEl = useTemplateRef('inputEl');
const imeText = ref('');
const choosingEmoji = ref(false);
const uploading = ref(false);
const length = computed(() => props.textLength ?? Array.from(text.value + imeText.value).length);
const counterId = useId();
const showCounter = computed(() => length.value >= props.maxLength * 0.85);
const uploader = props.toolbar && !props.managed && $i ? useUploader({ multiple: true, features: { imageEditing: false, watermark: false } }) : null;
const busy = computed(() => choosingEmoji.value || uploading.value || imeText.value !== '' || !!uploader?.items.value.length);
const valid = computed(() => !busy.value && length.value <= props.maxLength && files.value.length <= props.maxFiles && files.value.every(file => file.type.startsWith('image/')) && (text.value.trim().length > 0 || files.value.length > 0));
let autocomplete: Autocomplete | null = null;
let disposed = false;
const pageActive = inject(DI.pageActive, ref(true));
const activated = ref(true);
const imageSelectionDisabled = computed(() => disposed || !pageActive.value || !activated.value || props.disabled || props.readonly || choosingEmoji.value || !props.images || !props.toolbar || files.value.length + (uploader?.items.value.length ?? 0) >= props.maxFiles);
let driveSelection: AbortController | undefined;
onActivated(() => { activated.value = true; });
onDeactivated(() => { activated.value = false; });
watch([pageActive, activated], ([active, mounted]) => {
	if (!active || !mounted) driveSelection?.abort();
}, { flush: 'sync' });

uploader?.events.on('itemUploaded', flushUploadedImages);
watch([() => props.disabled || props.readonly || !props.images || !props.toolbar, () => files.value.length], flushUploadedImages);
watch(() => !uploading.value && uploader?.readyForUpload.value && uploader.items.value.every(item => !item.uploadFailed && !item.aborted), async ready => {
	if (!ready || !uploader || disposed) return;
	uploading.value = true;
	try {
		await uploader.upload();
	} catch {
		if (!disposed) os.toast(i18n.ts.somethingHappened, 'error');
	} finally {
		uploading.value = false;
	}
});

function focus(options: FocusOptions = { preventScroll: true }) {
	inputEl.value?.focus(options);
}

function insertEmoji(event: MouseEvent) {
	const input = inputEl.value;
	if (!input || props.disabled || props.readonly || choosingEmoji.value) return;
	let start = input.selectionStart;
	let end = input.selectionEnd;
	choosingEmoji.value = true;
	emojiPicker.show(event.currentTarget as HTMLElement, chosen => {
		if (disposed || !pageActive.value || !activated.value || props.disabled) return;
		text.value = text.value.slice(0, start) + chosen + text.value.slice(end);
		start += chosen.length;
		end = start;
	}, () => {
		if (disposed) return;
		choosingEmoji.value = false;
		void nextTick(() => {
			if (disposed || !pageActive.value || !activated.value) return;
			focus();
			input.setSelectionRange(start, end);
		});
	});
}

async function addImages(selected: File[]) {
	if (props.disabled || props.readonly || !props.images || !props.toolbar || disposed || !pageActive.value || !activated.value) return;
	if (!$i) { await pleaseLogin(); return; }
	const available = props.maxFiles - files.value.length - (uploader?.items.value.length ?? 0);
	uploader?.addFiles(selected.filter(file => file.type.startsWith('image/')).slice(0, Math.max(0, available)));
}

function chooseAttachment(event: MouseEvent) {
	if (imageSelectionDisabled.value) return;
	os.popupMenu([{
		text: i18n.ts.upload,
		icon: 'ti ti-upload',
		action: chooseImages,
	}, {
		text: i18n.ts.fromDrive,
		icon: navigationIcons.drive,
		action: chooseDriveImages,
	}], event.currentTarget ?? event.target, { closeRequested: imageSelectionDisabled });
}

async function chooseImages() {
	if (imageSelectionDisabled.value) return;
	if (!$i) { await pleaseLogin(); return; }
	await addImages(await os.chooseFileFromPc({ multiple: props.maxFiles > 1, accept: 'image/*' }));
}

function attachImages(selected: entities.DriveFile[], pendingUploads = uploader?.items.value.length ?? 0) {
	if (props.disabled || props.readonly || !props.images || !props.toolbar || disposed) return [];
	if (selected.some(file => !file.type.startsWith('image/'))) os.toast(i18n.ts.cannotUploadBecauseUnallowedFileType, 'error');
	const ids = new Set(files.value.map(file => file.id));
	const available = props.maxFiles - files.value.length - pendingUploads;
	const images = selected.filter(file => {
		if (!file.type.startsWith('image/') || ids.has(file.id)) return false;
		ids.add(file.id);
		return true;
	}).slice(0, Math.max(0, available));
	if (images.length) files.value = [...files.value, ...images];
	return images;
}

function flushUploadedImages() {
	if (!uploader || disposed || props.disabled || props.readonly || !props.images || !props.toolbar) return;
	const uploaded = uploader.items.value.filter(item => item.uploaded != null);
	if (uploaded.length === 0) return;
	// 临时禁用时保留已上传项，附件合并后才移除，避免完成回调丢失图片。
	const images = attachImages(uploaded.map(item => item.uploaded!), uploader.items.value.length - uploaded.length);
	const attachedIds = new Set([...files.value, ...images].map(file => file.id));
	for (const item of uploaded) {
		if (attachedIds.has(item.uploaded!.id) || !item.uploaded!.type.startsWith('image/')) uploader.removeItem(item);
	}
}

async function chooseDriveImages() {
	if (imageSelectionDisabled.value) return;
	if (!$i) { await pleaseLogin(); return; }
	driveSelection?.abort();
	const request = driveSelection = new AbortController();
	try {
		const selected = await chooseDriveFile({ multiple: !props.attachmentsBefore, signal: request.signal });
		if (!request.signal.aborted) attachImages(selected);
	} catch {
		if (!disposed && !request.signal.aborted) os.toast(i18n.ts.somethingHappened, 'error');
	} finally { if (driveSelection === request) driveSelection = undefined; }
}

function onPaste(event: ClipboardEvent) {
	if (!props.toolbar || !props.images) return;
	const selected = Array.from(event.clipboardData?.files ?? []).filter(file => file.type.startsWith('image/'));
	if (selected.length) { event.preventDefault(); void addImages(selected); }
}

function onDragover(event: DragEvent) {
	if (props.toolbar && props.images && event.dataTransfer?.types.includes('Files')) event.preventDefault();
}

function onDrop(event: DragEvent) {
	if (!props.toolbar || !props.images || !event.dataTransfer?.files.length) return;
	event.preventDefault();
	void addImages(Array.from(event.dataTransfer.files));
}

function onKeydown(event: KeyboardEvent) {
	if (props.toolbar && !props.managed && !props.disabled && !event.isComposing && (event.ctrlKey || event.metaKey) && event.key === 'Enter' && valid.value) emit('submit');
}

function detach(id: string) {
	if (!props.disabled) files.value = files.value.filter(file => file.id !== id);
}

function showUploadMenu(item: UploaderItem, event: PointerEvent) {
	if (uploader && !props.disabled) os.popupMenu(uploader.getMenu(item), event.currentTarget as HTMLElement);
}

function submitted() {
	text.value = '';
	files.value = [];
	uploader?.reset();
}

onMounted(() => {
	if (props.autocomplete && inputEl.value) autocomplete = new Autocomplete(inputEl.value, text);
});
onBeforeUnmount(() => {
	disposed = true;
	activated.value = false;
	driveSelection?.abort();
	autocomplete?.detach();
});
defineExpose({ inputElement: inputEl, focus, submitted, busy, valid });
</script>

<style lang="scss" module>
@use '../styles/toolbar-icon.scss';

.root { display: flex; flex: 1; flex-direction: column; min-width: 0; }
.attachmentsBefore { order: -1; }
.field { position: relative; display: flex; flex: 1; flex-direction: column; min-height: 0; }
.input { flex: 1; box-sizing: border-box; width: 100%; margin: 0; padding: 6px 12px; border: none; border-radius: inherit; background: transparent; color: var(--MI_THEME-fg); font: inherit; }
.input:focus { outline: none; }
.compact .field { border-radius: 8px; background: var(--MI-inputFill); transition: background-color .1s ease-out; }
.compact .field::before { content: ''; position: absolute; inset: 0; border: 1px solid transparent; border-radius: inherit; pointer-events: none; } // divider-exempt: input focus outline
.compact .field:focus-within::before { border-color: var(--MI-inputFocusBorder); }
.compact .input { min-height: 0; max-height: 240px; padding-block: 10px; line-height: 1.5; resize: none; }
.toolbar { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 8px; padding-top: 8px; }
.tools { display: flex; gap: 4px; }
.tool { @include toolbar-icon.hover; width: 30px; height: 30px; padding: 0; border-radius: 6px; color: var(--MI_THEME-fgTransparentWeak); }
.tool:focus-visible { outline: 2px solid var(--MI_THEME-focus); }
</style>

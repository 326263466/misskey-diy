<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<MkModalWindow ref="dialogEl" :headerIcon="navigationIcons.share" :width="440" :height="640" autoHeight closeButtonRight @close="close" @esc="close" @closed="emit('closed')">
	<template #header><span :class="$style.heading">{{ i18n.ts.share }}</span></template>
	<div :class="[$style.content, { [$style.motion]: prefer.s.animation }]">
		<MkInfo v-if="restricted">{{ i18n.ts._share.restrictedNote }}</MkInfo>
		<div :class="$style.choices">
			<div :class="$style.platforms" role="group" :aria-label="i18n.ts._share.shareTo">
				<span :class="$style.sectionTitle" aria-hidden="true">{{ i18n.ts._share.shareTo }}</span>
				<button type="button" class="_button" :class="$style.platform" :aria-expanded="qrMode === 'wechat'" :aria-controls="qrId" @click="toggleQr('wechat')">
					<span :class="$style.platformIcon"><i class="ti ti-brand-wechat" aria-hidden="true"></i></span>
					<span :class="$style.platformLabel">{{ i18n.ts._share.wechat }}</span>
				</button>
				<a v-for="platform in platforms" :key="platform.id" :href="platform.url" target="_blank" rel="noopener noreferrer" :class="$style.platform">
					<span :class="$style.platformIcon"><i class="ti" :class="platform.icon" aria-hidden="true"></i></span>
					<span :class="$style.platformLabel">{{ platform.label }}</span>
				</a>
			</div>
			<div v-if="canShareWithNote || canEmbed || canShare" :class="$style.tools">
				<button v-if="canShareWithNote" type="button" class="_button" :class="$style.tool" @click="emit('shareWithNote'); close()">
					<i class="ti ti-pencil" aria-hidden="true"></i>
					<span :class="$style.toolLabel">{{ i18n.ts.shareWithNote }}</span>
				</button>
				<button v-if="canEmbed" type="button" class="_button" :class="$style.tool" @click="emit('embed'); close()">
					<i class="ti ti-code" aria-hidden="true"></i>
					<span :class="$style.toolLabel">{{ i18n.ts.embed }}</span>
				</button>
				<button v-if="canShare" type="button" class="_button" :class="$style.tool" :disabled="sharing" @click="systemShare">
					<i :class="navigationIcons.share" aria-hidden="true"></i>
					<span :class="$style.toolLabel">{{ i18n.ts._share.system }}</span>
				</button>
			</div>
			<div class="_dialogActions">
				<button type="button" class="_button" :class="$style.copyButton" :disabled="copying || copied" :aria-busy="copying || undefined" @click="copy">
					<MkLoading v-if="copying" inline em/><i v-else class="ti" :class="copied ? 'ti-check' : 'ti-link'" aria-hidden="true"></i>
					<span aria-live="polite">{{ copied ? i18n.ts._share.copied : i18n.ts.copyLink }}</span>
				</button>
				<MkButton :aria-expanded="qrMode !== null" :aria-controls="qrId" @click="toggleQr('qr')">
					<i class="ti ti-qrcode" aria-hidden="true"></i>{{ i18n.ts._share.qrCode }}
				</MkButton>
			</div>
			<section v-show="qrMode" :id="qrId" :class="$style.qrSection" :aria-label="qrTitle">
				<div v-show="!qrFailed" :class="$style.qrVisual">
					<div v-if="qrBusy" :class="$style.qrLoading" role="status" aria-busy="true"><MkLoading inline em/></div>
					<div v-show="qrCode" :class="$style.qr" role="img" :aria-label="i18n.ts._share.qrCode" v-html="qrCode"></div>
				</div>
				<div v-if="qrFailed" :class="$style.qrError">
					<MkInfo warn>{{ i18n.ts._share.qrCodeFailed }}</MkInfo>
					<MkButton @click="generateQr">{{ i18n.ts.retry }}</MkButton>
				</div>
				<div v-else :class="$style.qrDetails">
					<div :class="$style.description">{{ qrMode === 'wechat' ? i18n.ts._share.wechatDescription : i18n.ts._share.qrCodeDescription }}</div>
					<MkButton v-if="qrCode" :class="$style.saveButton" :disabled="savingQr" :wait="savingQr" @click="saveQr"><span :class="$style.saveLabel"><i class="ti ti-download" aria-hidden="true"></i><span>{{ i18n.ts._share.saveQrCode }}</span></span></MkButton>
				</div>
			</section>
		</div>
		<div v-if="status" role="status" :class="$style.status">{{ status }}</div>
	</div>
</MkModalWindow>
</template>

<script lang="ts" setup>
import { computed, onBeforeUnmount, ref, shallowRef, useId, useTemplateRef, watch } from 'vue';
import type { QRCodeOptions, QRCodeSVGOptions } from 'etiket/qr';
import MkModalWindow from '@/components/MkModalWindow.vue';
import MkButton from '@/components/MkButton.vue';
import MkInfo from '@/components/MkInfo.vue';
import MkLoading from '@/components/global/MkLoading.vue';
import { i18n } from '@/i18n.js';
import { navigationIcons } from '@/navigation-icons.js';
import * as os from '@/os.js';
import { prefer } from '@/preferences.js';
import { deviceKind } from '@/utility/device-kind.js';
import { canShareWithSystem, copyShareLink, getShareUrl, shareWithSystem } from '@/utility/share.js';
import { qrcodeImageBitmap } from '@/utility/qr-code.js';

const props = defineProps<{
	title: string;
	text?: string;
	url: string;
	restricted?: boolean;
	canShareWithNote?: boolean;
	canEmbed?: boolean;
}>();

const emit = defineEmits<{
	(ev: 'closed'): void;
	(ev: 'shareWithNote'): void;
	(ev: 'embed'): void;
}>();

const dialogEl = useTemplateRef('dialogEl');
const qrId = useId();
const qrMode = ref<'qr' | 'wechat' | null>(null);
const qrTitle = computed(() => qrMode.value === 'wechat' ? i18n.ts._share.wechat : i18n.ts._share.qrCode);
const qrCode = shallowRef<string | null>(null);
const shareQrOptions: QRCodeOptions & QRCodeSVGOptions & { size: number } = {
	size: 768,
	// etiket measures the quiet zone in modules rather than pixels.
	margin: 4,
	ecLevel: 'M',
	color: '#000000',
	background: '#ffffff',
};
const qrBusy = ref(false);
const qrFailed = ref(false);
const savingQr = ref(false);
const sharing = ref(false);
const copying = ref(false);
const copied = ref(false);
const status = ref('');
const shareData = computed<ShareData>(() => ({ title: props.title, text: props.restricted ? undefined : props.text, url: props.url }));
// 桌面端的系统分享面板内容贫瘠且与已列出的平台重复，仅移动端保留原生分享
const canShare = computed(() => deviceKind !== 'desktop' && canShareWithSystem(shareData.value));
const platformDefinitions = [
	{ id: 'qq', icon: 'ti-brand-qq' },
	{ id: 'qzone', icon: 'ti-star' },
	{ id: 'weibo', icon: 'ti-brand-weibo' },
	{ id: 'x', icon: 'ti-brand-x' },
	{ id: 'telegram', icon: 'ti-brand-telegram' },
	{ id: 'facebook', icon: 'ti-brand-facebook' },
	{ id: 'whatsapp', icon: 'ti-brand-whatsapp' },
] as const;
const platforms = computed(() => platformDefinitions.map(platform => ({
	...platform,
	label: i18n.ts._share[platform.id],
	url: getShareUrl(platform.id, shareData.value),
})));
let qrGeneration = 0;
let copyGeneration = 0;
let copyFeedbackTimer: number | undefined;
let downloadUrl: string | null = null;

function resetCopyState(): void {
	copyGeneration++;
	window.clearTimeout(copyFeedbackTimer);
	copyFeedbackTimer = undefined;
	copying.value = false;
	copied.value = false;
}

function releaseDownloadUrl(): void {
	if (downloadUrl != null) URL.revokeObjectURL(downloadUrl);
	downloadUrl = null;
}

onBeforeUnmount(() => {
	qrGeneration++;
	resetCopyState();
	releaseDownloadUrl();
});

watch(() => props.url, () => {
	qrGeneration++;
	qrCode.value = null;
	qrBusy.value = false;
	qrFailed.value = false;
	status.value = '';
	resetCopyState();
	releaseDownloadUrl();
	if (qrMode.value) void generateQr();
});

function close(): void {
	resetCopyState();
	dialogEl.value?.close();
}

async function copy(): Promise<void> {
	if (copying.value || copied.value) return;
	const generation = ++copyGeneration;
	const url = props.url;
	copying.value = true;
	const success = await copyShareLink(url);
	if (generation !== copyGeneration) return;
	copying.value = false;
	if (!success) {
		await os.alert({
			type: 'error',
			title: i18n.ts.copyLink,
			text: `${i18n.ts._share.copyFailed}\n${url}`,
		});
		return;
	}
	copied.value = true;
	copyFeedbackTimer = window.setTimeout(() => {
		copied.value = false;
		copyFeedbackTimer = undefined;
	}, 2000);
}

async function systemShare(): Promise<void> {
	if (sharing.value) return;
	sharing.value = true;
	status.value = '';
	const result = await shareWithSystem(shareData.value);
	sharing.value = false;
	if (result === 'failed') status.value = i18n.ts._share.shareFailed;
}

function toggleQr(mode: 'qr' | 'wechat'): void {
	const collapse = qrMode.value === mode || (mode === 'qr' && qrMode.value !== null);
	qrMode.value = collapse ? null : mode;
	status.value = '';
	if (qrMode.value) void generateQr();
}

async function generateQr(): Promise<void> {
	if (qrCode.value || qrBusy.value) return;
	const generation = ++qrGeneration;
	const text = props.url;
	qrBusy.value = true;
	qrFailed.value = false;
	try {
		const { qrcode } = await import('etiket/qr');
		if (generation !== qrGeneration) return;
		qrCode.value = qrcode(text, shareQrOptions);
	} catch {
		if (generation === qrGeneration) qrFailed.value = true;
	} finally {
		if (generation === qrGeneration) qrBusy.value = false;
	}
}

async function saveQr(): Promise<void> {
	if (savingQr.value || qrCode.value == null) return;
	savingQr.value = true;
	status.value = '';
	const generation = qrGeneration;
	let image: ImageBitmap | null = null;
	try {
		image = await qrcodeImageBitmap(props.url, shareQrOptions);
		if (generation !== qrGeneration) return;
		const canvas = new OffscreenCanvas(shareQrOptions.size, shareQrOptions.size);
		const context = canvas.getContext('2d');
		if (context == null) throw new Error('QR canvas unavailable');
		context.drawImage(image, 0, 0);
		const blob = await canvas.convertToBlob({ type: 'image/png' });
		if (generation !== qrGeneration) return;
		releaseDownloadUrl();
		downloadUrl = URL.createObjectURL(blob);
		const link = window.document.createElement('a');
		link.href = downloadUrl;
		link.download = 'misskey-share.png';
		window.document.body.appendChild(link);
		link.click();
		link.remove();
	} catch {
		if (generation === qrGeneration) status.value = i18n.ts._share.saveQrCodeFailed;
	} finally {
		image?.close();
		savingQr.value = false;
	}
}
</script>

<style lang="scss" module>
@use '@/styles/dialog.scss' as dialog;

.heading {
	color: var(--MI-dialogInk, var(--MI_THEME-fg));
	font-size: 1.05em;
	font-weight: 650;
}

.content {
	display: flex;
	flex-direction: column;
	gap: var(--MI-cardGap, 12px);
	min-width: 0;
	padding: var(--MI-cardGap, 12px) var(--MI-cardPadding, 18px) var(--MI-cardPadding, 18px);
	border-top: var(--MI-divider);
}

.choices {
	display: flex;
	flex-direction: column;
	gap: var(--MI-cardPadding, 18px);
}

.platforms {
	display: grid;
	grid-template-columns: repeat(4, minmax(0, 1fr));
	gap: 4px;
}

.sectionTitle {
	grid-column: 1 / -1;
	margin: 0 0 4px;
	color: var(--MI-dialogInk);
	font-size: 0.88em;
	font-weight: 600;
}

.platform {
	display: flex;
	flex-direction: column;
	justify-content: flex-start;
	align-items: center;
	gap: 5px;
	min-width: 0;
	min-height: 52px;
	padding: 8px 2px;
	box-sizing: border-box;
	border-radius: var(--MI-radius);
	color: var(--MI-dialogInk, var(--MI_THEME-fg));
	text-decoration: none;
	text-align: center;

	&:not(:disabled):hover,
	&[aria-expanded="true"] {
		text-decoration: none;
		background: color-mix(in srgb, var(--MI-dialogInk, var(--MI_THEME-fg)) 6%, transparent);
	}

	&:disabled {
		cursor: default;
	}
}

.platformIcon {
	display: grid;
	place-items: center;
	width: 24px;
	height: 24px;
	flex-shrink: 0;
	font-size: 21px;
}

.platformLabel {
	display: block;
	min-width: 0;
	font-size: 0.85em;
	font-weight: 500;
	line-height: 1.4;
	white-space: normal;
	overflow-wrap: anywhere;
}

.tools {
	display: grid;
	grid-template-columns: repeat(auto-fit, minmax(min(100px, 100%), 1fr));
	gap: 4px;
	padding-top: var(--MI-marginHalf, 10px);
	border-top: var(--MI-divider);
}

.tool {
	display: flex;
	align-items: center;
	justify-content: center;
	gap: 8px;
	min-width: 0;
	min-height: 36px;
	padding: 8px;
	border-radius: var(--MI-radius);
	font-size: 0.85em;
	box-sizing: border-box;

	> i {
		font-size: 18px;
		color: var(--MI-dialogInk, var(--MI_THEME-fg));
	}

	&:not(:disabled):hover {
		background: color-mix(in srgb, var(--MI-dialogInk) 6%, transparent);
	}

	&:disabled {
		opacity: 0.6;
	}
}

.toolLabel {
	display: block;
	line-height: 1.4;
	min-width: 0;
	overflow-wrap: anywhere;
}

.platform:focus-visible,
.tool:focus-visible {
	outline: 2px solid var(--MI-dialogInk);
	outline-offset: 2px;
}

.copyButton {
	@include dialog.button;
	@include dialog.primaryButton;
	gap: 6px;

	.content:not(.motion) & { transition: none; }
}

.qrSection {
	display: grid;
	grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
	align-items: center;
	justify-items: center;
	gap: var(--MI-cardPadding, 18px);
	padding-block: var(--MI-cardGap, 12px);
	border-top: var(--MI-divider);
}

.qrVisual {
	display: grid;
	place-items: center;
	width: 184px;
	max-width: 100%;
	aspect-ratio: 1;
	box-sizing: border-box;
	border: var(--MI-divider);
	border-radius: max(12px, calc(var(--MI-radius) * 2));
	background: var(--MI_THEME-bg);
	overflow: hidden;
}

.qrLoading {
	display: flex;
	flex-direction: column;
	align-items: center;
	gap: 8px;
	color: var(--MI_THEME-fgTransparentWeak);
	font-size: 0.85em;
}

.qrError {
	grid-column: 1 / -1;
	display: flex;
	flex-direction: column;
	align-items: center;
	gap: 12px;
}

.qr {
	width: 100%;

	> svg {
		display: block;
		max-width: 100%;
		height: auto;
	}
}

.qrDetails {
	display: flex;
	flex-direction: column;
	align-items: center;
	gap: var(--MI-cardGap, 12px);
	min-width: 0;
	width: 100%;
	text-align: center;
}

.description {
	color: var(--MI-dialogInk);
	font-size: 0.9em;
	line-height: 1.5;
	overflow-wrap: anywhere;
}

.saveButton {
	--MI-toolbarFontSize: .9em;
	width: 100%;
	min-width: 0;
	max-width: 240px;
}

.saveLabel {
	display: flex;
	align-items: center;
	justify-content: center;
	gap: 8px;
	min-width: 0;
	white-space: normal;
	overflow-wrap: anywhere;

	> i {
		flex-shrink: 0;
	}

	> span {
		min-width: 0;
	}
}

.status {
	font-size: 0.9em;
	color: var(--MI_THEME-error);
}

@media (prefers-reduced-motion: no-preference) {
	.motion {
		.platform,
		.tool {
			transition: background-color 160ms ease, color 160ms ease;
		}
	}
}

@container (max-width: 450px) {
	.tool {
		gap: 6px;
		padding-inline: 6px;
	}
}

@container (max-width: 370px) {
	.qrSection { grid-template-columns: minmax(0, 1fr); }
}

@container (max-width: 300px) {
	.platforms { grid-template-columns: repeat(2, minmax(0, 1fr)); }
}
</style>

<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<MkModalWindow ref="dialogEl" :headerIcon="navigationIcons.share" :width="400" instant @close="close" @esc="close" @closed="emit('closed')">
	<template #header><span :class="$style.heading">{{ i18n.ts.share }}</span></template>
	<div :class="[$style.content, { [$style.motion]: prefer.s.animation }]">
		<MkInfo v-if="restricted">{{ i18n.ts._share.restrictedNote }}</MkInfo>
		<div :class="$style.linkCard">
			<div :class="$style.linkInfo">
				<span v-if="title" :class="$style.linkTitle" :title="title">{{ title }}</span>
				<span :class="$style.linkUrl" :title="url">{{ displayUrl }}</span>
			</div>
			<button type="button" class="_button" :class="[$style.copyButton, { [$style.copied]: copied }]" :disabled="copying || copied" :aria-busy="copying || undefined" @click="copy">
				<span aria-live="polite">{{ copied ? i18n.ts._share.copied : i18n.ts.copyLink }}</span>
			</button>
		</div>
		<div :class="$style.choices">
			<div :class="$style.platforms" role="group" :aria-label="i18n.ts._share.shareTo">
				<button type="button" class="_button" :class="$style.platform" data-platform="wechat" :aria-expanded="qrMode === 'wechat'" :aria-controls="qrId" @click="toggleQr('wechat')">
					<span :class="$style.platformIcon"><i class="ti ti-brand-wechat" aria-hidden="true"></i></span>
					<span :class="$style.platformLabel">{{ i18n.ts._share.wechat }}</span>
				</button>
				<a v-for="platform in platforms" :key="platform.id" :href="platform.url" target="_blank" rel="noopener noreferrer" :class="$style.platform" :data-platform="platform.id">
					<span :class="$style.platformIcon"><i class="ti" :class="platform.icon" aria-hidden="true"></i></span>
					<span :class="$style.platformLabel">{{ platform.label }}</span>
				</a>
			</div>
			<div :class="$style.tools">
				<button v-if="canShareWithNote" type="button" class="_button" :class="$style.tool" data-tool="note" @click="emit('shareWithNote'); close()">
					<span :class="$style.toolIcon" aria-hidden="true"><i class="ti ti-pencil"></i></span>
					<span :class="$style.toolLabel">{{ i18n.ts.shareWithNote }}</span>
				</button>
				<button v-if="canEmbed" type="button" class="_button" :class="$style.tool" data-tool="embed" @click="emit('embed'); close()">
					<span :class="$style.toolIcon" aria-hidden="true"><i class="ti ti-code"></i></span>
					<span :class="$style.toolLabel">{{ i18n.ts.embed }}</span>
				</button>
				<button type="button" class="_button" :class="[$style.tool, { [$style.toolActive]: qrMode !== null }]" data-tool="qr" :aria-expanded="qrMode !== null" :aria-controls="qrId" @click="toggleQr('qr')">
					<span :class="$style.toolIcon" aria-hidden="true"><i class="ti ti-qrcode"></i></span>
					<span :class="$style.toolLabel">{{ i18n.ts._share.qrCode }}</span>
				</button>
				<button v-if="canShare" type="button" class="_button" :class="$style.tool" data-tool="system" :disabled="sharing" @click="systemShare">
					<span :class="$style.toolIcon" aria-hidden="true"><i :class="navigationIcons.share"></i></span>
					<span :class="$style.toolLabel">{{ i18n.ts._share.system }}</span>
				</button>
			</div>
			<section v-show="qrMode" :id="qrId" :class="$style.qrSection" :aria-label="qrTitle">
				<div v-show="!qrFailed" :class="$style.qrVisual" :aria-busy="qrBusy">
					<div v-show="qrCode" :class="$style.qr" role="img" :aria-label="i18n.ts._share.qrCode" v-html="qrCode"></div>
				</div>
				<div v-if="qrFailed" :class="$style.qrError">
					<MkInfo warn>{{ i18n.ts._share.qrCodeFailed }}</MkInfo>
					<MkButton @click="generateQr">{{ i18n.ts.retry }}</MkButton>
				</div>
				<div v-else :class="$style.qrDetails">
					<div :class="$style.description">{{ qrMode === 'wechat' ? i18n.ts._share.wechatDescription : i18n.ts._share.qrCodeDescription }}</div>
					<MkButton v-if="qrCode" primary :class="$style.saveButton" :disabled="savingQr" :wait="savingQr" @click="saveQr"><span :class="$style.saveLabel"><i class="ti ti-download" aria-hidden="true"></i><span>{{ i18n.ts._share.saveQrCode }}</span></span></MkButton>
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
const displayUrl = computed(() => props.url.replace(/^https?:\/\//i, ''));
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
	color: var(--MI_THEME-fg);
	font-size: 1.05rem;
	font-weight: 700;
}

.content {
	display: flex;
	flex-direction: column;
	gap: 8px;
	min-width: 0;
	padding: 10px 14px 12px;
}

.linkCard {
	position: relative;
	overflow: clip;
	display: flex;
	align-items: center;
	gap: 8px;
	padding: 6px 6px 6px 10px;
	border: 1px solid color-mix(in srgb, var(--MI_THEME-fg) 8%, transparent);
	border-radius: max(11px, var(--MI-radius));
	background: color-mix(in srgb, var(--MI_THEME-fg) 3.5%, var(--MI_THEME-panel));
}

.linkInfo {
	display: flex;
	flex: 1;
	flex-direction: column;
	gap: 2px;
	min-width: 0;
}

.linkTitle {
	overflow: hidden;
	white-space: nowrap;
	text-overflow: ellipsis;
	color: var(--MI_THEME-fg);
	font-size: .88rem;
	font-weight: 600;
	line-height: 1.3;
}

.linkUrl {
	overflow: hidden;
	white-space: nowrap;
	text-overflow: ellipsis;
	color: var(--MI_THEME-fgTransparentWeak);
	font-size: .8rem;
	line-height: 1.25;
}

.choices {
	display: flex;
	flex-direction: column;
	gap: 8px;
}

.platforms {
	display: grid;
	grid-template-columns: repeat(4, minmax(0, 1fr));
	gap: 6px 2px;
}

.platform {
	--platform-brand: var(--MI_THEME-accent);
	display: flex;
	flex-direction: column;
	justify-content: flex-start;
	align-items: center;
	gap: 4px;
	min-width: 0;
	padding: 2px 0;
	box-sizing: border-box;
	border-radius: var(--MI-radius);
	color: var(--MI_THEME-fg);
	text-decoration: none;
	text-align: center;

	&:not(:disabled):hover,
	&[aria-expanded="true"] {
		text-decoration: none;

		> .platformIcon {
			box-shadow: 0 6px 16px color-mix(in srgb, var(--platform-brand) 30%, transparent);
			transform: translateY(-2px);
		}

		> .platformLabel {
			color: var(--MI_THEME-fg);
			font-weight: 600;
		}
	}

	&[aria-expanded="true"] > .platformIcon {
		outline: 2px solid var(--platform-brand);
		outline-offset: 2px;
	}

	&:disabled {
		cursor: default;
	}
}

// 各社交平台采用纯色品牌底座与同色系柔光投影。
.platform[data-platform='wechat'] { --platform-brand: #07c160; }
.platform[data-platform='qq'] { --platform-brand: #12b7f5; }
.platform[data-platform='qzone'] { --platform-brand: #f59e0b; }
.platform[data-platform='weibo'] { --platform-brand: #e6162d; }
.platform[data-platform='x'] { --platform-brand: #27272a; }
.platform[data-platform='telegram'] { --platform-brand: #0284c7; }
.platform[data-platform='facebook'] { --platform-brand: #1877f2; }
.platform[data-platform='whatsapp'] { --platform-brand: #16a34a; }

.platformIcon {
	display: grid;
	place-items: center;
	width: 34px;
	height: 34px;
	flex-shrink: 0;
	border-radius: 10px;
	background: var(--platform-brand);
	color: #fff;
	font-size: 17px;
	box-shadow: 0 3px 8px color-mix(in srgb, var(--platform-brand) 20%, transparent);
}

.platformLabel {
	display: block;
	min-width: 0;
	font-size: .8rem;
	font-weight: 500;
	line-height: 1.25;
	color: var(--MI_THEME-fgTransparentWeak);
	white-space: normal;
	overflow-wrap: anywhere;
}

.tools {
	display: flex;
	flex-wrap: wrap;
	justify-content: center;
	gap: 6px;
	padding-top: 8px;
	border-top: var(--MI-divider);
}

.tool {
	--tool-tone: var(--MI_THEME-accent);
	display: inline-flex;
	align-items: center;
	justify-content: center;
	flex: 0 1 auto;
	gap: 6px;
	min-width: 0;
	min-height: 36px;
	padding: 6px 12px;
	border: 1px solid color-mix(in srgb, var(--tool-tone) 16%, var(--MI_THEME-inputBorder));
	border-radius: max(10px, var(--MI-radius));
	background: color-mix(in srgb, var(--tool-tone) 4%, var(--MI_THEME-panel));
	color: var(--MI_THEME-fg);
	font-size: .85rem;
	font-weight: 500;
	box-sizing: border-box;

	&:not(:disabled):hover {
		border-color: color-mix(in srgb, var(--tool-tone) 42%, transparent);
		background: color-mix(in srgb, var(--tool-tone) 10%, var(--MI_THEME-panel));
		color: var(--tool-tone);
		transform: translateY(-1px);
	}

	&:disabled {
		opacity: 0.6;
	}
}

.tool[data-tool='note'] { --tool-tone: var(--MI_THEME-accent); }
.tool[data-tool='embed'] { --tool-tone: #8b5cf6; }
.tool[data-tool='qr'] { --tool-tone: #0ea5e9; }
.tool[data-tool='system'] { --tool-tone: #f59e0b; }

.toolIcon {
	display: grid;
	place-items: center;
	flex: none;
	width: 22px;
	height: 22px;
	border-radius: 6px;
	background: color-mix(in srgb, var(--tool-tone) 14%, var(--MI_THEME-panel));
	color: var(--tool-tone);
	font-size: 14px;
}

.toolActive {
	border-color: var(--tool-tone);
	background: color-mix(in srgb, var(--tool-tone) 12%, var(--MI_THEME-panel));
	color: var(--tool-tone);
	font-weight: 600;

	> .toolIcon {
		background: var(--tool-tone);
		color: #fff;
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
	outline: 2px solid var(--MI_THEME-focus);
	outline-offset: 2px;
}

.copyButton {
	@include dialog.button;
	@include dialog.primaryButton;
	flex: none;
	min-height: 32px;
	padding: 5px 12px;
	border-radius: 999px;
	font-size: .9rem;
	gap: 6px;
	white-space: nowrap;

	.content:not(.motion) & { transition: none; }
}

.copied {
	--MI-dialogButtonBg: #16a34a;
	opacity: 1 !important;
}

.qrSection {
	display: grid;
	grid-template-columns: auto minmax(0, 1fr);
	align-items: center;
	justify-items: start;
	gap: 12px;
	padding: 10px 12px;
	border: 1px solid color-mix(in srgb, var(--MI_THEME-fg) 8%, transparent);
	border-radius: max(11px, var(--MI-radius));
	background: color-mix(in srgb, var(--MI_THEME-fg) 3.5%, var(--MI_THEME-panel));
}

.qrVisual {
	display: grid;
	place-items: center;
	width: 136px;
	max-width: 100%;
	aspect-ratio: 1;
	box-sizing: border-box;
	border: 1px solid color-mix(in srgb, var(--MI_THEME-fg) 8%, transparent);
	border-radius: var(--MI-radius);
	background: var(--MI_THEME-panel);
	box-shadow: 0 4px 12px color-mix(in srgb, var(--MI_THEME-shadow) 12%, transparent);
	overflow: hidden;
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
	align-items: flex-start;
	gap: 8px;
	min-width: 0;
	width: 100%;
	text-align: start;
}

.description {
	color: var(--MI_THEME-fgTransparentWeak);
	font-size: .84rem;
	line-height: 1.45;
	overflow-wrap: anywhere;
}

.saveButton {
	--MI-toolbarFontSize: .85em;
	width: auto;
	min-width: 0;
	max-width: 100%;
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
		.platformIcon,
		.platformLabel,
		.tool {
			transition: background-color 160ms ease, border-color 160ms ease, color 160ms ease, box-shadow 180ms ease, transform 180ms ease;
		}
	}
}

@container (max-width: 340px) {
	.tool {
		padding-inline: 10px;
	}

	.qrSection {
		grid-template-columns: minmax(0, 1fr);
		justify-items: center;
	}

	.qrDetails {
		align-items: center;
		text-align: center;
	}
}

@container (max-width: 300px) {
	.platforms { grid-template-columns: repeat(2, minmax(0, 1fr)); }
}
</style>

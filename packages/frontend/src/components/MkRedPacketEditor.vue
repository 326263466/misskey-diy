<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<section ref="root" :class="[$style.root, { [$style.simple]: simple }]" :aria-label="i18n.ts._redPacket.title">
	<header v-if="removable" :class="$style.heading"><strong>{{ i18n.ts._redPacket.title }}</strong><button type="button" class="_button _iconButton" :disabled="disabled" :aria-label="i18n.ts.remove" @click="!disabled && emit('remove')"><i class="ti ti-x" aria-hidden="true"></i></button></header>
	<div v-if="!simple" :class="$style.cover">
		<MkRedPacketCover :imageUrl="model.coverUrl"/>
		<div :class="$style.coverActions">
			<button v-if="model.coverFileId" type="button" class="_button" :disabled="disabled || uploading" :aria-label="i18n.ts._redPacket.resetCover" :title="i18n.ts._redPacket.resetCover" @click="resetCover"><i class="ti ti-arrow-back-up" aria-hidden="true"></i></button>
			<button type="button" class="_button" :disabled="disabled || uploading" :aria-label="i18n.ts._redPacket.uploadCover" :title="i18n.ts._redPacket.uploadCover" @click="chooseCover"><i class="ti ti-upload" aria-hidden="true"></i></button>
		</div>
	</div>
	<input ref="coverInput" type="file" :accept="coverTypes.join(',')" :disabled="disabled || uploading" :aria-label="i18n.ts._redPacket.uploadCover" hidden @change="uploadCover">
	<div :class="$style.mode" role="group" :style="{ '--mode-count': modeOptions.length, '--mode-index': modeOptions.findIndex(option => option.value === packetType) }" :aria-label="i18n.ts._redPacket.mode">
		<button v-for="option in modeOptions" :key="option.value" type="button" class="_button" :class="{ [$style.active]: packetType === option.value }" :aria-pressed="packetType === option.value" :disabled="disabled" @click="setPacketType(option.value)"><span>{{ option.label }}</span></button>
	</div>
	<button v-if="packetType === 'exclusive'" type="button" class="_button" :class="$style.recipientButton" :disabled="disabled" :aria-invalid="!!errors.recipientIds || undefined" :aria-describedby="errors.recipientIds ? `${errorId}-recipient` : undefined" @click="emit('selectRecipient')">
		<span>{{ i18n.ts._redPacket.selectRecipient }}</span>
		<span :class="$style.selectedRecipient">
			<template v-if="recipientUsers?.[model.recipientIds[0]]"><MkAvatar :user="recipientUsers[model.recipientIds[0]]" :class="$style.recipientAvatar" :link="false" :preview="false"/><MkUserName :user="recipientUsers[model.recipientIds[0]]"/></template>
			<span v-else-if="model.recipientIds[0]">{{ i18n.tsx._redPacket.recipientId({ id: model.recipientIds[0] }) }}</span>
			<span v-else>{{ i18n.ts.selectUser }}</span>
			<i class="ti ti-chevron-right" aria-hidden="true"></i>
		</span>
	</button>
	<p v-if="errors.recipientIds && model.kind === 'direct'" :id="`${errorId}-recipient`" role="alert" tabindex="-1" :class="$style.error">{{ errors.recipientIds }}</p>
	<div v-if="model.kind === 'direct' && !simple" :class="$style.recipient"><span>{{ i18n.ts._redPacket.singleRecipientOnly }}</span><span v-for="id in model.recipientIds" :key="id"><template v-if="recipientUsers?.[id]"><template v-if="recipientUsers[id].name"><MkUserName :user="recipientUsers[id]"/> </template>(<MkAcct :user="recipientUsers[id]"/>)</template><span v-else>{{ i18n.tsx._redPacket.recipientId({ id }) }}</span></span></div>
	<fieldset :disabled="disabled" :class="$style.fields">
		<div v-if="model.kind === 'group'" :class="$style.field">
			<label>{{ i18n.ts._redPacket.count }}<input v-model.number="packetCount" type="number" inputmode="numeric" :placeholder="i18n.ts._redPacket.countPlaceholder" min="1" :max="model.audience === 'recipients' ? Math.min(100, model.recipientIds.length) : 100" step="1" required :aria-invalid="!!errors.count || undefined" :aria-describedby="errors.count ? `${errorId}-count` : undefined"></label>
			<p v-if="errors.count" :id="`${errorId}-count`" role="alert" :class="$style.error">{{ errors.count }}</p>
		</div>
		<p v-if="simple && memberCount != null && model.audience === 'room'" :class="$style.memberCount">{{ i18n.tsx._redPacket.roomMembers({ count: memberCount }) }}</p>
		<div :class="$style.field">
			<label>{{ amountLabel }}<input v-model.number="amount" type="number" inputmode="decimal" placeholder="0.00" :min="model.kind === 'group' && packetType === 'equal' ? 0.01 : 1" :max="model.kind === 'group' && packetType === 'equal' ? Math.floor(100000 / Math.max(1, model.count)) / 100 : 1000" step="0.01" required :aria-invalid="!!errors.totalCoins || undefined" :aria-describedby="errors.totalCoins ? `${errorId}-amount` : undefined" @keydown="onAmountKeydown"></label>
			<p v-if="errors.totalCoins" :id="`${errorId}-amount`" role="alert" :class="$style.error">{{ errors.totalCoins }}</p>
		</div>
		<div v-if="packetType === 'password'" :class="[$style.field, $style.message]">
			<label :class="$style.password" :for="passwordInputId">
				<span v-if="!simple">{{ i18n.ts._redPacket.password }}</span>
				<span :class="$style.passwordControl">
					<span :class="$style.passwordInput">
						<input :id="passwordInputId" v-model="model.password" type="text" :aria-label="i18n.ts._redPacket.password" :aria-invalid="!!errors.password || undefined" :aria-describedby="errors.password ? `${errorId}-password` : undefined" required @input="setPassword" @compositionend="setPassword">
					</span>
					<button type="button" class="_button" :class="$style.randomPassword" :aria-label="i18n.ts._redPacket.randomPassword" @click="randomizePassword">{{ i18n.ts.random }}</button>
				</span>
			</label>
			<p v-if="errors.password" :id="`${errorId}-password`" role="alert" :class="$style.error">{{ errors.password }}</p>
		</div>
		<div v-else :class="[$style.field, $style.message]">
			<label><span v-if="!simple">{{ i18n.ts._redPacket.message }}</span><input v-model="model.message" type="text" :placeholder="i18n.ts._redPacket.defaultMessage" :aria-label="i18n.ts._redPacket.message" :aria-invalid="!!errors.message || undefined" :aria-describedby="`${messageHintId}${errors.message ? ` ${errorId}-message` : ''}`" @input="setMessage" @compositionend="setMessage"><span :id="messageHintId" class="_inputCounter" :class="{ _inputCounterOver: Array.from(model.message).length > RED_PACKET_MESSAGE_MAX_LENGTH }">{{ Array.from(model.message).length }}/{{ RED_PACKET_MESSAGE_MAX_LENGTH }}</span></label>
			<p v-if="errors.message" :id="`${errorId}-message`" role="alert" :class="$style.error">{{ errors.message }}</p>
		</div>
	</fieldset>
	<p v-if="errors.form" role="alert" tabindex="-1" :class="$style.error">{{ errors.form }}</p>
	<div v-if="model.kind === 'group' && model.audience === 'recipients'" :class="$style.recipient"><span>{{ i18n.ts._redPacket.recipients }}: {{ model.recipientIds.length }}</span><button v-if="!fixedAudience" type="button" class="_textButton" :disabled="disabled" :aria-invalid="!!errors.recipientIds || undefined" :aria-describedby="errors.recipientIds ? `${errorId}-recipient` : undefined" @click="addRecipient">{{ i18n.ts.addUser }}</button><span v-for="id in model.recipientIds" :key="id"><template v-if="recipientUsers?.[id]"><template v-if="recipientUsers[id].name"><MkUserName :user="recipientUsers[id]"/> </template>(<MkAcct :user="recipientUsers[id]"/>)</template><span v-else>{{ i18n.tsx._redPacket.recipientId({ id }) }}</span> <button v-if="!fixedAudience" type="button" class="_textButton" :disabled="disabled" @click="model.recipientIds = model.recipientIds.filter(recipient => recipient !== id)">{{ i18n.ts.remove }}</button></span></div>
	<p v-if="errors.recipientIds && model.kind === 'group'" :id="`${errorId}-recipient`" role="alert" tabindex="-1" :class="$style.error">{{ errors.recipientIds }}</p>
	<p v-if="!simple && model.kind === 'group' && model.mode === 'equal' && Number.isFinite(model.totalCoins)" :class="$style.caption">{{ i18n.ts._redPacket.totalCoins }}: {{ model.totalCoins.toLocaleString() }}</p>
	<p :class="$style.refund">{{ i18n.tsx._redPacket.shortRefund({ hours: 24 }) }}</p>
	<p v-if="!simple && model.audience === 'room'" :class="$style.caption">{{ i18n.ts._chatRedPacket.eligibility }}</p>
</section>
</template>

<script lang="ts" setup>
import { computed, ref, watch, onBeforeUnmount, useTemplateRef, useId, markRaw, nextTick } from 'vue';
import isAnimated from 'is-file-animated';
import { CONTENT_LIMITS } from 'misskey-js';
import type { entities } from 'misskey-js';
import MkRedPacketCover from '@/components/MkRedPacketCover.vue';
import type { RedPacketDraft, RedPacketValidationErrors } from '@/utility/red-packet.js';
import { RED_PACKET_MESSAGE_MAX_LENGTH, redPacketValidationErrors } from '@/utility/red-packet.js';
import { isCoinAmount, toCoinUnits } from '@/utility/coins.js';
import { ensureSignin } from '@/i.js';
import { i18n } from '@/i18n.js';
import * as os from '@/os.js';

const props = withDefaults(defineProps<{ removable?: boolean; disabled?: boolean; balance?: number | null; fixedAudience?: boolean; recipientUsers?: Record<string, entities.UserLite>; simple?: boolean; allowPassword?: boolean; allowExclusive?: boolean; roomId?: string; memberCount?: number; }>(), { removable: true });
let disposed = false;
onBeforeUnmount(() => { disposed = true; });
const model = defineModel<RedPacketDraft>({ required: true });
const attempted = ref(false);
const root = useTemplateRef('root');
const errorId = useId();
const errors = computed<RedPacketValidationErrors>(() => attempted.value && !props.disabled ? redPacketValidationErrors(model.value) : {});
const emit = defineEmits<{ (event: 'remove'): void; (event: 'uploading', value: boolean): void; (event: 'selectRecipient'): void }>();
const coverInput = useTemplateRef('coverInput');
const messageHintId = useId();
const passwordInputId = useId();
const coverTypes = ['image/jpeg', 'image/png', 'image/webp', 'image/avif', 'image/gif'];
const uploading = ref(false);
const fixedDirect = props.fixedAudience && model.value.kind === 'direct' && !props.allowExclusive;
let groupCount = model.value.kind === 'group' ? model.value.count : 0;
const fixedAmount = ref(model.value.count > 0 ? (toCoinUnits(model.value.totalCoins) / model.value.count) / 100 : 0);
watch(() => model.value, value => { fixedAmount.value = value.count > 0 ? (toCoinUnits(value.totalCoins) / value.count) / 100 : 0; });
const packetType = computed(() => model.value.password != null ? 'password' : model.value.kind === 'direct' ? model.value.roomId ? 'exclusive' : 'direct' : model.value.mode);
const amountLabel = computed(() => {
	if (props.simple && model.value.kind === 'direct') return i18n.ts._redPacket.amount;
	const perPerson = model.value.kind === 'group' && packetType.value === 'equal';
	return props.simple ? (perPerson ? i18n.ts._redPacket.eachAmount : i18n.ts._redPacket.totalAmount) : (perPerson ? i18n.ts._redPacket.amountPerPerson : i18n.ts._redPacket.totalCoins);
});
const modeOptions = computed(() => [
	...(fixedDirect ? [{ value: 'direct' as const, label: props.simple ? i18n.ts._redPacket.ordinaryPacket : i18n.ts._redPacket.direct }] : []),
	...(!fixedDirect ? [{ value: 'random' as const, label: props.simple ? i18n.ts._redPacket.luckyPacket : i18n.ts._redPacket.random }, { value: 'equal' as const, label: props.simple ? i18n.ts._redPacket.ordinaryPacket : i18n.ts._redPacket.equal }] : []),
	...(props.allowPassword ? [{ value: 'password' as const, label: i18n.ts._redPacket.passwordPacket }] : []),
	...(props.allowExclusive && props.roomId ? [{ value: 'exclusive' as const, label: i18n.ts._redPacket.exclusivePacket }] : []),
]);
const amount = computed({
	get: () => (packetType.value === 'equal' && model.value.kind === 'group' ? fixedAmount.value : model.value.totalCoins) || '',
	set: (value: number | string) => {
		const coins = value === '' ? 0 : Number(value);
		if (packetType.value === 'equal' && model.value.kind === 'group') {
			fixedAmount.value = coins;
			model.value.totalCoins = fixedTotal(coins, model.value.count);
		} else model.value.totalCoins = coins;
	},
});
const packetCount = computed({
	get: () => model.value.count || '',
	set: (value: number | string) => {
		model.value.count = value === '' ? 0 : Number(value);
		if (model.value.mode === 'equal') model.value.totalCoins = fixedTotal(fixedAmount.value, model.value.count);
	},
});

function validate(): boolean {
	attempted.value = true;
	if (Object.keys(errors.value).length === 0) return true;
	void nextTick(() => {
		const first = root.value?.querySelector<HTMLElement>('input[aria-invalid="true"], button[aria-invalid="true"]') ?? root.value?.querySelector<HTMLElement>('[role="alert"][tabindex]');
		first?.focus();
		first?.scrollIntoView({ block: 'nearest' });
	});
	return false;
}

function fixedTotal(value: number, count: number): number {
	return isCoinAmount(value) ? toCoinUnits(value) * count / 100 : Number.NaN;
}

function onAmountKeydown(event: KeyboardEvent): void {
	if (props.disabled || event.isComposing || (event.key !== 'ArrowUp' && event.key !== 'ArrowDown')) return;
	event.preventDefault();
	const input = event.target as HTMLInputElement;
	// 金额仍允许两位小数，键盘按整积分增减；用整数分避免浮点尾差。
	const units = toCoinUnits(Number.isFinite(input.valueAsNumber) ? input.valueAsNumber : 0) + (event.key === 'ArrowUp' ? 100 : -100);
	amount.value = Math.min(Number(input.max), Math.max(Number(input.min), units / 100));
}

function setMessage(event: Event) {
	if (props.disabled || ('isComposing' in event && event.isComposing)) return;
	const input = event.target as HTMLInputElement;
	model.value.message = Array.from(input.value).slice(0, RED_PACKET_MESSAGE_MAX_LENGTH).join('');
	input.value = model.value.message;
}

function setPassword(event: Event) {
	if (props.disabled || ('isComposing' in event && event.isComposing)) return;
	const input = event.target as HTMLInputElement;
	model.value.password = Array.from(input.value).slice(0, CONTENT_LIMITS.redPacketPassword).join('');
	input.value = model.value.password;
}

function randomizePassword() {
	if (props.disabled || packetType.value !== 'password') return;
	const greetings = Object.values(i18n.ts._redPacket._passwordGreetings).filter(greeting =>
		greeting !== model.value.password && greeting.trim() !== '' && Array.from(greeting).length <= CONTENT_LIMITS.redPacketPassword);
	if (greetings.length > 0) model.value.password = greetings[Math.floor(Math.random() * greetings.length)];
}

function chooseCover() {
	if (props.disabled || uploading.value) return;
	coverInput.value?.click();
}

function resetCover() {
	if (props.disabled || uploading.value) return;
	model.value.coverFileId = null;
	model.value.coverUrl = null;
}

async function uploadCover() {
	const input = coverInput.value;
	const file = input?.files?.[0];
	if (input) input.value = '';
	if (!file || props.disabled || uploading.value) return;
	if (!coverTypes.includes(file.type)) {
		os.toast(i18n.ts._redPacket.coverImageOnly, 'error');
		return;
	}
	ensureSignin();
	const draft = model.value;
	uploading.value = true;
	emit('uploading', true);
	try {
		let animated = true;
		try { animated = await isAnimated(file); } catch { /* 无法识别时保留原图，避免把动图处理成单帧。 */ }
		if (disposed || props.disabled || model.value !== draft) return;
		const files = await new Promise<entities.DriveFile[]>((resolve, reject) => {
			let dispose: (() => void) | undefined;
			let closed = false;
			void os.popupAsyncWithDialog(import('@/components/MkUploaderDialog.vue').then(module => module.default), {
				files: markRaw([file]), multiple: false, features: { imageEditing: !animated, watermark: !animated },
			}, {
				done: resolve,
				canceled: () => resolve([]),
				closed: () => { closed = true; dispose?.(); resolve([]); },
			}).then(popup => { dispose = popup.dispose; if (closed) dispose(); }, reject);
		});
		if (files.length === 0) return;
		const cover = files[0];
		const valid = coverTypes.includes(cover.type) && !cover.isSensitive;
		if (disposed || props.disabled || model.value !== draft || !valid) {
			if (!disposed && !valid) os.toast(i18n.ts._redPacket.coverImageOnly, 'error');
			return;
		}
		draft.coverFileId = cover.id;
		draft.coverUrl = cover.url;
	} catch {
		if (!disposed) os.toast(i18n.ts.failedToUpload, 'error');
	} finally {
		uploading.value = false;
		emit('uploading', false);
	}
}

function setPacketType(type: 'direct' | 'random' | 'equal' | 'password' | 'exclusive') {
	if (props.disabled) return;
	if (type === 'exclusive') {
		if (!props.allowExclusive || !props.roomId) return;
		if (model.value.kind === 'group') groupCount = model.value.count;
		model.value.kind = 'direct';
		model.value.audience = 'room';
		model.value.roomId = props.roomId;
		model.value.recipientIds = model.value.recipientIds.slice(0, 1);
		model.value.count = 1;
		model.value.mode = 'equal';
		model.value.password = null;
		return;
	}
	// 切回群红包时恢复群内领取范围，不能沿用专属红包的指定领取人。
	if (model.value.kind === 'direct' && model.value.roomId) {
		model.value.kind = 'group';
		model.value.audience = 'room';
		model.value.recipientIds = [];
		model.value.count = groupCount;
	}
	if (type === 'password') {
		if (!props.allowPassword) return;
		model.value.password = i18n.ts._redPacket.passwordDefault;
		model.value.mode = 'random';
		return;
	}
	model.value.password = null;
	if (type === 'direct') {
		model.value.kind = 'direct';
		model.value.audience = 'recipients';
		model.value.recipientIds = model.value.recipientIds.slice(0, 1);
		model.value.count = 1;
		model.value.mode = 'equal';
	} else {
		const wasDirect = model.value.kind === 'direct';
		model.value.kind = 'group';
		model.value.mode = type;
		if (wasDirect && !props.fixedAudience) {
			model.value.audience = 'public';
			model.value.recipientIds = [];
			model.value.count = 0;
		}
		if (type === 'equal') {
			const count = model.value.count;
			const units = count > 0 ? Math.round(toCoinUnits(model.value.totalCoins) / count) : 0;
			fixedAmount.value = count > 0 && model.value.totalCoins > 0 ? Math.min(Math.floor(100000 / count), Math.max(Math.ceil(100 / count), units)) / 100 : 0;
			model.value.totalCoins = fixedTotal(fixedAmount.value, model.value.count);
		}
	}
}

async function addRecipient() {
	if (props.disabled || props.fixedAudience) return;
	const user = await os.selectUser({ includeSelf: false, localOnly: true });
	if (!user || props.disabled || model.value.recipientIds.includes(user.id)) return;
	model.value.recipientIds = model.value.kind === 'direct' ? [user.id] : [...model.value.recipientIds, user.id];
}

defineExpose({ chooseCover, resetCover, validate });
</script>

<style lang="scss" module>
@use '../styles/input.scss' as input;

.root { margin: 12px var(--MI-margin); display: flex; flex-direction: column; gap: 12px; }
.recipientButton { display: flex; align-items: center; justify-content: space-between; gap: 12px; min-width: 0; padding: 8px 14px; border-radius: 6px; background: var(--MI_THEME-panel); text-align: start; }
.selectedRecipient { display: flex; align-items: center; justify-content: flex-end; gap: 8px; min-width: 0; overflow-wrap: anywhere; }
.recipientAvatar { width: 24px; height: 24px; flex-shrink: 0; }
.recipient { display: flex; flex-wrap: wrap; gap: 8px; font-size: .85em; }
.heading { display: flex; justify-content: space-between; gap: 12px; align-items: center; }
.cover { position: relative; }
.cover [data-red-packet-cover] { min-height: 100px; padding: 16px; }
.coverActions { position: absolute; top: 8px; right: 8px; display: flex; gap: 6px; }
.coverActions button { display: grid; place-items: center; width: 32px; height: 32px; border-radius: 50%; color: var(--MI-redPacketGold); background: color-mix(in srgb, var(--MI-redPacketEnd) 88%, transparent); }
.coverActions button:hover:not(:disabled) { background: var(--MI-redPacketEnd); }
.mode { position: relative; isolation: isolate; display: grid; grid-template-columns: repeat(var(--mode-count), minmax(0, 1fr)); gap: 0; padding: 4px; border-radius: var(--MI-radius); background: color-mix(in srgb, var(--MI_THEME-accent) 7%, var(--MI_THEME-panel)); }
.mode::before { content: ''; position: absolute; z-index: -1; top: 4px; bottom: 4px; left: 4px; width: calc((100% - 8px) / var(--mode-count)); border-radius: calc(var(--MI-radius) - 3px); background: var(--MI_THEME-panel); box-shadow: 0 2px 8px color-mix(in srgb, var(--MI_THEME-accent) 12%, transparent); transform: translateX(calc(var(--mode-index) * 100%)); transition: transform 220ms cubic-bezier(.2,.8,.2,1); }
.mode button { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 6px; min-width: 0; padding: 10px 4px; border-radius: var(--MI-radius); color: var(--MI_THEME-fgTransparentWeak); font-size: .8em; transition: color 180ms, background 180ms; }
.mode button i { font-size: 19px; }
.mode button:hover { color: var(--MI_THEME-accent); }
.mode .active { color: var(--MI_THEME-accent); font-weight: bold; }
.refund { margin: 0; color: var(--MI_THEME-fgTransparentWeak); font-size: .85em; line-height: 1.5; text-align: start; }
@media (prefers-reduced-motion: reduce) { .mode::before, .mode button { transition: none; } }
.caption { margin: 0; font-size: .85em; color: var(--MI_THEME-fgTransparentWeak); line-height: 1.5; }
.fields { min-width: 0; margin: 0; padding: 0; border: 0; display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 14px; }
.field { min-width: 0; display: flex; flex-direction: column; gap: 5px; }
.error { margin: 0; color: var(--MI_THEME-error); font-size: .85em; line-height: 1.4; }
.recipientButton[aria-invalid='true'], .recipient button[aria-invalid='true'] { box-shadow: inset 0 0 0 1px var(--MI-inputErrorBorder); }
.fields label { min-width: 0; display: flex; flex-direction: column; gap: 5px; font-size: .85em; }
.fields input { @include input.field; width: 100%; min-width: 0; box-sizing: border-box; font: inherit; color: var(--MI_THEME-fg); border-radius: var(--MI-radius); padding: 9px 10px; }
.root button:focus-visible { outline: 2px solid var(--MI_THEME-focus); outline-offset: 2px; }
.root button:disabled, .fields:disabled { opacity: .6; }
.message { position: relative; grid-column: 1 / -1; min-width: 0; overflow-wrap: anywhere; }
.passwordControl { @include input.field-within; display: flex; align-items: center; gap: 8px; min-width: 0; width: 100%; box-sizing: border-box; padding-right: 10px; border-radius: var(--MI-radius); }
.passwordInput { position: relative; display: flex; flex: 1; min-width: 0; }
.fields .passwordControl input, .fields .passwordControl input:is(:hover, :focus) { border: 0; background: transparent; }
.randomPassword { flex-shrink: 0; color: var(--MI_THEME-accent); font-size: .85em; }

.simple {
	margin: 0;
	gap: 12px;
	.mode { order: -1; padding: 0; border-radius: 0; background: transparent; }
	.mode::before { display: none; }
	.mode button { position: relative; padding: 8px 2px; color: var(--MI_THEME-fg); font-size: 14px; }
	.mode .active { color: var(--MI_THEME-love); }
	.fields { grid-template-columns: minmax(0, 1fr); gap: 12px; }
	.refund { padding-block: 8px; }
	.fields label, .recipientButton { padding: 8px 14px; background: var(--MI-inputFill); }
	.fields label { flex-direction: row; align-items: center; gap: 12px; min-height: 24px; border-radius: 6px; font-size: 15px; }
	.fields label:has([aria-invalid='true']) { box-shadow: inset 0 0 0 1px var(--MI-inputErrorBorder); }
	.fields input, .fields input:focus { flex: 1; width: 0; padding: 0; border: none; border-radius: 0; background: transparent; text-align: end; }
	.fields .message input { text-align: start; }
	.fields .passwordControl { padding: 0; border: 0; background: transparent; }
}

.memberCount { margin: -8px 14px 0; font-size: 12px; color: var(--MI_THEME-fgTransparentWeak); }
</style>

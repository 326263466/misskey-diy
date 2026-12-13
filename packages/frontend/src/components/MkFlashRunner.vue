<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<!-- 微应用运行区：进入时运行，缓存停用时中止，再次进入时重新开始。 -->
<div ref="rootEl" :class="[$style.root, { [$style.restarting]: restarting }]" :style="lockedHeight != null ? { minHeight: `${lockedHeight}px` } : undefined">
	<MkAsUi v-if="root" :key="runKey" :component="root" align="center"/>
	<div v-if="inlineNotice" role="status" :class="[$style.inlineCard, $style[`notice_${inlineNotice.type}`]]">
		<div :class="$style.inlineHead">
			<i :class="noticeIcon(inlineNotice.type)" aria-hidden="true"></i>
			<strong v-if="inlineNotice.title" :class="$style.inlineTitle">{{ inlineNotice.title }}</strong>
			<button type="button" class="_button" :class="$style.inlineClose" :aria-label="i18n.ts.close" @click="inlineNotice = null"><i class="ti ti-x" aria-hidden="true"></i></button>
		</div>
		<p v-if="inlineNotice.text" :class="$style.inlineText">{{ inlineNotice.text }}</p>
	</div>
	<div v-if="inlineConfirm" role="region" :class="[$style.inlineCard, $style.notice_question]">
		<div :class="$style.inlineHead">
			<i :class="noticeIcon(inlineConfirm.type)" aria-hidden="true"></i>
			<strong v-if="inlineConfirm.title" :class="$style.inlineTitle">{{ inlineConfirm.title }}</strong>
		</div>
		<p v-if="inlineConfirm.text" :class="$style.inlineText">{{ inlineConfirm.text }}</p>
		<div :class="$style.inlineActions">
			<MkButton small @click="resolveConfirm(false)">{{ i18n.ts.cancel }}</MkButton>
			<MkButton primary small @click="resolveConfirm(true)">{{ i18n.ts.ok }}</MkButton>
		</div>
	</div>
	<form v-if="inlinePrompt" :class="[$style.inlineCard, $style.notice_info]" @submit.prevent="resolvePrompt(promptValue)">
		<label v-if="inlinePrompt.question" :class="$style.inlineTitle">{{ inlinePrompt.question }}</label>
		<MkInput v-model="promptValue" small autofocus/>
		<div :class="$style.inlineActions">
			<MkButton type="button" small @click="resolvePrompt('')">{{ i18n.ts.cancel }}</MkButton>
			<MkButton type="submit" primary small>{{ i18n.ts.ok }}</MkButton>
		</div>
	</form>
</div>
</template>

<script lang="ts" setup>
import { computed, inject, nextTick, onActivated, onBeforeUnmount, onDeactivated, onMounted, ref, shallowRef, useTemplateRef, watch } from 'vue';
import * as Misskey from 'misskey-js';
import { utils } from '@syuilo/aiscript';
import { compareVersions } from 'compare-versions';
import { url } from '@@/js/config.js';
import type { Interpreter } from '@syuilo/aiscript';
import type { AsUiRoot } from '@/aiscript/ui.js';
import MkAsUi from '@/components/MkAsUi.vue';
import MkButton from '@/components/MkButton.vue';
import MkInput from '@/components/MkInput.vue';
import { registerAsUiLib } from '@/aiscript/ui.js';
import { aiScriptReadline, createAiScriptEnv } from '@/aiscript/api.js';
import type { AiScriptDialogType } from '@/aiscript/api.js';
import * as os from '@/os.js';
import { i18n } from '@/i18n.js';
import { DI } from '@/di.js';

const props = defineProps<{
	flash: Misskey.entities.Flash;
	/** 弹窗内运行时将提示与确认直接渲染在应用内，避免叠加二次弹窗。 */
	inlineDialogs?: boolean;
}>();

const aiscript = shallowRef<Interpreter | null>(null);
const root = ref<AsUiRoot>();
// 重新开始时重建运行区，清掉上一次运行留下的输入状态。
const runKey = ref(0);
const rootEl = useTemplateRef<HTMLDivElement>('rootEl');
const lockedHeight = ref<number | null>(null);
const restarting = ref(false);
const inlineNotice = ref<{ type: AiScriptDialogType; title?: string; text?: string } | null>(null);
const inlineConfirm = ref<{ type: AiScriptDialogType; title?: string; text?: string; resolve: (value: boolean) => void } | null>(null);
const inlinePrompt = ref<{ question: string; resolve: (value: string) => void } | null>(null);
const promptValue = ref('');
const pageActive = inject(DI.pageActive, ref(true));
const activated = ref(true);
const canRun = computed(() => pageActive.value && activated.value);
let mounted = false;
let runGeneration = 0;
let stopPendingWatch: (() => void) | null = null;

function noticeIcon(type: AiScriptDialogType): string {
	if (type === 'error') return 'ti ti-alert-circle';
	if (type === 'success') return 'ti ti-circle-check';
	if (type === 'warning') return 'ti ti-alert-triangle';
	if (type === 'question') return 'ti ti-help-circle';
	return 'ti ti-info-circle';
}

function resolveConfirm(value: boolean) {
	const current = inlineConfirm.value;
	inlineConfirm.value = null;
	current?.resolve(value);
}

function resolvePrompt(value: string) {
	const current = inlinePrompt.value;
	inlinePrompt.value = null;
	promptValue.value = '';
	current?.resolve(value);
}

function clearInlineDialogs() {
	inlineNotice.value = null;
	if (inlineConfirm.value) resolveConfirm(false);
	if (inlinePrompt.value) resolvePrompt('');
}

function showMessage(type: AiScriptDialogType, title?: string, text?: string) {
	if (props.inlineDialogs) {
		inlineNotice.value = { type, title, text };
		return;
	}
	os.alert({ type, title, text });
}

function stop() {
	runGeneration++;
	stopPendingWatch?.();
	stopPendingWatch = null;
	clearInlineDialogs();
	aiscript.value?.abort();
	aiscript.value = null;
	lockedHeight.value = null;
	restarting.value = false;
}

function getIsLegacy(version: string | null): boolean {
	if (version == null) return true;
	try {
		return compareVersions(version, '1.0.0') < 0;
	} catch {
		return false;
	}
}

async function run() {
	if (!mounted || !canRun.value) return;
	const currentHeight = rootEl.value?.offsetHeight ?? 0;
	const hasPreviousRoot = root.value != null;
	stop();
	if (currentHeight > 0) lockedHeight.value = currentHeight;
	if (hasPreviousRoot) restarting.value = true;
	const generation = runGeneration;
	const isCurrentRun = () => mounted && canRun.value && generation === runGeneration;
	const flash = props.flash;

	const isLegacy = getIsLegacy(utils.getLangVersion(flash.script));
	let runtime: typeof import('@syuilo/aiscript');
	try {
		runtime = (isLegacy ? (await import('@syuilo/aiscript-0-19-0')) : await import('@syuilo/aiscript')) as typeof import('@syuilo/aiscript');
	} catch (err) {
		if (isCurrentRun()) {
			lockedHeight.value = null;
			restarting.value = false;
			showMessage('error', i18n.ts._aiscript.internalError, String(err));
		}
		return;
	}
	if (!isCurrentRun()) return;
	const { Interpreter, Parser, values } = runtime;

	const environment = createAiScriptEnv({
		storageKey: 'flash:' + flash.id,
		onDialog: props.inlineDialogs ? ({ type, title, text }) => {
			if (!isCurrentRun()) return;
			inlineNotice.value = { type, title, text };
		} : undefined,
		onConfirm: props.inlineDialogs ? ({ type, title, text }) => new Promise<boolean>(resolve => {
			if (!isCurrentRun()) { resolve(false); return; }
			if (inlineConfirm.value) resolveConfirm(false);
			inlineConfirm.value = { type, title, text, resolve };
		}) : undefined,
	});
	// abort 不阻止直接调用原生函数，旧运行的宿主 API 也必须检查活动状态和代次。
	for (const value of Object.values(environment)) {
		if (value.type !== 'fn' || !value.native) continue;
		const native = value.native;
		value.native = (args, opts) => isCurrentRun() ? native(args, opts) : values.NULL;
	}

	let pendingRoot: AsUiRoot | undefined;
	let committed = false;
	const commitRoot = (nextRoot: AsUiRoot | undefined) => {
		if (committed || !isCurrentRun()) return;
		committed = true;
		stopPendingWatch?.();
		stopPendingWatch = null;
		root.value = nextRoot;
		runKey.value++;
		void nextTick(() => {
			if (!isCurrentRun()) return;
			lockedHeight.value = null;
			restarting.value = false;
		});
	};

	const interpreter = new Interpreter({
		...environment,
		...registerAsUiLib(currentRoot => {
			// registerAsUiLib 会先同步提供空 root；等脚本调用 Ui:render 后再替换，避免重启塌陷抖动。
			pendingRoot = currentRoot;
		}),
		THIS_ID: values.STR(flash.id),
		THIS_URL: values.STR(`${url}/play/${flash.id}`),
	}, {
		in: q => {
			if (!isCurrentRun()) return Promise.resolve('');
			if (!props.inlineDialogs) return aiScriptReadline(q);
			return new Promise<string>(resolve => {
				if (inlinePrompt.value) resolvePrompt('');
				promptValue.value = '';
				inlinePrompt.value = { question: q, resolve };
			});
		},
		out: () => {
			// nop
		},
		err: (err) => {
			if (!isCurrentRun()) return;
			showMessage('error', i18n.ts._aiscript.runtimeError, String(err));
		},
		log: () => {
			// nop
		},
	});

	aiscript.value = interpreter;
	if (pendingRoot) {
		const targetRoot = pendingRoot;
		stopPendingWatch = watch(() => targetRoot.children.length, length => {
			if (length > 0) commitRoot(targetRoot);
		}, { flush: 'sync' });
	}

	let ast;
	try {
		ast = new Parser().parse(flash.script);
	} catch (err) {
		if (!isCurrentRun()) return;
		lockedHeight.value = null;
		restarting.value = false;
		showMessage('error', i18n.ts._aiscript.syntaxError, String(err));
		return;
	}
	try {
		await interpreter.exec(ast);
		commitRoot(pendingRoot && pendingRoot.children.length > 0 ? pendingRoot : undefined);
	} catch (err: any) {
		if (!isCurrentRun()) return;
		stopPendingWatch?.();
		stopPendingWatch = null;
		lockedHeight.value = null;
		restarting.value = false;
		showMessage('error', i18n.ts._aiscript.internalError, String(err));
	}
}

onMounted(() => {
	mounted = true;
	void run();
});
onActivated(() => { activated.value = true; });
onDeactivated(() => { activated.value = false; });
watch(canRun, active => {
	if (active) void run();
	else stop();
}, { flush: 'sync' });
onBeforeUnmount(() => {
	mounted = false;
	stop();
});

defineExpose({ run, stop });
</script>

<style lang="scss" module>
.root {
	display: flex;
	flex-direction: column;
	justify-content: center;
	gap: 12px;
	overflow-x: auto;
	transition: opacity .14s ease;
}

.restarting {
	opacity: .65;
}

.inlineCard {
	display: flex;
	flex-direction: column;
	gap: 6px;
	padding: 12px 14px;
	border-radius: var(--MI-radius);
	background: var(--MI_THEME-panelHighlight);
	color: var(--MI_THEME-fg);
	font-size: .92rem;
	line-height: 1.5;
}

.notice_error {
	.inlineHead > i { color: var(--MI_THEME-error); }
}

.notice_warning {
	.inlineHead > i { color: var(--MI_THEME-warn); }
}

.notice_success {
	.inlineHead > i { color: var(--MI_THEME-success); }
}

.notice_info,
.notice_waiting,
.notice_question {
	.inlineHead > i { color: var(--MI_THEME-accent); }
}

.inlineHead {
	display: flex;
	align-items: center;
	gap: 8px;
	min-width: 0;

	> i {
		flex-shrink: 0;
		font-size: 1.05rem;
	}
}

.inlineTitle {
	flex: 1;
	min-width: 0;
	font-weight: 600;
	overflow-wrap: anywhere;
}

.inlineClose {
	flex-shrink: 0;
	margin-inline-start: auto;
	display: grid;
	place-items: center;
	width: 24px;
	height: 24px;
	border-radius: var(--MI-radius);
	color: var(--MI_THEME-fgTransparentWeak);

	&:hover {
		background: var(--MI_THEME-panel);
		color: var(--MI_THEME-fg);
	}
}

.inlineText {
	margin: 0;
	color: var(--MI_THEME-fgTransparent);
	white-space: pre-wrap;
	overflow-wrap: anywhere;
}

.inlineActions {
	display: flex;
	justify-content: flex-end;
	gap: 8px;
	padding-top: 2px;
}
</style>

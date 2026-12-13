<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<MkModalWindow
	ref="uiWindow"
	:closeOnBackdrop="!locked"
	:width="400"
	:headerIcon="ABUSE_REPORT_ICON"
	role="dialog"
	tabindex="-1"
	aria-modal="true"
	:aria-labelledby="titleId"
	:aria-busy="sending"
	:withCloseButton="!locked"
	@close="close"
	@esc="close"
	@closed="emit('closed')"
>
	<template #header>
		<span :id="titleId">{{ i18n.ts.reportAbuse }}</span>
	</template>
	<div :class="$style.body">
		<section :class="$style.summary">
			<div :class="$style.summaryLead" aria-hidden="true">
				<i :class="reportTarget.reportType === 'user' ? 'ti ti-user' : 'ti ti-file-description'"></i>
			</div>
			<div :class="$style.summaryBody">
				<div v-if="reportTarget.reportType === 'user'" :class="$style.target">
					<strong v-if="user.name" :class="$style.targetName"><MkUserName :user="user" :nowrap="false"/></strong>
					<MkAcct :user="user" :class="$style.targetAcct"/>
				</div>
				<template v-if="context">
					<div v-if="context.text" :class="$style.contextText" :title="context.text" class="_selectable">{{ context.text }}</div>
					<div :class="$style.contextLinks">
						<div v-if="context.sourceUrl" :class="$style.contextLink">
							<Mfm :text="`${i18n.ts._abuseReport._linkLabels.note}: ${context.sourceUrl}`" :linkNavigationBehavior="'window'"/>
						</div>
						<div :class="$style.contextLink">
							<Mfm :text="`${context.label}: ${context.url}`" :linkNavigationBehavior="'window'"/>
						</div>
					</div>
				</template>
			</div>
			<p :class="$style.hint">{{ reportTarget.reportType === 'user' ? i18n.ts._abuseUserReport.accountReportHint : i18n.ts._abuseUserReport.contentReportHint }}</p>
		</section>
		<section :class="$style.section">
			<h2 :class="$style.heading">{{ i18n.ts._abuseReport.selectReason }}</h2>
			<div :class="$style.reasons" role="group" :aria-label="i18n.ts._abuseReport.selectReason">
				<button
					v-for="option in reasons"
					:key="option"
					type="button"
					class="_button"
					:data-reason="option"
					:class="[$style.reason, { [$style.reasonSelected]: reason === option }]"
					:aria-pressed="reason === option"
					:disabled="locked"
					@click="toggleReason(option)"
				>
					<span :class="$style.reasonIcon" aria-hidden="true"><i :class="reasonIcons[option]"></i></span>
					<span :class="$style.reasonText">{{ i18n.ts._abuseReport._reasons[option] }}</span>
				</button>
			</div>
		</section>
		<section :class="$style.section">
			<label :class="$style.heading" :for="detailId">{{ i18n.ts._abuseReport.description }}</label>
			<div :class="$style.detailField">
				<textarea
					:id="detailId"
					v-model="detail"
					:class="$style.detail"
					:placeholder="reason === 'other' ? i18n.ts._abuseReport.otherDescriptionHint : i18n.ts._abuseReport.descriptionHint"
					:required="reason === 'other'"
					:disabled="locked"
					:aria-invalid="detailLength > CONTENT_LIMITS.abuseReportComment"
					rows="2"
				></textarea>
				<span class="_inputCounter" :class="{ _inputCounterOver: detailLength > CONTENT_LIMITS.abuseReportComment }">{{ detailLength }}/{{ CONTENT_LIMITS.abuseReportComment }}</span>
			</div>
		</section>
	</div>
	<template #footer>
		<div class="_dialogActions">
			<MkButton :disabled="locked" @click="close">{{ i18n.ts.cancel }}</MkButton>
			<MkButton primary :class="$style.submitButton" :disabled="!canSubmit" :wait="sending" @click="send">{{ sending ? i18n.ts.processing : i18n.ts._abuseReport.submit }}</MkButton>
		</div>
	</template>
</MkModalWindow>
</template>

<script setup lang="ts">
import { computed, ref, useId, useTemplateRef } from 'vue';
import { CONTENT_LIMITS } from 'misskey-js';
import type * as Misskey from 'misskey-js';
import MkModalWindow from '@/components/MkModalWindow.vue';
import MkButton from '@/components/MkButton.vue';
import * as os from '@/os.js';
import { i18n } from '@/i18n.js';
import { ABUSE_REPORT_ICON } from '@/utility/abuse-report.js';

const props = defineProps<{
	user: Misskey.entities.UserLite;
	context?: { label: string; text?: string | null; url: string; sourceUrl?: string };
	initialComment?: string;
	reportTarget: { reportType: 'user' } | { reportType: 'note' | 'chat' | 'page' | 'article' | 'article_comment' | 'gallery' | 'play'; targetId: string };
}>();

const emit = defineEmits<{
	(ev: 'closed'): void;
}>();

const uiWindow = useTemplateRef('uiWindow');
const titleId = useId();
const detailId = useId();
const reason = ref<(typeof reasons)[number] | null>(null);
const detail = ref(props.initialComment ?? '');
const detailLength = computed(() => Array.from(detail.value).length);
const sending = ref(false);
const submitted = ref(false);
const locked = computed(() => sending.value || submitted.value);
const canSubmit = computed(() => !locked.value && reason.value != null && detailLength.value <= CONTENT_LIMITS.abuseReportComment && (reason.value !== 'other' || detail.value.trim().length > 0));
let submission: { payload: string; requestId: string } | null = null;
const reasons = [
	'spam',
	'harassment',
	'sexualContent',
	'other',
] as const;
const reasonIcons: Record<(typeof reasons)[number], string> = {
	spam: 'ti ti-mail-off',
	harassment: 'ti ti-message-off',
	sexualContent: 'ti ti-eye-off',
	other: 'ti ti-dots',
};

function close() {
	if (!locked.value) uiWindow.value?.close();
}

function toggleReason(option: (typeof reasons)[number]) {
	if (locked.value) return;
	reason.value = reason.value === option ? null : option;
}

async function send() {
	if (!canSubmit.value || reason.value == null) return;

	const payload = {
		userId: props.user.id,
		reason: reason.value,
		comment: detail.value.trim(),
		...props.reportTarget,
	};
	const serializedPayload = JSON.stringify(payload);
	if (submission?.payload !== serializedPayload) submission = { payload: serializedPayload, requestId: window.crypto.randomUUID() };
	sending.value = true;
	try {
		await os.apiWithDialog('users/report-abuse', { ...payload, requestId: submission.requestId }, undefined);
	} catch {
		return;
	} finally {
		sending.value = false;
	}
	submitted.value = true;
	os.toast(i18n.ts.abuseReported, 'success');
	uiWindow.value?.close();
}
</script>

<style lang="scss" module>
@use '../styles/input.scss' as input;

.body {
	display: flex;
	flex-direction: column;
	gap: 11px;
	padding: 12px 16px 4px;
}

// 把举报对象和存证说明收进一张摘要卡，避免顶部信息散落。
.summary {
	position: relative;
	overflow: clip;
	display: grid;
	grid-template-columns: auto minmax(0, 1fr);
	gap: 7px 10px;
	min-width: 0;
	padding: 10px 11px;
	border: 1px solid color-mix(in srgb, var(--MI_THEME-fg) 8%, transparent);
	border-radius: max(11px, var(--MI-radius));
	background: color-mix(in srgb, var(--MI_THEME-fg) 3.5%, var(--MI_THEME-panel));
}

.summaryLead {
	display: grid;
	place-items: center;
	align-self: start;
	width: 32px;
	height: 32px;
	border-radius: 9px;
	background: color-mix(in srgb, var(--MI_THEME-error) 14%, var(--MI_THEME-panel));
	color: var(--MI_THEME-error);
	font-size: 16px;
}

.summaryBody {
	display: flex;
	flex-direction: column;
	gap: 3px;
	min-width: 0;
}

.target {
	display: flex;
	flex-wrap: wrap;
	align-items: baseline;
	gap: 6px;
	min-width: 0;
	overflow-wrap: anywhere;
}

.targetName {
	line-height: 1.4;
}

.targetAcct {
	font-size: .92rem;
	line-height: 1.4;
	color: var(--MI_THEME-fgTransparentWeak);
}

.hint {
	grid-column: 1 / -1;
	margin: 0;
	padding-top: 6px;
	border-top: 1px solid color-mix(in srgb, var(--MI_THEME-fg) 7%, transparent);
	font-size: .857rem;
	line-height: 1.45;
	color: var(--MI_THEME-fgTransparentWeak);
}

.contextText {
	display: -webkit-box;
	-webkit-box-orient: vertical;
	-webkit-line-clamp: 1;
	overflow: hidden;
	font-size: 1em;
	line-height: 1.4;
	white-space: pre-wrap;
	overflow-wrap: anywhere;
}

.contextLinks {
	display: flex;
	flex-direction: column;
	gap: 1px;
	min-width: 0;
}

.contextLink {
	font-size: .9rem;
	line-height: 1.4;
	overflow-wrap: anywhere;
}

.section {
	display: flex;
	flex-direction: column;
	gap: 6px;
	min-width: 0;
}

.heading {
	margin: 0;
	color: var(--MI_THEME-fg);
	font-size: .95rem;
	font-weight: 700;
	line-height: 1.4;
}

.reasons {
	display: grid;
	grid-template-columns: repeat(2, minmax(0, 1fr));
	gap: 6px;
	min-width: 0;
	margin: 0;
	padding: 0;
}

.reason {
	--reason-tone: var(--MI_THEME-accent);
	position: relative;
	display: flex;
	align-items: center;
	justify-content: flex-start;
	gap: 8px;
	min-width: 0;
	min-height: 40px;
	box-sizing: border-box;
	padding: 6px 9px;
	border: 1px solid color-mix(in srgb, var(--reason-tone) 18%, var(--MI_THEME-inputBorder));
	border-radius: max(10px, var(--MI-radius));
	background: color-mix(in srgb, var(--reason-tone) 4%, var(--MI_THEME-panel));
	color: var(--MI_THEME-fg);
	font-size: .93rem;
	font-weight: 500;
	line-height: 1.35;
	text-align: left;
	cursor: pointer;
	transition: background-color .16s ease, border-color .16s ease, color .16s ease, box-shadow .16s ease, transform .16s ease;

	@media (prefers-reduced-motion: reduce) {
		transition: none;
	}

	&:enabled:hover {
		border-color: color-mix(in srgb, var(--reason-tone) 46%, transparent);
		background: color-mix(in srgb, var(--reason-tone) 8%, var(--MI_THEME-panel));
		box-shadow: 0 3px 10px color-mix(in srgb, var(--reason-tone) 12%, transparent);
		transform: translateY(-1px);
	}

	&:focus-visible {
		outline: 2px solid var(--MI_THEME-focus);
		outline-offset: 2px;
	}

	&:disabled {
		cursor: default;
		opacity: 0.6;
	}
}

.reasonSelected {
	border-color: var(--reason-tone);
	color: color-mix(in srgb, var(--reason-tone) 86%, var(--MI_THEME-fg));
	font-weight: 600;
	box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--reason-tone) 24%, transparent);

	&, &:enabled:hover {
		border-color: var(--reason-tone);
		background: color-mix(in srgb, var(--reason-tone) 11%, var(--MI_THEME-panel));
		transform: none;

		> .reasonIcon {
			border-color: transparent;
			background: var(--reason-tone);
			color: var(--MI_THEME-fgOnAccent);
			box-shadow: none;
		}
	}
}

.reasonIcon {
	flex: none;
	display: grid;
	place-items: center;
	width: 26px;
	height: 26px;
	border: 1px solid color-mix(in srgb, var(--reason-tone) 22%, transparent);
	border-radius: 8px;
	background: color-mix(in srgb, var(--reason-tone) 13%, var(--MI_THEME-panel));
	color: var(--reason-tone);
	font-size: 14px;
	transition: background-color .16s ease, border-color .16s ease, color .16s ease, box-shadow .16s ease;
}

.reasonText {
	flex: 1;
	min-width: 0;
	overflow-wrap: anywhere;
}

.submitButton {
	box-shadow: 0 4px 14px color-mix(in srgb, var(--MI_THEME-accent) 26%, transparent);
}

.detailField {
	position: relative;
}

.detail {
	@include input.field;
	display: block;
	width: 100%;
	box-sizing: border-box;
	min-height: 68px;
	padding: 8px 10px 22px;
	border-radius: max(10px, var(--MI-radius));
	font: inherit;
	color: var(--MI_THEME-fg);
	resize: none;
	transition: border-color .16s ease, box-shadow .16s ease;

	&:focus {
		border-color: var(--MI_THEME-accent);
		box-shadow: 0 0 0 3px color-mix(in srgb, var(--MI_THEME-accent) 14%, transparent);
	}
}
@media (max-width: 420px) {
	.summary {
		gap: 6px 8px;
		padding: 8px 10px;
	}

	.summaryLead {
		width: 28px;
		height: 28px;
		font-size: 14px;
	}

	.reasons {
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: 6px;
	}
	.reason {
		gap: 6px;
		padding: 6px 7px;
	}
}

</style>

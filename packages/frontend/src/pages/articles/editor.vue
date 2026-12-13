<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<PageWithHeader hideHeader contentCard fillHeight :class="[$style.shell, { [$style.mobile]: mobileLayout }]">
	<div :class="$style.root" :aria-busy="loading || saving || uploading > 0" @focusout="scheduleBlurSave" @compositionstart="startComposition" @compositionend="endComposition">
		<header :class="$style.header">
			<div :class="$style.titleField">
				<input v-model="title" data-testid="article-editor-title" :class="$style.title" :disabled="!ready || saving || !editorActive" :aria-label="i18n.ts._article.title" :aria-invalid="titleLength > CONTENT_LIMITS.articleTitle" :placeholder="`${i18n.ts._article.title}…`">
				<span v-if="titleLength > CONTENT_LIMITS.articleTitle" :class="$style.titleLimitExceeded">{{ titleLength }}/{{ CONTENT_LIMITS.articleTitle }}</span>
			</div>
			<Teleport defer :to="`#${editorId}-actions`" :disabled="!mobileLayout">
				<div :class="$style.headerActions">
					<span :class="[$style.draftStatus, { [$style.failed]: draftStatus === 'failed' }]" :title="i18n.ts._article.draftStrategy">
						{{ draftStatusText }}
					</span>
					<button type="button" class="_button" :class="$style.cloudSaveButton" :disabled="!canOpenSettings || !withinCloudContentLimits || !hasArticleDraftContent(snapshot())" @click="saveCloudDraft()">{{ cloudSaving ? i18n.ts._article.cloudDraftSaving : i18n.ts._article.saveDraft }}</button>
					<button ref="publishButton" type="button" class="_button _buttonPrimary" :class="$style.publishButton" :disabled="!canOpenSettings" aria-haspopup="dialog" :aria-expanded="settingsVisible" @click="openPublishSettings">
						{{ articleId ? i18n.ts.save : i18n.ts.publish }}
					</button>
					<button ref="avatarButton" type="button" class="_button" :class="$style.avatarButton" :disabled="!canManageDrafts()" :aria-label="i18n.ts._article.menu" aria-haspopup="menu" @click="openArticleMenu"><MkAvatar :user="account" :class="$style.avatar"/></button>
				</div>
			</Teleport>
		</header>
		<p v-if="draftStatus === 'failed'" :class="$style.saveError" role="alert">{{ i18n.ts._article.draftSaveFailed }} <button type="button" class="_textButton" @click="flushDraft">{{ i18n.ts.retry }}</button></p>
		<p v-if="cloudError" :class="$style.saveError" role="alert">{{ cloudError }} <button type="button" class="_textButton" :disabled="cloudSaving" @click="saveCloudDraft(cloudConflict)">{{ cloudConflict ? i18n.ts._article.saveDraftCopy : i18n.ts.retry }}</button></p>
		<template v-if="ready && !loading">
			<MdEditor
				:id="editorId"
				ref="markdownEditor"
				v-model="markdown"
				:class="$style.editor"
				:theme="store.r.darkMode.value ? 'dark' : 'light'"
				:language="lang.startsWith('zh') ? 'zh-CN' : 'en-US'"
				:disabled="saving || !editorActive"
				:sanitize="sanitizeMarkdown"
				:toolbars="toolbars"
				:customIcon="articleEditorIcons"
				:footers="footers"
				:scrollAuto="true"
				:preview="wideEditor"
				:placeholder="i18n.ts._article.bodyPlaceholder"
				:aria-label="i18n.ts._article.article"
				noHighlight noKatex noMermaid noEcharts noPrettier
				@onSave="saveCloudDraft()"
				@onUploadImg="uploadImages"
				@onError="os.toast(i18n.ts.somethingHappened, 'error')"
			>
				<template #defFooters>
					<span class="md-editor-footer-item">{{ i18n.tsx._article.readingTime({ minutes: readingMinutes }) }}</span>
					<span class="md-editor-footer-item" :class="{ [$style.bodyLimitExceeded]: markdownLength > CONTENT_LIMITS.articleText }">{{ markdownLength }}/{{ CONTENT_LIMITS.articleText }}</span>
				</template>
			</MdEditor>
		</template>
		<MkButton v-else-if="!loading" @click="init()">{{ i18n.ts.retry }}</MkButton>
		<footer :id="`${editorId}-actions`" :class="$style.mobileActions"></footer>
	</div>
	<Teleport to="#misskey-popups" defer>
		<DraftsDialog v-if="draftsVisible" ref="draftsDialog" :drafts="drafts" :cloudDrafts="cloudDrafts" :cloudLoading="cloudLoading" :cloudFailed="cloudListFailed" :currentKey="workingRaw ? workingKey : sourceDraft?.key" :busy="draftBusy" @closed="closeDrafts" @restore="restoreSelectedDraft" @delete="deleteDraft" @create="newDraft" @restoreCloud="restoreCloudDraft" @deleteCloud="deleteCloudDraft" @reloadCloud="loadCloudDrafts"/>
		<MkModal v-if="settingsVisible" ref="publishModal" v-slot="{ maxHeight, type }" :anchorElement="publishButton" :returnFocusTo="publishButton" align="right" transparentBg :closeOnBackdrop="!saving" @click="closePublishSettings" @esc="closePublishSettings" @opened="focusPublishSettings" @closed="settingsVisible = false">
			<section ref="settingsPanel" :class="[$style.settings, { [$style.settingsDrawer]: type === 'drawer' }]" :style="{ maxHeight: `${maxHeight}px` }" role="dialog" aria-modal="true" :aria-label="articleId ? i18n.ts._article.edit : i18n.ts._article.publish" :aria-busy="saving" @focusout="scheduleBlurSave" @compositionstart="startComposition" @compositionend="endComposition">
				<header :class="$style.settingsHeader">
					<h2>{{ articleId ? i18n.ts._article.edit : i18n.ts._article.publish }}</h2>
					<MkCloseButton :class="$style.closeButton" :disabled="saving" @click="closePublishSettings"/>
				</header>
				<div :class="$style.settingsBody">
					<div :class="$style.field">
						<label :for="`${editorId}-category`" :class="$style.fieldLabel">{{ i18n.ts._article.category }}</label>
						<CategoryPicker :id="`${editorId}-category`" v-model="articleCategoryId" :disabled="!ready || saving || !editorActive"/>
					</div>
					<div :class="$style.field">
						<label :for="`${editorId}-tags`" :class="$style.fieldLabel">{{ i18n.ts._article.tags }}</label>
						<TagSelect :id="`${editorId}-tags`" v-model="articleTags" :disabled="!ready || saving || !editorActive"/>
					</div>
					<div :class="$style.field">
						<span :id="`${editorId}-comments`" :class="$style.fieldLabel">{{ i18n.ts._commentPolicy.title }}</span>
						<MkButton small :aria-describedby="`${editorId}-comments`" :disabled="!canOpenSettings" @click="editCommentRules"><i class="ti ti-message-circle" aria-hidden="true"></i> {{ commentPolicyLabel(commentRules) }} <i class="ti ti-chevron-down" aria-hidden="true"></i></MkButton>
					</div>
					<div :class="$style.field">
						<span :class="$style.fieldLabel">{{ i18n.ts._article.cover }}</span>
						<div :class="$style.coverRow">
							<div :class="$style.coverPreview">
								<MkImgWithBlurhash v-if="coverPreview" :src="coverPreview.src" :hash="coverPreview.hash" :width="192" :height="128" :alt="i18n.ts._article.cover" :class="$style.cover"/>
								<span v-else :class="$style.coverPlaceholder" aria-hidden="true"><i class="ti ti-photo"></i></span>
							</div>
							<div :class="$style.coverControls">
								<div :class="$style.coverActions" role="group" :aria-label="i18n.ts._article.cover">
									<MkButton small :class="$style.coverAction" :disabled="!canOpenSettings" @click="chooseCover"><i class="ti ti-upload" aria-hidden="true"></i>{{ cover ? i18n.ts._article.replaceCover : i18n.ts._article.chooseCover }}</MkButton>
									<MkButton small :class="$style.coverAction" :disabled="!canOpenSettings" @click="generateDefaultCover"><i class="ti ti-calendar" aria-hidden="true"></i>{{ i18n.ts._article.generateDefaultCover }}</MkButton>
									<MkButton v-if="cover" small danger :class="$style.coverAction" :disabled="!canOpenSettings" @click="removeCover"><i class="ti ti-x" aria-hidden="true"></i>{{ i18n.ts.remove }}</MkButton>
								</div>
								<p :class="$style.coverHint">{{ i18n.ts._article.defaultCoverHint }}</p>
							</div>
						</div>
					</div>
					<label :class="$style.field">
						<span :class="$style.fieldLabel">{{ i18n.ts._article.summary }}</span>
						<span :class="$style.summaryField">
							<textarea v-model="summary" :class="$style.summary" :disabled="!ready || saving || !editorActive" :aria-label="i18n.ts._article.summary" :aria-invalid="summaryLength > CONTENT_LIMITS.articleSummary" :placeholder="i18n.ts._article.summary" rows="4"></textarea>
							<span class="_inputCounter" :class="{ _inputCounterOver: summaryLength > CONTENT_LIMITS.articleSummary }">{{ summaryLength }}/{{ CONTENT_LIMITS.articleSummary }}</span>
						</span>
					</label>
					<div v-if="!articleId" :class="$style.tippingField">
						<MkSwitch v-model="enableTipping" :disabled="!canOpenSettings || tippingSaving" @update:modelValue="saveTipping">
							<template #label>{{ i18n.ts._myCenter.enableTipping }}</template>
							<template #caption>{{ i18n.ts._myCenter.enableTippingDescription }}</template>
						</MkSwitch>
					</div>
				</div>
				<footer :class="$style.settingsFooter">
					<MkButton :disabled="saving" @click="closePublishSettings">{{ i18n.ts.cancel }}</MkButton>
					<MkButton primary :disabled="!canPublish" :wait="saving" @click="save">{{ articleId ? i18n.ts.save : i18n.ts.publish }}</MkButton>
				</footer>
			</section>
		</MkModal>
	</Teleport>
</PageWithHeader>
</template>

<script lang="ts" setup>
import { computed, h, inject, markRaw, onActivated, onBeforeUnmount, onDeactivated, onMounted, ref, useId, useTemplateRef, watch } from 'vue';
import { MdEditor } from 'md-editor-v3';
import type { CustomIcon, ExposeParam, Footers, ToolbarNames, UploadImgCallBack } from 'md-editor-v3';
import type { Ref } from 'vue';
import 'md-editor-v3/lib/style.css';
import { CONTENT_LIMITS } from 'misskey-js';
import type { entities } from 'misskey-js';
import { lang } from '@@/js/config.js';
import MkModal from '@/components/MkModal.vue';
import MkButton from '@/components/MkButton.vue';
import MkCloseButton from '@/components/MkCloseButton.vue';
import MkImgWithBlurhash from '@/components/MkImgWithBlurhash.vue';
import MkSwitch from '@/components/MkSwitch.vue';
import DraftsDialog from '@/pages/articles/drafts-dialog.vue';
import CategoryPicker from '@/pages/articles/category-picker.vue';
import TagSelect from '@/pages/articles/tag-select.vue';
import { DI } from '@/di.js';
import { activeComposerDrafts, createArticleDraftKey, hasArticleDraftContent, listArticleDrafts, removeArticleDraft, writeArticleDraft } from '@/utility/article-drafts.js';
import type { ArticleDraft, StoredArticleDraft } from '@/utility/article-drafts.js';
import { ensureSignin } from '@/i.js';
import { i18n } from '@/i18n.js';
import { fetchInstance } from '@/instance.js';
import { store } from '@/store.js';
import { definePage } from '@/page.js';
import { useRouter } from '@/router.js';
import { genId } from '@/utility/id.js';
import { misskeyApi } from '@/utility/misskey-api.js';
import { selectFile, uploadFile } from '@/utility/drive.js';
import { articleBody, isArticle, rememberPublishedArticle } from '@/utility/article.js';
import { createArticleCoverFile, generateArticleCover } from '@/utility/article-cover.js';
import { sanitizeMarkdown } from '@/utility/markdown.js';
import { isAccountSessionErrorHandled } from '@/utility/account-session-error.js';
import { createDraftSession } from '@/utility/draft-session.js';
import { commentSettings } from '@/types/comments.js';
import { chooseCommentPolicy, commentPolicyLabel } from '@/utility/comment-policy.js';
import * as os from '@/os.js';

const props = defineProps<{ articleId?: string; draftKey?: string; cloudDraftId?: string }>();
const account = ensureSignin();
let draftSession = createDraftSession(account.id);
const router = useRouter();
const pageActive = inject(DI.pageActive, ref(true));
const activated = ref(true);
const editorActive = computed(() => activated.value && pageActive.value);
const mobileLayout = inject<Readonly<Ref<boolean>>>('mobileLayout', ref(window.innerWidth <= 500));
const title = ref('');
const summary = ref('');
const articleCategoryId = ref<string | null>(null);
const articleTags = ref<string[]>([]);
const commentRules = ref(commentSettings());
const markdown = ref('');
const titleLength = computed(() => Array.from(title.value).length);
const summaryLength = computed(() => Array.from(summary.value).length);
const markdownLength = computed(() => Array.from(markdown.value).length);
type ArticleText = Pick<ArticleDraft, 'title' | 'summary' | 'text' | 'articleTags'>;
const originalArticle = ref<ArticleText | null>(null);
const originalCloudDraft = ref<ArticleText | null>(null);
const withinContentLimits = computed(() => isWithinContentLimits(originalArticle.value));
const withinCloudContentLimits = computed(() => isWithinContentLimits(originalCloudDraft.value ?? originalArticle.value));
const cover = ref<ArticleDraft['cover']>(null);
const coverPreview = computed(() => {
	const image = cover.value;
	if (!image) return null;
	return 'kind' in image ? { src: generateArticleCover(image), hash: null } : { src: image.thumbnailUrl || image.url, hash: image.blurhash };
});
const name = ref(`article-${genId()}`);
let abortCoverUpload: (() => void) | undefined;
let coverRequest = 0;
const loading = ref(true);
const ready = ref(false);
const saving = ref(false);
const uploading = ref(0);
const editorId = useId();
const markdownEditor = useTemplateRef<ExposeParam>('markdownEditor');
const publishButton = useTemplateRef('publishButton');
const publishModal = useTemplateRef('publishModal');
const settingsPanel = useTemplateRef('settingsPanel');
const settingsVisible = ref(false);
const enableTipping = ref(account.enableTipping ?? true);
const tippingSaving = ref(false);
const editorMedia = window.matchMedia('(min-width: 700px)');
const wideEditor = ref(editorMedia.matches);
// 超限旧稿也需要打开设置，才能修正摘要等隐藏字段。
const canOpenSettings = computed(() => editorActive.value && ready.value && !saving.value && !cloudSaving.value && !cloudDeleting.value && !draftBusy.value && uploading.value === 0);
const canPublish = computed(() => canOpenSettings.value && !tippingSaving.value && !!title.value.trim() && !!markdown.value.trim() && withinContentLimits.value);

async function saveTipping(value: boolean) {
	if (tippingSaving.value) return;
	tippingSaving.value = true;
	try {
		const user = await misskeyApi('i/update', { enableTipping: value }, account.token);
		const confirmed = user.enableTipping ?? value;
		account.enableTipping = confirmed;
		enableTipping.value = confirmed;
	} catch {
		enableTipping.value = !value;
		os.toast(i18n.ts.somethingHappened, 'error');
	} finally {
		tippingSaving.value = false;
	}
}

const toolbars = computed<ToolbarNames[]>(() => ['bold', 'italic', 'strikeThrough', 'title', 'quote', 'unorderedList', 'orderedList', 'task', 'codeRow', 'code', 'link', 'image', 'table', 'revoke', 'next', 'save', ...(!mobileLayout.value ? ['pageFullscreen' as const] : []), 'preview', 'catalog']);
const articleEditorIcons = {
	image: { component: h('i', { class: 'ti ti-upload', 'aria-hidden': 'true' }) },
	upload: { component: h('i', { class: 'ti ti-upload', 'aria-hidden': 'true' }) },
	link: { component: h('i', { class: 'ti ti-link', 'aria-hidden': 'true' }) },
	save: { component: h('i', { class: 'ti ti-cloud-upload', 'aria-hidden': 'true' }) },
} satisfies CustomIcon;
const footers: Footers[] = [0, 'scrollSwitch', '=', 1];
const readingMinutes = computed(() => Math.ceil(markdown.value.replace(/\s/gu, '').length / 400));
let disposed = false;
let editorGeneration = 0;
let contentVersion = 0;
let initRequest = 0;
let draftRequest = 0;
let cloudListRequest = 0;
let initializingDraft: StoredArticleDraft | undefined;
let saved = false;
let saveTimer: number | undefined;
let composing = false;
let imageUpload: AbortController | undefined;
let cleanSnapshot = '';
let cloudSavedSnapshot: string | null = null;
let cloudSavedId: string | null = null;
const workingKey = ref(createArticleDraftKey(account.id, props.articleId));
const workingRaw = ref<string | null>(null);
const sourceDraft = ref<StoredArticleDraft | null>(null);
const drafts = ref<StoredArticleDraft[]>([]);
const draftsVisible = ref(false);
const draftBusy = ref(false);
const draftsDialog = useTemplateRef('draftsDialog');
const avatarButton = useTemplateRef('avatarButton');
const cloudId = ref<string | null>(null);
const cloudRevision = ref(0);
const cloudSaving = ref(false);
const cloudDeleting = ref(false);
const cloudError = ref('');
const cloudConflict = ref(false);
const cloudDrafts = ref<entities.ArticlesDraftsShowResponse[] | null>(null);
const cloudLoading = ref(false);
const cloudListFailed = ref(false);
const draftStatus = ref<'idle' | 'pending' | 'saved' | 'failed'>('idle');
const countdown = ref(0);
const draftStatusText = computed(() => draftStatus.value === 'failed' ? i18n.ts._article.draftPending
	: countdown.value ? i18n.tsx._article.draftCountdown({ seconds: countdown.value })
		: draftStatus.value === 'saved' ? i18n.ts._article.draftSaved
			: draftStatus.value === 'pending' ? i18n.ts._article.draftPending : '');

function canManageDrafts() { return !disposed && canOpenSettings.value; }

function editorContext() { return { generation: editorGeneration, key: workingKey.value }; }

function isCurrentEditor(context: ReturnType<typeof editorContext>) {
	return !disposed && editorActive.value && context.generation === editorGeneration && context.key === workingKey.value;
}

function isWithinContentLimits(original: ArticleText | null) {
	return (titleLength.value <= CONTENT_LIMITS.articleTitle || title.value === original?.title)
		&& (summaryLength.value <= CONTENT_LIMITS.articleSummary || summary.value === original?.summary)
		&& (markdownLength.value <= CONTENT_LIMITS.articleText || markdown.value === original?.text)
		&& articleTags.value.every(tag => Array.from(tag).length <= CONTENT_LIMITS.articleTag || original?.articleTags?.includes(tag));
}

function snapshot() {
	return { title: title.value, summary: summary.value, text: markdown.value, name: name.value, articleCategoryId: articleCategoryId.value, articleTags: articleTags.value, cover: cover.value, ...commentRules.value };
}

async function editCommentRules() {
	if (!canOpenSettings.value) return;
	const context = editorContext();
	const choice = await chooseCommentPolicy(commentRules.value);
	if (choice && isCurrentEditor(context) && canOpenSettings.value) commentRules.value = choice;
}

function clearSaveTimer() {
	window.clearTimeout(saveTimer);
	countdown.value = 0;
}

function refreshDrafts(showError = false) {
	try { drafts.value = listArticleDrafts(account.id); return true; } catch {
		if (showError) os.toast(i18n.ts._article.draftReadFailed, 'error');
		return false;
	}
}

function forgetSource() {
	if (!sourceDraft.value) return;
	// 另一窗口仍在编辑时保留原稿，不能替它删除草稿。
	if (sourceDraft.value.draft.sessionId && sourceDraft.value.draft.sessionId !== draftSession.id) return;
	removeArticleDraft(sourceDraft.value.key, sourceDraft.value.raw);
	activeComposerDrafts.delete(sourceDraft.value.key);
	sourceDraft.value = null;
}

function flushDraft(): boolean {
	clearSaveTimer();
	if (!ready.value || saved || disposed) return true;
	const content = snapshot();
	const serialized = draftSnapshot();
	if (serialized === cleanSnapshot) return draftStatus.value !== 'failed';
	try {
		if (!hasArticleDraftContent(content)) {
			if (workingRaw.value) removeArticleDraft(workingKey.value, workingRaw.value);
			forgetSource();
			workingRaw.value = null;
			draftSession.release();
			draftStatus.value = 'idle';
		} else {
			// 每个编辑器独立写入；外部改动过的记录也保留，避免覆盖。
			if (workingRaw.value && localStorage.getItem(workingKey.value) !== workingRaw.value) {
				activeComposerDrafts.delete(workingKey.value);
				workingKey.value = createArticleDraftKey(account.id, props.articleId);
			}
			const draft: ArticleDraft = { version: 1, ...content, sessionId: draftSession.id, updatedAt: new Date().toISOString(), ...(props.articleId ? { articleId: props.articleId } : {}), ...(cloudId.value ? { cloudId: cloudId.value, cloudRevision: cloudRevision.value } : {}) };
			workingRaw.value = writeArticleDraft(account.id, workingKey.value, draft);
			activeComposerDrafts.add(workingKey.value);
			draftSession.markPersisted();
			// 新副本落盘后才移除恢复来源，配额失败时原稿仍在。
			forgetSource();
			draftStatus.value = 'saved';
		}
		cleanSnapshot = serialized;
		refreshDrafts();
		return true;
	} catch {
		draftStatus.value = 'failed';
		return false;
	}
}

function scheduleSave(delay = 3000) {
	clearSaveTimer();
	if (!ready.value || saved || disposed || composing) return;
	if (draftSnapshot() === cleanSnapshot) { draftStatus.value = workingRaw.value || sourceDraft.value ? 'saved' : 'idle'; return; }
	if (draftStatus.value !== 'failed') draftStatus.value = 'pending';
	countdown.value = delay / 1000;
	saveTimer = window.setTimeout(function tick() {
		countdown.value--;
		if (countdown.value <= 0) flushDraft();
		else saveTimer = window.setTimeout(tick, 1000);
	}, 1000);
}

function scheduleBlurSave(event: FocusEvent) {
	if (event.target instanceof HTMLElement && event.target.matches('input, textarea, [contenteditable="true"]')) scheduleSave(1000);
}

function startComposition() { composing = true; clearSaveTimer(); }

function endComposition() { composing = false; scheduleSave(); }

watch([title, summary, markdown, cover, articleCategoryId, commentRules, () => [...articleTags.value]], () => { contentVersion++; scheduleSave(); }, { flush: 'sync' });

function openArticleMenu(event: MouseEvent) {
	if (!canManageDrafts()) return;
	os.popupMenu([
		{ type: 'link', text: i18n.ts.home, icon: 'ti ti-home', to: '/' },
		{ text: i18n.ts._article.drafts, icon: 'ti ti-cloud', action: () => { if (canManageDrafts()) openDrafts(); } },
		{ text: i18n.ts._article.newArticle, icon: 'ti ti-pencil-plus', action: () => { if (canManageDrafts()) newDraft(); } },
	], event.currentTarget);
}

function openDrafts() {
	flushDraft();
	if (!refreshDrafts(true)) return;
	draftsVisible.value = true;
	void loadCloudDrafts();
}

function closeDrafts() {
	draftsVisible.value = false;
	if (editorActive.value) {
		avatarButton.value?.focus({ preventScroll: true });
	}
}

function draftSnapshot() {
	return JSON.stringify({ ...snapshot(), cloudId: cloudId.value, cloudRevision: cloudRevision.value });
}

function preserveDraft() {
	return flushDraft() || (cloudRevision.value > 0 && cloudId.value === cloudSavedId && cloudSavedSnapshot === JSON.stringify(snapshot()));
}

async function saveCloudDraft(asCopy = false) {
	if (!canOpenSettings.value) return;
	if (!isWithinContentLimits(asCopy ? originalArticle.value : originalCloudDraft.value ?? originalArticle.value)) {
		os.toast(i18n.ts._article.invalidArticle, 'error');
		return;
	}
	if (!hasArticleDraftContent(snapshot())) return;
	if (asCopy || !cloudId.value) { cloudId.value = genId(); cloudRevision.value = 0; originalCloudDraft.value = null; }
	flushDraft();
	cloudSaving.value = true;
	cloudError.value = '';
	cloudConflict.value = false;
	const requestedDraft = snapshot();
	const requestedContent = JSON.stringify(requestedDraft);
	const { cover: requestedCover, ...cloudContent } = requestedDraft;
	const localCover = requestedCover != null && 'kind' in requestedCover;
	try {
		const result = await misskeyApi('articles/drafts/save', { draftId: cloudId.value, expectedRevision: cloudRevision.value, ...cloudContent, coverId: requestedCover && !('kind' in requestedCover) ? requestedCover.id : null, articleId: props.articleId ?? null });
		cloudRevision.value = result.revision;
		originalCloudDraft.value = requestedDraft;
		// 本地生成封面没有上传，云端正文不能作为整份本地草稿的备份。
		cloudSavedSnapshot = JSON.stringify({ ...requestedDraft, cover: localCover ? null : requestedCover });
		cloudSavedId = cloudId.value;
		flushDraft();
		if (!disposed) os.toast(requestedContent === JSON.stringify(snapshot()) ? localCover ? i18n.ts._article.cloudDraftCoverLocal : i18n.ts._article.cloudDraftSaved : i18n.ts._article.cloudDraftPreviousSaved, 'success');
	} catch (error) {
		cloudConflict.value = (error as { code?: string }).code === 'DRAFT_CONFLICT';
		const invalidTags = (error as { code?: string }).code === 'INVALID_ARTICLE_TAGS';
		cloudError.value = invalidTags ? i18n.ts._article.tagsUnavailable : cloudConflict.value ? i18n.ts._article.cloudDraftConflict : i18n.ts._article.cloudDraftFailed;
		if (invalidTags && !disposed && editorActive.value) settingsVisible.value = true;
	} finally { cloudSaving.value = false; }
}

async function loadCloudDrafts() {
	if (disposed || !editorActive.value || cloudLoading.value) return;
	const context = editorContext();
	const request = ++cloudListRequest;
	cloudLoading.value = true;
	try {
		const first = await misskeyApi('articles/drafts/list', { limit: 50 });
		if (!isCurrentEditor(context) || request !== cloudListRequest) return;
		const listed = first.length === 50 ? [...first, ...await misskeyApi('articles/drafts/list', { limit: 50, untilId: first[first.length - 1].id })] : first;
		if (isCurrentEditor(context) && request === cloudListRequest) {
			cloudDrafts.value = listed;
			cloudListFailed.value = false;
		}
	} catch {
		if (isCurrentEditor(context) && request === cloudListRequest) {
			cloudListFailed.value = true;
			if (cloudDrafts.value !== null) os.toast(i18n.ts._article.cloudDraftsFailed, 'error');
		}
	} finally { if (request === cloudListRequest) cloudLoading.value = false; }
}

function cloudEntry(draft: entities.ArticlesDraftsShowResponse): StoredArticleDraft {
	return { key: '', raw: '', draft: { version: 1, title: draft.title, summary: draft.summary, text: draft.text, name: draft.name, articleCategoryId: draft.articleCategoryId, articleTags: draft.articleTags, cover: draft.cover, updatedAt: draft.updatedAt, ...(draft.commentPolicy ? commentSettings(draft) : {}), ...(draft.articleId ? { articleId: draft.articleId } : {}), cloudId: draft.id, cloudRevision: draft.revision } };
}

async function restoreCloudDraft(draft: entities.ArticlesDraftsShowResponse) {
	if (!canManageDrafts() || !preserveDraft()) return;
	const context = editorContext();
	const version = contentVersion;
	if ((draft.articleId ?? undefined) !== props.articleId) {
		draftsDialog.value?.close();
		router.pushByPath(`${draft.articleId ? `/articles/edit/${encodeURIComponent(draft.articleId)}` : '/articles/new'}?cloudDraft=${encodeURIComponent(draft.id)}`);
		return;
	}
	const request = ++draftRequest;
	draftBusy.value = true;
	try {
		const latest = await misskeyApi('articles/drafts/show', { draftId: draft.id });
		// 等待期间的输入和离开再返回都使这次恢复失效。
		if (!isCurrentEditor(context) || request !== draftRequest || version !== contentVersion || !preserveDraft()) return;
		if ((latest.articleId ?? undefined) !== props.articleId) throw new Error('Article draft does not match this editor');
		resetDraft();
		const restoredContext = editorContext();
		await init(cloudEntry(latest));
		if (isCurrentEditor(restoredContext) && request === draftRequest) draftsDialog.value?.close();
	} catch {
		if (isCurrentEditor(context) && request === draftRequest) os.toast(i18n.ts._article.cloudDraftsFailed, 'error');
	} finally { if (request === draftRequest) draftBusy.value = false; }
}

async function deleteCloudDraft(draft: entities.ArticlesDraftsShowResponse) {
	if (!canManageDrafts()) return;
	const context = editorContext();
	const request = ++draftRequest;
	const { id, revision } = draft;
	const session = draftSession;
	let deletionSent = false;
	draftBusy.value = true;
	try {
		const { canceled } = await os.confirm({ type: 'warning', text: i18n.ts._article.cloudDraftDeleteConfirm });
		if (canceled || !isCurrentEditor(context) || request !== draftRequest) return;
		const linkedRevision = cloudId.value === id ? cloudRevision.value : null;
		cloudDeleting.value = true;
		deletionSent = true;
		await misskeyApi('articles/drafts/delete', { draftId: id, expectedRevision: revision });
		cloudDeleting.value = false;
		deletionSent = false;
		// 已确认的删除要落到原会话，但不能清除后来恢复或保存的云稿关联。
		if (!disposed && draftSession === session && linkedRevision !== null && cloudId.value === id && cloudRevision.value === linkedRevision) {
			cloudId.value = null; cloudRevision.value = 0; originalCloudDraft.value = null; flushDraft();
		}
		if (isCurrentEditor(context) && request === draftRequest) await loadCloudDrafts();
	} catch (error) {
		if (isCurrentEditor(context) && request === draftRequest) os.toast((error as { code?: string }).code === 'DRAFT_CONFLICT' ? i18n.ts._article.cloudDraftConflict : i18n.ts.somethingHappened, 'error');
	} finally {
		if (deletionSent) cloudDeleting.value = false;
		if (request === draftRequest) draftBusy.value = false;
	}
}

async function applyDraft(entry: StoredArticleDraft, isCurrent: () => boolean) {
	const session = draftSession;
	sourceDraft.value = entry.key ? entry : null;
	if (entry.key) activeComposerDrafts.add(entry.key);
	await session.restore(entry.draft.sessionId);
	if (!isCurrent() || draftSession !== session) return false;
	title.value = entry.draft.title;
	summary.value = entry.draft.summary;
	markdown.value = entry.draft.text;
	articleCategoryId.value = entry.draft.articleCategoryId;
	articleTags.value = entry.draft.articleTags ?? [];
	if (entry.draft.commentPolicy || !props.articleId) commentRules.value = commentSettings(entry.draft);
	cloudId.value = entry.draft.cloudId ?? null;
	cloudRevision.value = entry.draft.cloudRevision ?? 0;
	cover.value = entry.draft.cover;
	if (!props.articleId) name.value = entry.draft.name;
	cloudSavedSnapshot = entry.key ? null : JSON.stringify(snapshot());
	cloudSavedId = entry.key ? null : cloudId.value;
	originalCloudDraft.value = entry.key ? null : entry.draft;
	// 本地副本可能已经改过超限字段，只以服务端原值作为保留旧内容的依据。
	if (entry.key && cloudId.value && !isWithinContentLimits(null)) {
		try {
			const original = await misskeyApi('articles/drafts/show', { draftId: cloudId.value });
			if (!isCurrent() || draftSession !== session) return false;
			originalCloudDraft.value = original;
		} catch { /* 离线时仍允许恢复并修正本地草稿。 */ }
		if (!isCurrent() || draftSession !== session) return false;
	}
	session.markPersisted();
	draftStatus.value = 'saved';
	return true;
}

function resetDraft() {
	editorGeneration++;
	initRequest++;
	initializingDraft = undefined;
	cloudListRequest++;
	cloudLoading.value = false;
	clearSaveTimer();
	imageUpload?.abort();
	coverRequest++;
	abortCoverUpload?.();
	saving.value = false;
	activeComposerDrafts.delete(workingKey.value);
	if (sourceDraft.value) activeComposerDrafts.delete(sourceDraft.value.key);
	if (!workingRaw.value && !sourceDraft.value) draftSession.release();
	draftSession.dispose();
	draftSession = createDraftSession(account.id);
	workingKey.value = createArticleDraftKey(account.id, props.articleId);
	workingRaw.value = null;
	sourceDraft.value = null;
	draftStatus.value = 'idle';
	cloudId.value = null;
	cloudRevision.value = 0;
	cloudError.value = '';
	cloudConflict.value = false;
	cloudSavedSnapshot = null;
	cloudSavedId = null;
	originalArticle.value = null;
	originalCloudDraft.value = null;
	ready.value = false;
	title.value = '';
	summary.value = '';
	markdown.value = '';
	cover.value = null;
	articleCategoryId.value = null;
	articleTags.value = [];
	commentRules.value = commentSettings();
	name.value = `article-${genId()}`;
}

async function restoreSelectedDraft(entry: StoredArticleDraft) {
	if (!canManageDrafts() || !preserveDraft()) return;
	const request = ++draftRequest;
	try {
		if (localStorage.getItem(entry.key) !== entry.raw) { os.toast(i18n.ts._article.draftChanged, 'error'); refreshDrafts(); return; }
		if (entry.draft.articleId !== props.articleId) {
			draftsDialog.value?.close();
			router.pushByPath(`${entry.draft.articleId ? `/articles/edit/${encodeURIComponent(entry.draft.articleId)}` : '/articles/new'}?draft=${encodeURIComponent(entry.key)}`);
			return;
		}
		draftBusy.value = true;
		resetDraft();
		const context = editorContext();
		await init(entry);
		if (isCurrentEditor(context) && request === draftRequest) draftsDialog.value?.close();
	} catch {
		if (!disposed && editorActive.value && request === draftRequest) os.toast(i18n.ts._article.draftReadFailed, 'error');
	} finally { if (request === draftRequest) draftBusy.value = false; }
}

function newDraft() {
	if (!canManageDrafts() || !preserveDraft()) return;
	draftsDialog.value?.close();
	if (props.articleId) { router.pushByPath('/articles/new?draft=new'); return; }
	resetDraft();
	cleanSnapshot = draftSnapshot();
	ready.value = true;
}

async function deleteDraft(entry: StoredArticleDraft) {
	if (!canManageDrafts() || entry.key === workingKey.value || entry.key === sourceDraft.value?.key) return;
	const context = editorContext();
	const request = ++draftRequest;
	const { key, raw } = entry;
	draftBusy.value = true;
	try {
		const { canceled } = await os.confirm({ type: 'warning', text: i18n.ts._article.draftDeleteConfirm });
		if (canceled || !isCurrentEditor(context) || request !== draftRequest || key === workingKey.value || key === sourceDraft.value?.key) return;
		if (!removeArticleDraft(key, raw)) { os.toast(i18n.ts._article.draftChanged, 'error'); return; }
	} catch {
		if (isCurrentEditor(context) && request === draftRequest) os.toast(i18n.ts._article.draftSaveFailed, 'error');
	} finally {
		if (request === draftRequest) {
			draftBusy.value = false;
			if (isCurrentEditor(context)) refreshDrafts();
		}
	}
}

function openPublishSettings() {
	if (!canOpenSettings.value) return;
	settingsVisible.value = true;
}

watch(settingsVisible, visible => {
	if (visible) void fetchInstance(true).catch(() => { /* 元数据不可用时仍使用缓存中的分类。 */ });
});

function closePublishSettings() {
	if (saving.value) return;
	publishModal.value?.close();
}

function focusPublishSettings() {
	settingsPanel.value?.querySelector<HTMLButtonElement>('[aria-haspopup="dialog"]')?.focus({ preventScroll: true });
}

function restoredCategoryId(value: unknown): string | null {
	return typeof value === 'string' && value.length > 0 ? value : null;
}

async function init(selected: StoredArticleDraft | undefined = initializingDraft) {
	if (disposed || !editorActive.value) return;
	const context = editorContext();
	const request = ++initRequest;
	const isCurrent = () => request === initRequest && isCurrentEditor(context);
	initializingDraft = selected;
	ready.value = false;
	saved = false;
	loading.value = true;
	try {
		if (props.articleId) {
			const article = await misskeyApi('pages/show', { pageId: props.articleId });
			if (!isCurrent()) return;
			if (!isArticle(article) || article.userId !== account.id) {
				os.toast(i18n.ts._article.cannotEdit, 'error');
				router.push('/articles/:articleId', { params: { articleId: props.articleId } });
				return;
			}
			title.value = article.title;
			summary.value = article.summary ?? '';
			articleCategoryId.value = restoredCategoryId(article.articleCategoryId);
			articleTags.value = article.articleTags ?? [];
			commentRules.value = commentSettings(article);
			markdown.value = articleBody(article);
			originalArticle.value = { title: title.value, summary: summary.value, text: markdown.value, articleTags: [...articleTags.value] };
			cover.value = article.eyeCatchingImage;
			name.value = article.name;
		}
		let candidate = selected;
		if (!candidate && props.cloudDraftId) candidate = cloudEntry(await misskeyApi('articles/drafts/show', { draftId: props.cloudDraftId }));
		if (!isCurrent()) return;
		if (candidate && candidate.draft.articleId !== props.articleId) throw new Error('Article draft does not match this editor');
		if (!candidate && props.draftKey !== 'new' && refreshDrafts(true)) {
			candidate = drafts.value.find(entry =>
				entry.draft.articleId === props.articleId && !activeComposerDrafts.has(entry.key) && (!props.draftKey || entry.key === props.draftKey));
		}
		initializingDraft = candidate;
		if (candidate && !(await applyDraft(candidate, isCurrent))) return;
		if (!isCurrent()) return;
		cleanSnapshot = draftSnapshot();
		if (candidate && !candidate.key) cleanSnapshot = '';
		ready.value = true;
		initializingDraft = undefined;
		if (candidate && !candidate.key) flushDraft();
	} catch (error) {
		if (isCurrent() && !isAccountSessionErrorHandled(error)) os.toast(i18n.ts.somethingHappened, 'error');
	} finally { if (!disposed && request === initRequest) loading.value = false; }
}

async function save() {
	if (!canOpenSettings.value) return;
	if (!title.value.trim() || !markdown.value.trim() || !withinContentLimits.value) {
		os.toast(i18n.ts._article.invalidArticle, 'error');
		return;
	}
	saving.value = true;
	flushDraft();
	const publishingKey = workingKey.value;
	const context = editorContext();
	const requestedCover = cover.value;
	let preparingCover = requestedCover != null && 'kind' in requestedCover;
	const articlePageReady = import('@/pages/articles/article.vue').catch(() => null);
	const options: entities.PagesCreateRequest = {
		title: titleLength.value > CONTENT_LIMITS.articleTitle ? title.value : title.value.trim(),
		summary: (summaryLength.value > CONTENT_LIMITS.articleSummary ? summary.value : summary.value.trim()) || null,
		name: name.value,
		articleCategoryId: articleCategoryId.value,
		articleTags: articleTags.value,
		...commentRules.value,
		content: [{ id: 'body', type: 'markdown', text: markdown.value }],
		variables: [], script: '', alignCenter: false, hideTitleWhenPinned: false, font: 'sans-serif', eyeCatchingImageId: requestedCover && !('kind' in requestedCover) ? requestedCover.id : null,
	};
	try {
		if (requestedCover && 'kind' in requestedCover) {
			const file = await createArticleCoverFile(requestedCover);
			if (!isCurrentEditor(context)) return;
			const upload = uploadFile(file);
			abortCoverUpload = upload.abort;
			const uploadTimeout = window.setTimeout(upload.abort, 60_000);
			let uploadedCover: entities.DriveFile;
			try { uploadedCover = await upload.filePromise; } finally {
				window.clearTimeout(uploadTimeout);
				if (abortCoverUpload === upload.abort) abortCoverUpload = undefined;
			}
			if (!isCurrentEditor(context)) return;
			options.eyeCatchingImageId = uploadedCover.id;
			cover.value = uploadedCover;
			// 后续发布失败时继续使用这次上传，重试不会重复创建封面资源。
			flushDraft();
			preparingCover = false;
		}
		let id = props.articleId;
		if (id) await misskeyApi('pages/update', { pageId: id, ...options });
		else id = (await misskeyApi('pages/create', options)).id;
		saved = true;
		clearSaveTimer();
		try {
			if (workingRaw.value) removeArticleDraft(workingKey.value, workingRaw.value);
			forgetSource();
		} catch { /* 文章已发布，保留本地副本也不影响发布结果。 */ }
		if (cloudId.value && cloudRevision.value > 0) {
			try { await misskeyApi('articles/drafts/delete', { draftId: cloudId.value, expectedRevision: cloudRevision.value }); } catch {
				if (!disposed) os.toast(i18n.ts._article.cloudDraftCleanupFailed, 'error');
			}
		}
		draftSession.release();
		if (disposed || !editorActive.value || workingKey.value !== publishingKey) return;
		// 保留发布界面直到详情准备好；预载超时不能阻止已发布文章的跳转。
		const controller = new AbortController();
		let preloadTimer: number | undefined;
		const prepared = await Promise.race([
			Promise.all([articlePageReady, misskeyApi('articles/show', { articleId: id! }, undefined, controller.signal).catch(() => null)]),
			new Promise<null>(resolve => { preloadTimer = window.setTimeout(() => resolve(null), 3000); }),
		]);
		window.clearTimeout(preloadTimer);
		controller.abort();
		if (disposed || !editorActive.value || workingKey.value !== publishingKey) return;
		rememberPublishedArticle(router, id!, prepared?.[1] ?? null);
		router.push('/articles/:articleId', { params: { articleId: id! } });
	} catch (error) {
		if (isCurrentEditor(context) && !isAccountSessionErrorHandled(error)) {
			os.toast(preparingCover ? i18n.ts._article.generateCoverFailed : (error as { code?: string }).code === 'INVALID_ARTICLE_TAGS' ? i18n.ts._article.tagsUnavailable : i18n.ts.somethingHappened, 'error');
		}
	} finally { if (!disposed && !saved && workingKey.value === publishingKey) saving.value = false; }
}

async function chooseCover(event: PointerEvent) {
	if (!canOpenSettings.value) return;
	const draftKey = workingKey.value;
	const request = ++coverRequest;
	try {
		const file = await selectFile({ anchorElement: event.currentTarget, multiple: false });
		if (!file || disposed || !editorActive.value || workingKey.value !== draftKey || coverRequest !== request) return;
		if (!file.type.startsWith('image/') || file.isSensitive) { os.toast(i18n.ts._article.imageOnly, 'error'); return; }
		cover.value = file;
	} catch (error) { if (error && !disposed) os.toast(i18n.ts.failedToUpload, 'error'); }
}

function removeCover() {
	if (!canOpenSettings.value) return;
	coverRequest++;
	cover.value = null;
}

function generateDefaultCover() {
	if (!canOpenSettings.value) return;
	coverRequest++;
	cover.value = { kind: 'generated', title: title.value, createdAt: new Date().toISOString(), name: `${name.value}:${genId()}`, userId: account.id };
	flushDraft();
}

async function uploadImages(files: File[], callback: UploadImgCallBack) {
	if (!editorActive.value || saving.value || files.length === 0 || files.some(file => !file.type.startsWith('image/'))) {
		if (files.length && !saving.value) os.toast(i18n.ts._article.imageOnly, 'error');
		callback([]);
		return;
	}
	imageUpload?.abort();
	const request = imageUpload = new AbortController();
	const draftKey = workingKey.value;
	const isCurrentDraft = () => !request.signal.aborted && !disposed && editorActive.value && workingKey.value === draftKey;
	uploading.value++;
	try {
		const uploaded = await new Promise<entities.DriveFile[]>((resolve, reject) => {
			let dispose: (() => void) | undefined;
			let closed = false;
			const close = () => { closed = true; request.signal.removeEventListener('abort', close); dispose?.(); resolve([]); };
			request.signal.addEventListener('abort', close, { once: true });
			void os.popupAsyncWithDialog(import('@/components/MkUploaderDialog.vue').then(module => module.default), { files: markRaw(files), multiple: true }, {
				done: files => { if (!closed) resolve(files); },
				canceled: () => resolve([]),
				closed: close,
			}, request.signal).then(popup => { dispose = popup.dispose; if (closed) dispose(); }, error => { request.signal.removeEventListener('abort', close); reject(error); });
		});
		if (isCurrentDraft()) {
			callback(uploaded.map(file => ({ url: file.url, alt: file.name, title: file.name })));
		}
	} catch { if (isCurrentDraft()) { os.toast(i18n.ts.failedToUpload, 'error'); callback([]); } } finally { uploading.value--; if (imageUpload === request) imageUpload = undefined; }
}

function updateEditorWidth(event: MediaQueryListEvent) {
	wideEditor.value = event.matches;
	markdownEditor.value?.togglePreview(event.matches);
}

function saveBeforeLeave(event: BeforeUnloadEvent) {
	if (editorActive.value && !preserveDraft()) { event.preventDefault(); event.returnValue = ''; }
}

function saveWhenHidden() { if (window.document.visibilityState === 'hidden') flushDraft(); }

function canLeave() {
	if (!editorActive.value || preserveDraft()) return true;
	os.toast(i18n.ts._article.draftSaveFailed, 'error');
	return false;
}

function installLeaveHook() {
	if (editorActive.value) router.beforeLeave = canLeave;
}

function removeLeaveHook() { if (router.beforeLeave === canLeave) router.beforeLeave = null; }

watch(editorActive, active => {
	editorGeneration++;
	if (!active) {
		initRequest++;
		draftRequest++;
		draftBusy.value = false;
		cloudListRequest++;
		cloudLoading.value = false;
		imageUpload?.abort();
		coverRequest++;
		abortCoverUpload?.();
		flushDraft();
		removeLeaveHook();
		if (saved) settingsVisible.value = false;
		else publishModal.value?.close();
		draftsDialog.value?.close();
	} else {
		if (saved) { resetDraft(); void init(); } else if (!ready.value) void init(initializingDraft);
		installLeaveHook();
	}
}, { flush: 'sync', immediate: true });

onMounted(() => {
	editorMedia.addEventListener('change', updateEditorWidth);
	window.addEventListener('beforeunload', saveBeforeLeave);
	window.addEventListener('pagehide', flushDraft);
	window.addEventListener('storage', onStorage);
	window.document.addEventListener('visibilitychange', saveWhenHidden);
});

function onStorage() { refreshDrafts(); }

onDeactivated(() => { activated.value = false; flushDraft(); if (saved) settingsVisible.value = false; else publishModal.value?.close(); draftsDialog.value?.close(); });
onActivated(() => { activated.value = true; });
onBeforeUnmount(() => {
	imageUpload?.abort();
	abortCoverUpload?.();
	removeLeaveHook();
	flushDraft();
	clearSaveTimer();
	activeComposerDrafts.delete(workingKey.value);
	if (sourceDraft.value) activeComposerDrafts.delete(sourceDraft.value.key);
	window.removeEventListener('beforeunload', saveBeforeLeave);
	window.removeEventListener('pagehide', flushDraft);
	window.removeEventListener('storage', onStorage);
	window.document.removeEventListener('visibilitychange', saveWhenHidden);
	editorMedia.removeEventListener('change', updateEditorWidth);
	if (!saved && !workingRaw.value && !sourceDraft.value) draftSession.release();
	draftSession.dispose();
	disposed = true;
});
definePage(() => ({ title: props.articleId ? i18n.ts._article.edit : i18n.ts._article.publish, icon: 'ti ti-pencil' }));
</script>

<style lang="scss" module>
@use '../../styles/input.scss' as input;
@use '../../styles/layout.scss' as layout;

.shell {
	--MI-pageContentPadding: 0px;
	--MI-cardRadius: 0px;
	--MI-pageHeaderRadius: 0px;
}

.root {
	display: flex;
	flex-direction: column;
	height: 100cqh;
	min-height: layout.to-rem(440px);
	min-width: 0;
	background: var(--MI_THEME-panel);
}

.header {
	display: flex;
	align-items: center;
	gap: layout.to-rem(12px);
	min-height: layout.to-rem(56px);
	margin-block-end: var(--MI-pageEdgeGap);
	padding: 0 layout.to-rem(24px);
	flex-shrink: 0;
}

.draftStatus { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: layout.to-rem(12px); color: var(--MI_THEME-fgTransparentWeak); }
.failed { color: var(--MI_THEME-error); }
.saveError { margin: 0; padding: 8px 16px; background: var(--MI_THEME-infoWarnBg); color: var(--MI_THEME-infoWarnFg); font-size: 13px; }
.cloudSaveButton {
	padding: layout.to-rem(7px) layout.to-rem(14px);
	background: var(--MI_THEME-buttonBg);
	border-radius: layout.to-rem(5px);
	font-size: layout.to-rem(13px);
	color: var(--MI_THEME-fg);
	white-space: nowrap;

	&:not(:disabled):hover { background: var(--MI_THEME-buttonHoverBg); }
	&:not(:disabled):active { background: var(--MI_THEME-buttonHoverBg); }
	&:disabled { opacity: .5; }
}
.avatarButton { display: grid; place-items: center; flex-shrink: 0; width: var(--MI-mobileTouchTarget); height: var(--MI-mobileTouchTarget); border-radius: layout.to-rem(8px); &:focus-visible { outline: 2px solid var(--MI_THEME-focus); outline-offset: -2px; } }
.bodyLimitExceeded { color: var(--MI_THEME-error); }
.avatar { width: layout.to-rem(32px); height: layout.to-rem(32px); flex-shrink: 0; }

.titleField {
	display: flex;
	flex: 1;
	align-items: center;
	gap: layout.to-rem(8px);
	min-width: 0;
}

.titleLimitExceeded { flex-shrink: 0; color: var(--MI_THEME-error); font-size: layout.to-rem(12px); white-space: nowrap; }

.title {
	display: block;
	flex: 1;
	min-width: 0;
	padding: layout.to-rem(8px) 0;
	border: 0;
	background: transparent;
	color: var(--MI_THEME-fg);
	font: inherit;
	font-size: layout.to-rem(22px);
	outline: none;
}

.headerActions {
	display: flex;
	align-items: center;
	gap: layout.to-rem(12px);
	flex-shrink: 0;
	margin-left: auto;
}

.mobileActions { display: none; }

.publishButton {
	min-width: layout.to-rem(80px);
	padding: layout.to-rem(8px) layout.to-rem(20px);
	border-radius: layout.to-rem(4px);
	font-size: layout.to-rem(14px);
	white-space: nowrap;

	&:disabled { opacity: .5; }
}

.editor {
	flex: 1;
	min-width: 0;
	height: 0;
	min-height: layout.to-rem(320px);
	margin-block-end: var(--MI-pageEdgeGap);

	:global(.md-editor-toolbar-item .ti) { margin: 4px; }
}

// 图片裁剪弹窗由 Markdown 编辑器挂载到页面外层。
:global(.md-editor-clip-upload .ti) { font-size: 40px; }

.settings {
	display: flex;
	flex-direction: column;
	width: 680px;
	max-width: calc(100vw - 32px);
	box-sizing: border-box;
	overflow: hidden;
	background: var(--MI_THEME-panel);
	border: var(--MI-divider);
	border-radius: 4px;
	box-shadow: 0 8px 32px var(--MI_THEME-shadow);
}

.settingsHeader {
	display: flex;
	align-items: center;
	justify-content: space-between;
	gap: 16px;
	padding: 20px 24px;
	border-bottom: var(--MI-divider);
	flex-shrink: 0;

	h2 { margin: 0; font-size: 18px; font-weight: 500; }
}

.closeButton { width: auto; height: auto; padding: 4px; font-size: 18px; }

.settingsBody {
	display: flex;
	flex-direction: column;
	gap: 28px;
	padding: 28px 24px;
	min-height: 0;
	overflow-y: auto;
	overscroll-behavior: contain;
}

.field {
	display: grid;
	grid-template-columns: 88px minmax(0, 1fr);
	gap: 16px;
	align-items: start;
}

.tippingField { display: block; }

.fieldLabel { padding-top: 8px; font-size: 14px; }
.coverRow { display: grid; grid-template-columns: minmax(0, 192px) minmax(0, 1fr); align-items: start; gap: 16px; min-width: 0; }
.coverControls { display: flex; flex-direction: column; gap: 10px; min-width: 0; }
.coverActions { --MI-toolbarFontSize: 13px; display: flex; flex-wrap: wrap; align-items: center; gap: 8px; min-width: 0; }
.coverActions > .coverAction { max-width: 100%; min-width: 0; min-height: 32px; overflow-wrap: anywhere; }

.coverPreview {
	box-sizing: border-box;
	width: 100%;
	max-width: 192px;
	aspect-ratio: 3 / 2;
	overflow: hidden;
	border-radius: calc(var(--MI-radius) / 2);
	border: var(--MI-divider);
	background: var(--MI_THEME-bg);
}

.coverPlaceholder { display: grid; place-items: center; width: 100%; height: 100%; color: var(--MI_THEME-fgTransparentWeak); font-size: 28px; }

.coverHint {
	margin: 0;
	color: var(--MI_THEME-fgTransparentWeak);
	font-size: 12px;
	line-height: 1.6;
}

.cover { width: 100%; height: 100%; }
.summaryField { position: relative; display: block; min-width: 0; }

.summary {
	@include input.field;
	display: block;
	box-sizing: border-box;
	width: 100%;
	min-height: 112px;
	padding: 12px 12px 32px;
	resize: none;
	border-radius: 3px;
	color: var(--MI_THEME-fg);
	font: inherit;
	font-size: 14px;
	line-height: 1.6;
}

.settingsFooter {
	display: flex;
	justify-content: flex-end;
	gap: 12px;
	padding: 16px 24px;
	border-top: var(--MI-divider);
	flex-shrink: 0;
}

.settingsDrawer { width: 100%; max-width: 100%; border-radius: var(--MI-radius) var(--MI-radius) 0 0; }

@media (max-width: 700px) {
	.header { gap: layout.to-rem(4px); padding: 0 layout.to-rem(8px); }
	.title { padding: layout.to-rem(6px) 0; font-size: layout.to-rem(18px); }
	.draftStatus { display: none; }
	.headerActions { gap: layout.to-rem(4px); }
	.publishButton { min-width: layout.to-rem(64px); padding: layout.to-rem(7px) layout.to-rem(16px); }
	.settingsHeader, .settingsBody, .settingsFooter { padding: 16px; }
	.settingsBody { gap: 20px; }
	.field { grid-template-columns: minmax(0, 1fr); gap: 10px; }
	.fieldLabel { padding-top: 0; }
	.coverRow { grid-template-columns: minmax(0, 1fr); gap: 12px; }
}

.mobile {
	.root { min-height: 0; }
	.editor { min-height: 0; }
	.header { min-height: var(--MI-mobileHeaderHeight); }
	.mobileActions {
		display: flex;
		flex-shrink: 0;
		margin-top: auto;
		padding: layout.to-rem(8px) max(var(--MI-margin), env(safe-area-inset-right)) max(#{layout.to-rem(8px)}, env(safe-area-inset-bottom)) max(var(--MI-margin), env(safe-area-inset-left));
	}
	.cloudSaveButton { min-height: var(--MI-mobileTouchTarget); padding: 0 layout.to-rem(10px); background: none; }
	.publishButton { min-width: layout.to-rem(72px); min-height: layout.to-rem(36px); padding: 0 layout.to-rem(10px); border-radius: var(--MI-radius); }
	.avatar { width: layout.to-rem(28px); height: layout.to-rem(28px); }
}
</style>

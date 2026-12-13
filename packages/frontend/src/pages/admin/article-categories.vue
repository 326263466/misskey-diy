<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<PageWithHeader contentCard>
	<template #header-actions>
		<div class="_adminToolbar _adminHeaderToolbar" :aria-busy="section === 'categories' ? saving : tagSaving">
			<nav class="_tabList" :class="$style.sections" :aria-label="i18n.ts._adminMenu.articleTaxonomy">
				<MkA to="/admin/article-categories" class="_button _tabUnderline" :aria-current="section === 'categories' ? 'page' : undefined">{{ i18n.ts._article.categories }}</MkA>
				<MkA to="/admin/article-tags" class="_button _tabUnderline" :aria-current="section === 'tags' ? 'page' : undefined">{{ i18n.ts._article.tags }}</MkA>
			</nav>
			<template v-if="section === 'categories'">
				<div class="_adminToolbarActions"><MkButton small primary :disabled="saving || savedCategories.length >= 50" @click="openCategory(null, $event)"><i class="ti ti-plus" aria-hidden="true"></i> {{ i18n.ts._article.addCategory }}</MkButton></div>
			</template>
			<template v-else>
				<span :class="$style.tagCount">{{ tags.length }}/500</span>
				<div class="_adminToolbarActions"><MkButton small primary :disabled="tagSaving || tags.length >= 500" @click="openTag(null, $event)"><i class="ti ti-plus" aria-hidden="true"></i> {{ i18n.ts._article.addTag }}</MkButton></div>
			</template>
		</div>
	</template>
	<div class="_pageBody _gaps_m" :aria-busy="saving">
		<template v-if="section === 'categories'">
			<div v-if="categoryConflict && !draft" role="alert" class="_gaps_s">
				<p>{{ i18n.ts.preferenceSyncConflictTitle }}</p>
				<MkButton small :disabled="saving" :wait="reloading" @click="reloadCategories"><i class="ti ti-refresh" aria-hidden="true"></i> {{ i18n.ts.reload }}</MkButton>
			</div>
			<MkPaginationBar v-slot="{ items }" v-model:page="categoryPage" v-model:pageSize="categoryPageSize" :items="categories" :disabled="saving" class="_adminPanel">
				<MkAdminTable class="_adminTableGrid" :ariaLabel="i18n.ts._article.categories" :columns="categoryColumns" :empty="categories.length === 0">
					<template #colgroup>
						<colgroup><col/><col :class="$style.categoryOrderColumn"/><col/></colgroup>
					</template>
					<tr v-for="{ category, index } in items" :key="category.id">
						<td><button type="button" class="_button _textButton _adminTableText" :class="$style.categoryName" :disabled="saving" @click="openCategory(category.id, $event)">{{ category.name || i18n.ts.notSet }}</button></td>
						<td class="_adminTableNumber">{{ index + 1 }}</td>
						<td class="_adminTableActions">
							<div class="_adminTableTools">
								<button type="button" class="_button _textButton" :disabled="saving" @click="openCategory(category.id, $event)"> {{ i18n.ts.edit }}</button>
								<button type="button" class="_button _textButton" :class="$style.remove" :disabled="saving" @click="removeCategory(category.id)"> {{ i18n.ts.remove }}</button>
							</div>
						</td>
					</tr>
				</MkAdminTable>
			</MkPaginationBar>
		</template>
		<section v-if="section === 'tags'" class="_gaps_m" :aria-busy="tagSaving">
			<MkPaginationBar v-slot="{ items }" :items="tags" :disabled="tagSaving" class="_adminPanel">
				<MkAdminTable :columns="tagColumns" :empty="tags.length === 0">
					<tr v-for="tag in items" :key="tag">
						<td class="_adminTableMain"><span class="_adminTableText">#{{ tag }}</span></td>
						<td class="_adminTableActions">
							<div class="_adminTableTools">
								<button type="button" class="_button _textButton" :disabled="tagSaving" :aria-label="`${i18n.ts.edit} ${tag}`" @click="openTag(tag, $event)"> {{ i18n.ts.edit }}</button>
								<button type="button" class="_button _textButton" :class="$style.remove" :disabled="tagSaving" :aria-label="`${i18n.ts.remove} ${tag}`" @click="removeTag(tag)"> {{ i18n.ts.remove }}</button>
							</div>
						</td>
					</tr>
				</MkAdminTable>
			</MkPaginationBar>
		</section>
	</div>
</PageWithHeader>
<Teleport to="#misskey-popups" defer>
	<MkModalWindow v-if="draft" ref="editorWindow" :width="520" :closeOnBackdrop="false" :closeButtonDisabled="busy" :loading="busy" :headerIcon="section === 'tags' ? 'ti ti-hash' : 'ti ti-category'" @close="closeEditor" @closed="onEditorClosed">
		<template #header>{{ editorTitle }}</template>
		<div class="_spacer _spacerCard _gaps">
			<MkInput v-model="draft.name" :counterMaxLength="section === 'tags' ? CONTENT_LIMITS.articleTag : CONTENT_LIMITS.articleCategory" :disabled="busy" autofocus>
				<template #label>{{ section === 'tags' ? i18n.ts.name : i18n.ts._article.categoryName }}</template>
			</MkInput>
			<MkInput v-if="section === 'categories'" v-model="draft.position" type="number" :min="1" :max="maxPosition" :disabled="busy">
				<template #label>{{ i18n.ts.sort }}</template>
			</MkInput>
			<p v-if="editorConflict" role="alert">{{ i18n.ts.preferenceSyncConflictTitle }}</p>
		</div>
		<template #footer>
			<div class="_dialogActions">
				<MkButton :disabled="busy" @click="closeEditor">{{ i18n.ts.cancel }}</MkButton>
				<MkButton primary :wait="busy" :disabled="!editorConflict && !valid" @click="editorConflict ? reloadCategories() : saveDraft()">{{ editorConflict ? i18n.ts.reload : i18n.ts.save }}</MkButton>
			</div>
		</template>
	</MkModalWindow>
</Teleport>
</template>

<script lang="ts" setup>
import MkAdminTable from '@/components/MkAdminTable.vue';
import { computed, inject, nextTick, onActivated, onBeforeUnmount, onDeactivated, ref, useTemplateRef, watch } from 'vue';
import { CONTENT_LIMITS } from 'misskey-js';
import MkButton from '@/components/MkButton.vue';
import MkInput from '@/components/MkInput.vue';
import MkModalWindow from '@/components/MkModalWindow.vue';
import MkPaginationBar, { DEFAULT_PAGE_SIZE } from '@/components/MkPaginationBar.vue';
import { i18n } from '@/i18n.js';
import { fetchInstance, instance } from '@/instance.js';
import { definePage } from '@/page.js';
import { misskeyApi } from '@/utility/misskey-api.js';
import { isAccountSessionErrorHandled } from '@/utility/account-session-error.js';
import { DI } from '@/di.js';
import * as os from '@/os.js';

const categoryColumns = [
	{ label: i18n.ts._article.categoryName },
	{ label: i18n.ts.sort, labelClassName: '_adminTableNumber' },
	{ label: i18n.ts.operations, labelClassName: '_adminTableActions' },
];
const tagColumns = [
	{ label: i18n.ts._article.tags },
	{ label: i18n.ts.operations, labelClassName: '_adminTableActions' },
];

const props = withDefaults(defineProps<{
	section?: 'categories' | 'tags';
}>(), {
	section: 'categories',
});

const pageActive = inject(DI.pageActive, ref(true));
const componentActive = ref(true);
const active = computed(() => pageActive.value && componentActive.value);
let disposed = false;
let actionGeneration = 0;
let tagRefreshRequest = 0;
let tagsNeedRefresh = false;
const meta = await misskeyApi('admin/meta');
const saving = ref(false);
const reloading = ref(false);
const categoryConflict = ref(false);
const tagSaving = ref(false);
const tags = ref(meta.articleTags);
const savedCategories = ref(meta.articleCategories);
const draft = ref<{ original: string | null; name: string; position: number } | null>(null);
const busy = computed(() => saving.value || tagSaving.value);
const editorWindow = useTemplateRef('editorWindow');
const editorConflict = computed(() => props.section === 'categories' && categoryConflict.value);
let trigger: HTMLElement | null = null;
const editorTitle = computed(() => props.section === 'tags'
	? (draft.value?.original == null ? i18n.ts._article.addTag : i18n.ts._article.editTag)
	: (draft.value?.original == null ? i18n.ts._article.addCategory : `${i18n.ts.edit} · ${i18n.ts._article.categoryName}`));

function actionContext() { return { generation: actionGeneration, section: props.section }; }

function isCurrentAction(context: ReturnType<typeof actionContext>) {
	return !disposed && active.value && context.generation === actionGeneration && context.section === props.section;
}

function closeEditor() {
	if (!busy.value) editorWindow.value?.close();
}

function onEditorClosed() {
	draft.value = null;
	const target = trigger;
	trigger = null;
	if (!target || !pageActive.value || !componentActive.value) return;
	const context = actionContext();
	nextTick(() => {
		if (isCurrentAction(context) && target.isConnected) target.focus({ preventScroll: true });
	});
}

function dismissEditor() {
	trigger = null;
	draft.value = null;
}

watch([active, () => props.section], ([value]) => {
	actionGeneration++;
	tagRefreshRequest++;
	if (!value) {
		dismissEditor();
		if (tagSaving.value) tagsNeedRefresh = true;
	} else {
		dismissEditor();
		if (tagsNeedRefresh && !tagSaving.value) void refreshTags();
	}
}, { flush: 'sync' });
onActivated(() => { componentActive.value = true; });
onDeactivated(() => {
	componentActive.value = false;
	dismissEditor();
});
onBeforeUnmount(() => {
	disposed = true;
	actionGeneration++;
	tagRefreshRequest++;
	dismissEditor();
});

async function refreshTags() {
	if (disposed || !active.value) return;
	const context = actionContext();
	const request = ++tagRefreshRequest;
	try {
		const updated = await misskeyApi('admin/meta');
		if (isCurrentAction(context) && request === tagRefreshRequest) {
			tags.value = updated.articleTags;
			tagsNeedRefresh = false;
		}
	} catch { /* 保留当前列表，后续操作失败时仍会重新读取。 */ }
}

const categoryPage = ref(1);
const categoryPageSize = ref(DEFAULT_PAGE_SIZE);
const categories = computed(() => savedCategories.value.map((category, index) => ({ category, index })));
const maxPosition = computed(() => savedCategories.value.length + (draft.value?.original == null ? 1 : 0));
const valid = computed(() => {
	const value = draft.value;
	if (!value) return false;
	const name = value.name.trim();
	if (!name || name.includes('\u0000')) return false;
	if (props.section === 'tags') return Array.from(name).length <= CONTENT_LIMITS.articleTag && value.original !== name;
	const index = savedCategories.value.findIndex(category => category.id === value.original);
	const originalName = savedCategories.value[index]?.name;
	return Number.isInteger(value.position) && value.position >= 1 && value.position <= maxPosition.value &&
		(Array.from(name).length <= CONTENT_LIMITS.articleCategory || name === originalName) &&
		(name !== originalName || value.position !== index + 1);
});

function openCategory(id: string | null, event: Event) {
	if (!active.value || disposed || busy.value || draft.value) return;
	const index = savedCategories.value.findIndex(category => category.id === id);
	if (id == null ? savedCategories.value.length >= 50 : index < 0) return;
	trigger = event.currentTarget instanceof HTMLElement ? event.currentTarget : null;
	draft.value = { original: id, name: savedCategories.value[index]?.name ?? '', position: index < 0 ? savedCategories.value.length + 1 : index + 1 };
}

function openTag(tag: string | null, event: Event) {
	if (!active.value || disposed || busy.value || draft.value || (tag == null && tags.value.length >= 500)) return;
	trigger = event.currentTarget instanceof HTMLElement ? event.currentTarget : null;
	draft.value = { original: tag, name: tag ?? '', position: 0 };
}

async function saveDraft() {
	const value = draft.value;
	if (!value || !valid.value || busy.value || !active.value || disposed) return;
	const context = actionContext();
	const name = value.name.trim();
	if (props.section === 'tags') {
		const success = value.original == null ? await updateTag('create', name) : await updateTag('update', value.original, name);
		if (success && isCurrentAction(context)) editorWindow.value?.close();
		return;
	}
	const next = savedCategories.value.filter(item => item.id !== value.original);
	next.splice(value.position - 1, 0, { id: value.original ?? crypto.randomUUID(), name });
	saving.value = true;
	try {
		if (await persistCategories(next) && isCurrentAction(context)) {
			categoryPage.value = Math.ceil(value.position / categoryPageSize.value);
			editorWindow.value?.close();
		}
	} finally {
		saving.value = false;
	}
}

async function removeCategory(id: string) {
	if (!active.value || disposed || busy.value) return;
	const category = savedCategories.value.find(item => item.id === id);
	if (!category) return;
	const context = actionContext();
	saving.value = true;
	try {
		const { canceled } = await os.confirm({ admin: true, type: 'warning', title: category.name, text: i18n.ts._article.deleteCategoryConfirm, okText: i18n.ts.remove });
		if (!canceled && isCurrentAction(context)) await persistCategories(savedCategories.value.filter(item => item.id !== id));
	} finally {
		saving.value = false;
	}
}

async function removeTag(tag: string) {
	if (!active.value || disposed || tagSaving.value) return;
	const context = actionContext();
	const { canceled } = await os.confirm({ admin: true, type: 'warning', text: i18n.tsx._article.deleteTagConfirm({ tag }) });
	if (canceled || !isCurrentAction(context) || tagSaving.value) return;
	await updateTag('delete', tag);
}

async function updateTag(action: 'create' | 'update' | 'delete', name: string, newName?: string): Promise<boolean> {
	if (!active.value || disposed || tagSaving.value) return false;
	const context = actionContext();
	tagRefreshRequest++;
	tagSaving.value = true;
	try {
		const updated = await misskeyApi('admin/article-tags/update', { action, name, newName });
		if (!isCurrentAction(context)) { tagsNeedRefresh = true; return false; }
		tags.value = updated;
		tagsNeedRefresh = false;
		return true;
	} catch (error) {
		if (!isCurrentAction(context)) { tagsNeedRefresh = true; return false; }
		if (isAccountSessionErrorHandled(error)) return false;
		const code = (error as { code?: string } | null)?.code;
		const updated = await misskeyApi('admin/meta').catch(() => null);
		if (!isCurrentAction(context)) { tagsNeedRefresh = true; return false; }
		if (updated) { tags.value = updated.articleTags; tagsNeedRefresh = false; }
		const message = code === 'ARTICLE_TAG_ALREADY_EXISTS' ? i18n.ts._article.tagAlreadyExists
			: code === 'NO_SUCH_ARTICLE_TAG' && updated ? i18n.ts._article.tagNotFound
				: code === 'INVALID_ARTICLE_TAG' || code === 'TOO_MANY_ARTICLE_TAGS' ? i18n.ts._article.invalidTagSettings
					: i18n.ts.somethingHappened;
		os.toast(message, 'error');
		return false;
	} finally {
		tagSaving.value = false;
		if (tagsNeedRefresh && !disposed && active.value) void refreshTags();
	}
}

async function persistCategories(next: typeof savedCategories.value): Promise<boolean> {
	const context = actionContext();
	try {
		await misskeyApi('admin/update-meta', { articleCategories: next, expectedArticleCategories: savedCategories.value });
		savedCategories.value = next;
		instance.articleCategories = next.map(category => ({ ...category }));
		categoryConflict.value = false;
		void fetchInstance(true).catch(() => {});
		return true;
	} catch (error) {
		if (!isAccountSessionErrorHandled(error) && isCurrentAction(context)) {
			const conflict = (error as { code?: string } | null)?.code === 'ARTICLE_CATEGORIES_CONFLICT';
			if (conflict) categoryConflict.value = true;
			os.toast(conflict ? i18n.ts.preferenceSyncConflictTitle : i18n.ts.somethingHappened, 'error');
		}
		return false;
	}
}

async function reloadCategories() {
	if (!active.value || disposed || saving.value) return;
	const context = actionContext();
	saving.value = true;
	reloading.value = true;
	try {
		if (draft.value) {
			const { canceled } = await os.confirm({ admin: false, type: 'warning', text: i18n.ts.leaveConfirm, okText: i18n.ts.reload });
			if (canceled || !isCurrentAction(context)) return;
		}
		const current = await misskeyApi('admin/meta');
		if (!isCurrentAction(context)) return;
		savedCategories.value = current.articleCategories;
		if (draft.value) editorWindow.value?.close();
		instance.articleCategories = current.articleCategories.map(({ id, name }) => ({ id, name }));
		categoryPage.value = 1;
		categoryConflict.value = false;
	} catch (error) {
		if (isCurrentAction(context) && !isAccountSessionErrorHandled(error)) os.toast(i18n.ts.somethingHappened, 'error');
	} finally {
		saving.value = false;
		reloading.value = false;
	}
}

definePage(() => ({
	title: i18n.ts._adminMenu.articleTaxonomy,
	icon: props.section === 'tags' ? 'ti ti-hash' : 'ti ti-category',
}));
</script>

<style lang="scss" module>
.sections {
	display: flex;
	align-items: center;
	flex-wrap: wrap;
	min-width: 0;
	margin-inline-end: auto;

	> a {
		padding-block: 8px;

		&[aria-current='page'] { --MI-tabUnderlineOpacity: 1; font-weight: 600; }
		&:hover { text-decoration: none; color: var(--MI_THEME-accent); }
		&:focus-visible { outline: 2px solid var(--MI_THEME-focus); outline-offset: -2px; }
	}
}

.categoryOrderColumn {
	width: 25%;
}

.categoryName {
	text-align: start;
	white-space: normal;
	overflow-wrap: anywhere;
}

.remove {
	color: var(--MI_THEME-error);
}

.tagCount {
	color: var(--MI_THEME-fgTransparentWeak);
}
</style>

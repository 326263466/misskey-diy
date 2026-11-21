<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<PageWithHeader contentCard>
	<template #header-actions>
		<div class="_adminToolbar _adminHeaderToolbar" :aria-busy="section === 'categories' ? saving : tagSaving">
			<template v-if="section === 'categories'">
				<div class="_adminToolbarActions"><MkButton small :disabled="saving || form.state.articleCategories.length >= 50" @click="addCategory($event, categoryPageSize)"><i class="ti ti-plus" aria-hidden="true"></i> {{ i18n.ts._article.addCategory }}</MkButton></div>
			</template>
			<template v-else>
				<span :class="$style.tagCount">{{ tags.length }}/500</span>
				<div class="_adminToolbarActions"><MkButton small :disabled="tagSaving || tags.length >= 500" @click="addTag"><i class="ti ti-plus" aria-hidden="true"></i> {{ i18n.ts._article.addTag }}</MkButton></div>
			</template>
		</div>
	</template>
	<div class="_pageBody _gaps_m" :aria-busy="saving">
		<template v-if="section === 'categories'">
			<div v-if="categoryConflict" role="alert" class="_gaps_s">
				<p>{{ i18n.ts.preferenceSyncConflictTitle }}</p>
				<MkButton small :disabled="saving" :wait="reloading" :minWait="400" @click="reloadCategories"><i class="ti ti-refresh" aria-hidden="true"></i> {{ i18n.ts.reload }}</MkButton>
			</div>
			<p :class="$style.description">{{ i18n.ts._article.categorySettingsDescription }}</p>
			<MkPaginationBar v-slot="{ items }" v-model:page="categoryPage" v-model:pageSize="categoryPageSize" :items="categories" :disabled="saving" class="_adminPanel">
				<div class="_adminTableContainer">
					<table class="_adminTable">
						<thead>
							<tr>
								<th scope="col">{{ i18n.ts._article.categoryName }}</th>
								<th scope="col" class="_adminTableNumber">{{ i18n.ts.sort }}</th>
								<th scope="col" class="_adminTableActions">{{ i18n.ts.operations }}</th>
							</tr>
						</thead>
						<tbody>
							<tr v-for="{ category, index } in items" :key="category.id">
								<td class="_adminTableMain"><button type="button" class="_button _textButton _adminTableText" :title="category.name" :disabled="saving" @click="openCategory(category.id, $event)">{{ category.name || i18n.ts.notSet }}</button></td>
								<td class="_adminTableNumber">{{ index + 1 }}</td>
								<td class="_adminTableActions">
									<div class="_adminTableTools">
										<button type="button" class="_button _textButton" :disabled="saving || index === 0" :aria-label="i18n.ts._article.moveCategoryUp" :title="i18n.ts._article.moveCategoryUp" @click="moveCategory(index, -1)">{{ i18n.ts._article.moveCategoryUp }}</button>
										<button type="button" class="_button _textButton" :disabled="saving || index === form.state.articleCategories.length - 1" :aria-label="i18n.ts._article.moveCategoryDown" :title="i18n.ts._article.moveCategoryDown" @click="moveCategory(index, 1)">{{ i18n.ts._article.moveCategoryDown }}</button>
										<button type="button" class="_button _textButton" :disabled="saving" @click="openCategory(category.id, $event)"> {{ i18n.ts.edit }}</button>
										<button type="button" class="_button _textButton" :class="$style.remove" :disabled="saving" @click="removeCategory(category.id)"> {{ i18n.ts.remove }}</button>
									</div>
								</td>
							</tr>
							<tr v-if="form.state.articleCategories.length === 0"><td colspan="3" class="_adminTableEmpty"><MkResult type="empty"/></td></tr>
						</tbody>
					</table>
				</div>
			</MkPaginationBar>
		</template>
		<section v-if="section === 'tags'" class="_gaps_m" :aria-busy="tagSaving">
			<MkPaginationBar v-slot="{ items }" :items="tags" :disabled="tagSaving" class="_adminPanel">
				<div class="_adminTableContainer">
					<table class="_adminTable">
						<thead>
							<tr>
								<th scope="col">{{ i18n.ts._article.tags }}</th>
								<th scope="col" class="_adminTableActions">{{ i18n.ts.operations }}</th>
							</tr>
						</thead>
						<tbody>
							<tr v-for="tag in items" :key="tag">
								<td class="_adminTableMain"><span class="_adminTableText" :title="`#${tag}`">#{{ tag }}</span></td>
								<td class="_adminTableActions">
									<div class="_adminTableTools">
										<button type="button" class="_button _textButton" :disabled="tagSaving" :aria-label="`${i18n.ts.edit} ${tag}`" @click="editTag(tag)"> {{ i18n.ts.edit }}</button>
										<button type="button" class="_button _textButton" :class="$style.remove" :disabled="tagSaving" :aria-label="`${i18n.ts.remove} ${tag}`" @click="removeTag(tag)"> {{ i18n.ts.remove }}</button>
									</div>
								</td>
							</tr>
							<tr v-if="tags.length === 0"><td colspan="2" class="_adminTableEmpty"><MkResult type="empty"/></td></tr>
						</tbody>
					</table>
				</div>
			</MkPaginationBar>
		</section>
	</div>
	<template v-if="section === 'categories'" #footer>
		<div class="_pageFooter _buttons">
			<MkButton primary :disabled="saving || !form.modified.value || !valid" :wait="saving" @click="save"><i class="ti ti-check"></i> {{ i18n.ts.save }}</MkButton>
			<MkButton :disabled="saving || !form.modified.value" @click="form.discard">{{ i18n.ts.cancel }}</MkButton>
		</div>
	</template>
</PageWithHeader>
<Teleport to="#misskey-popups" defer>
	<MkModalWindow v-if="editingCategory" ref="categoryWindow" :width="600" :height="360" autoHeight :closeOnBackdrop="false" headerIcon="ti ti-category" role="dialog" tabindex="-1" aria-modal="true" :aria-label="i18n.ts._article.categoryName" @closed="onCategoryDialogClosed">
		<template #header>{{ i18n.ts.edit }} · {{ i18n.ts._article.categoryName }}</template>
		<div :class="$style.categoryEditor">
			<MkInput v-model="editingCategory.name" :counterMaxLength="CONTENT_LIMITS.articleCategory" :disabled="saving" autofocus>
				<template #label>{{ i18n.ts._article.categoryName }}</template>
			</MkInput>
		</div>
		<template #footer><div class="_buttons"><MkButton primary :disabled="saving" @click="categoryWindow?.close()">{{ i18n.ts.done }}</MkButton></div></template>
	</MkModalWindow>
</Teleport>
</template>

<script lang="ts" setup>
import { computed, inject, nextTick, onActivated, onBeforeUnmount, onDeactivated, ref, useTemplateRef, watch } from 'vue';
import { CONTENT_LIMITS } from 'misskey-js';
import MkButton from '@/components/MkButton.vue';
import MkInput from '@/components/MkInput.vue';
import MkModalWindow from '@/components/MkModalWindow.vue';
import MkPaginationBar, { DEFAULT_PAGE_SIZE } from '@/components/MkPaginationBar.vue';
import { useForm } from '@/composables/use-form.js';
import { i18n } from '@/i18n.js';
import { fetchInstance, instance } from '@/instance.js';
import { definePage } from '@/page.js';
import { misskeyApi } from '@/utility/misskey-api.js';
import { isAccountSessionErrorHandled } from '@/utility/account-session-error.js';
import { DI } from '@/di.js';
import * as os from '@/os.js';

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
let categoryEditVersion = 0;
const tagSaving = ref(false);
const tags = ref(meta.articleTags);
const form = useForm({ articleCategories: meta.articleCategories }, async state => {
	await misskeyApi('admin/update-meta', {
		articleCategories: state.articleCategories,
		expectedArticleCategories: form.savedState.articleCategories.map(({ id, name }) => ({ id, name })),
	});
});
watch(() => form.state.articleCategories, () => { categoryEditVersion++; }, { deep: true, flush: 'sync' });
const editingCategoryId = ref<string | null>(null);
const editingCategory = computed(() => form.state.articleCategories.find(category => category.id === editingCategoryId.value));
const categoryWindow = useTemplateRef('categoryWindow');
const categoryTrigger = ref<HTMLElement | null>(null);

function actionContext() { return { generation: actionGeneration, section: props.section }; }

function isCurrentAction(context: ReturnType<typeof actionContext>) {
	return !disposed && active.value && context.generation === actionGeneration && context.section === props.section;
}

function onCategoryDialogClosed() {
	editingCategoryId.value = null;
	const target = categoryTrigger.value;
	categoryTrigger.value = null;
	if (!target || !pageActive.value || !componentActive.value) return;
	const context = actionContext();
	nextTick(() => {
		if (isCurrentAction(context) && target.isConnected) target.focus({ preventScroll: true });
	});
}

function dismissCategoryDialog() {
	categoryTrigger.value = null;
	editingCategoryId.value = null;
}

watch([active, () => props.section], ([value]) => {
	actionGeneration++;
	tagRefreshRequest++;
	if (!value) {
		dismissCategoryDialog();
		if (tagSaving.value) tagsNeedRefresh = true;
	} else {
		dismissCategoryDialog();
		if (tagsNeedRefresh && !tagSaving.value) void refreshTags();
	}
}, { flush: 'sync' });
onActivated(() => { componentActive.value = true; });
onDeactivated(() => {
	componentActive.value = false;
	dismissCategoryDialog();
});
onBeforeUnmount(() => {
	disposed = true;
	actionGeneration++;
	tagRefreshRequest++;
	dismissCategoryDialog();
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
const categories = computed(() => form.state.articleCategories.map((category, index) => ({ category, index })));
const valid = computed(() => form.state.articleCategories.length <= 50 && form.state.articleCategories.every(category => {
	const name = category.name.trim();
	return name.length > 0 && !name.includes('\u0000') && (Array.from(name).length <= CONTENT_LIMITS.articleCategory
		|| form.savedState.articleCategories.some(previous => previous.id === category.id && previous.name === name));
}));

function addCategory(ev: Event, pageSize: number) {
	if (!active.value || disposed || saving.value || form.state.articleCategories.length >= 50) return;
	const id = crypto.randomUUID();
	form.state.articleCategories.push({ id, name: '' });
	categoryPage.value = Math.ceil(form.state.articleCategories.length / pageSize);
	openCategory(id, ev);
}

function openCategory(id: string, ev: Event) {
	if (!active.value || disposed || saving.value) return;
	categoryTrigger.value = ev.currentTarget instanceof HTMLElement ? ev.currentTarget : null;
	editingCategoryId.value = id;
}

function moveCategory(index: number, direction: -1 | 1) {
	if (!active.value || disposed || saving.value) return;
	const next = index + direction;
	if (next < 0 || next >= form.state.articleCategories.length) return;
	const [category] = form.state.articleCategories.splice(index, 1);
	form.state.articleCategories.splice(next, 0, category);
}

async function removeCategory(id: string) {
	if (!active.value || disposed || saving.value) return;
	const context = actionContext();
	if (form.savedState.articleCategories.some(category => category.id === id)) {
		const { canceled } = await os.confirm({ type: 'warning', text: i18n.ts._article.deleteCategoryConfirm });
		if (canceled || !isCurrentAction(context) || saving.value) return;
	}
	form.state.articleCategories = form.state.articleCategories.filter(category => category.id !== id);
}

async function addTag() {
	if (!active.value || disposed || tagSaving.value || tags.value.length >= 500) return;
	const context = actionContext();
	const { canceled, result } = await os.inputText({ title: i18n.ts._article.addTag, minLength: 1, maxLength: CONTENT_LIMITS.articleTag });
	if (canceled || !isCurrentAction(context) || tagSaving.value) return;
	await updateTag('create', result);
}

async function editTag(tag: string) {
	if (!active.value || disposed || tagSaving.value) return;
	const context = actionContext();
	const { canceled, result } = await os.inputText({ title: i18n.ts._article.editTag, default: tag, minLength: 1, maxLength: CONTENT_LIMITS.articleTag });
	if (canceled || !isCurrentAction(context) || tagSaving.value || result === tag) return;
	await updateTag('update', tag, result);
}

async function removeTag(tag: string) {
	if (!active.value || disposed || tagSaving.value) return;
	const context = actionContext();
	const { canceled } = await os.confirm({ type: 'warning', text: i18n.tsx._article.deleteTagConfirm({ tag }) });
	if (canceled || !isCurrentAction(context) || tagSaving.value) return;
	await updateTag('delete', tag);
}

async function updateTag(action: 'create' | 'update' | 'delete', name: string, newName?: string) {
	if (!active.value || disposed || tagSaving.value) return;
	const context = actionContext();
	tagRefreshRequest++;
	tagSaving.value = true;
	try {
		const updated = await misskeyApi('admin/article-tags/update', { action, name, newName });
		if (!isCurrentAction(context)) { tagsNeedRefresh = true; return; }
		tags.value = updated;
		tagsNeedRefresh = false;
	} catch (error) {
		if (!isCurrentAction(context)) { tagsNeedRefresh = true; return; }
		if (isAccountSessionErrorHandled(error)) return;
		const code = (error as { code?: string } | null)?.code;
		const updated = await misskeyApi('admin/meta').catch(() => null);
		if (!isCurrentAction(context)) { tagsNeedRefresh = true; return; }
		if (updated) { tags.value = updated.articleTags; tagsNeedRefresh = false; }
		const message = code === 'ARTICLE_TAG_ALREADY_EXISTS' ? i18n.ts._article.tagAlreadyExists
			: code === 'NO_SUCH_ARTICLE_TAG' && updated ? i18n.ts._article.tagNotFound
				: code === 'INVALID_ARTICLE_TAG' || code === 'TOO_MANY_ARTICLE_TAGS' ? i18n.ts._article.invalidTagSettings
					: i18n.ts.somethingHappened;
		os.toast(message, 'error');
	} finally {
		tagSaving.value = false;
		if (tagsNeedRefresh && !disposed && active.value) void refreshTags();
	}
}

async function save() {
	if (!active.value || disposed || saving.value || !form.modified.value || !valid.value) return;
	saving.value = true;
	try {
		form.state.articleCategories = form.state.articleCategories.map(category => ({ ...category, name: category.name.trim() }));
		await form.save();
		categoryConflict.value = false;
		instance.articleCategories = form.savedState.articleCategories.map(category => ({ ...category }));
		os.toast(i18n.ts.saved, 'success');
		await fetchInstance(true).catch(() => {});
	} catch (error) {
		if (!isAccountSessionErrorHandled(error)) {
			const conflict = (error as { code?: string } | null)?.code === 'ARTICLE_CATEGORIES_CONFLICT';
			if (conflict) categoryConflict.value = true;
			const message = conflict ? i18n.ts.preferenceSyncConflictTitle : i18n.ts.somethingHappened;
			os.toast(message, 'error');
		}
	} finally {
		saving.value = false;
	}
}

async function reloadCategories() {
	if (!active.value || disposed || saving.value) return;
	const context = actionContext();
	const version = categoryEditVersion;
	if (form.modified.value) {
		const { canceled } = await os.confirm({ type: 'warning', text: i18n.ts.leaveConfirm, okText: i18n.ts.reload });
		if (canceled || !isCurrentAction(context) || version !== categoryEditVersion || saving.value) return;
	}
	if (!isCurrentAction(context) || version !== categoryEditVersion || saving.value) return;
	saving.value = true;
	reloading.value = true;
	try {
		const current = await misskeyApi('admin/meta');
		if (!isCurrentAction(context) || version !== categoryEditVersion) return;
		dismissCategoryDialog();
		form.savedState.articleCategories = current.articleCategories.map(({ id, name }) => ({ id, name }));
		form.state.articleCategories = current.articleCategories.map(({ id, name }) => ({ id, name }));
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
	title: props.section === 'tags' ? i18n.ts._article.tags : i18n.ts._article.categories,
	icon: props.section === 'tags' ? 'ti ti-hash' : 'ti ti-category',
}));
</script>

<style lang="scss" module>
.description {
	margin: 0;
	color: var(--MI_THEME-fgTransparentWeak);
}

.categoryEditor {
	padding: var(--MI-margin);
}

.remove {
	color: var(--MI_THEME-error);
}

.tagCount {
	color: var(--MI_THEME-fgTransparentWeak);
}
</style>

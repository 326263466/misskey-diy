<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<PageWithHeader v-model:tab="tab" contentCard :actions="headerActions" :tabs="headerTabs">
	<div class="_pageBody">
		<div class="jqqmcavi">
			<MkButton v-if="pageId && author != null" class="button" inline type="routerLink" :to="`/@${ author.username }/pages/${ currentName }`"><i class="ti ti-external-link"></i> {{ i18n.ts._pages.viewPage }}</MkButton>
			<MkButton v-if="!readonly" inline primary class="button" :disabled="pendingAction !== null || !validTextFields" @click="save"><i class="ti ti-device-floppy"></i> {{ i18n.ts.save }}</MkButton>
			<MkButton v-if="pageId" inline class="button" :disabled="pendingAction !== null" @click="duplicate"><i class="ti ti-copy"></i> {{ i18n.ts.duplicate }}</MkButton>
			<MkButton v-if="pageId && !readonly" inline class="button" danger :disabled="pendingAction !== null" @click="del"><i class="ti ti-trash"></i> {{ i18n.ts.delete }}</MkButton>
		</div>

		<div v-if="tab === 'settings'">
			<div class="_gaps_m">
				<MkInput v-model="title" :counterMaxLength="Misskey.CONTENT_LIMITS.articleTitle">
					<template #label>{{ i18n.ts._pages.title }}</template>
				</MkInput>

				<MkInput v-model="summary" :counterMaxLength="Misskey.CONTENT_LIMITS.articleSummary">
					<template #label>{{ i18n.ts._pages.summary }}</template>
				</MkInput>

				<MkInput v-model="name" :maxLength="256">
					<template #prefix>{{ url }}/@{{ author?.username ?? '???' }}/pages/</template>
					<template #label>{{ i18n.ts._pages.url }}</template>
				</MkInput>

				<MkSwitch v-model="alignCenter">{{ i18n.ts._pages.alignCenter }}</MkSwitch>

				<MkSelect v-model="font" :items="fontDef">
					<template #label>{{ i18n.ts._pages.font }}</template>
				</MkSelect>

				<MkSwitch v-model="hideTitleWhenPinned">{{ i18n.ts._pages.hideTitleWhenPinned }}</MkSwitch>

				<div class="eyeCatch">
					<MkButton v-if="eyeCatchingImageId == null && !readonly" @click="setEyeCatchingImage"><i class="ti ti-plus"></i> {{ i18n.ts._pages.eyeCatchingImageSet }}</MkButton>
					<div v-else-if="eyeCatchingImage">
						<img :src="eyeCatchingImage.url" :alt="eyeCatchingImage.name" style="max-width: 100%;"/>
						<MkButton v-if="!readonly" @click="removeEyeCatchingImage()"><i class="ti ti-trash"></i> {{ i18n.ts._pages.eyeCatchingImageRemove }}</MkButton>
					</div>
				</div>
			</div>
		</div>

		<div v-else-if="tab === 'contents'">
			<div :class="$style.contents">
				<XBlocks v-model="content" class="content"/>
				<span class="_inputCounter" :class="{ _inputCounterOver: contentLength > Misskey.CONTENT_LIMITS.articleText }">{{ contentLength }}/{{ Misskey.CONTENT_LIMITS.articleText }}</span>

				<MkButton v-if="!readonly" rounded class="add" @click="add()"><i class="ti ti-plus"></i></MkButton>
			</div>
		</div>
	</div>
</PageWithHeader>
</template>

<script lang="ts" setup>
import { computed, inject, onActivated, onBeforeUnmount, onDeactivated, provide, watch, ref } from 'vue';
import * as Misskey from 'misskey-js';
import { url } from '@@/js/config.js';
import XBlocks from './page-editor.blocks.vue';
import { genId } from '@/utility/id.js';
import MkButton from '@/components/MkButton.vue';
import MkSelect from '@/components/MkSelect.vue';
import MkSwitch from '@/components/MkSwitch.vue';
import MkInput from '@/components/MkInput.vue';
import * as os from '@/os.js';
import { misskeyApi } from '@/utility/misskey-api.js';
import { selectFile } from '@/utility/drive.js';
import { i18n } from '@/i18n.js';
import { definePage } from '@/page.js';
import { $i } from '@/i.js';
import { mainRouter } from '@/router.js';
import { useMkSelect } from '@/composables/use-mkselect.js';
import { getPageBlockList } from '@/pages/page-editor/common.js';
import { isArticle } from '@/utility/article.js';
import { deepClone } from '@/utility/clone.js';
import { deepEqual } from '@/utility/deep-equal.js';
import { DI } from '@/di.js';

const props = defineProps<{
	initPageId?: string;
	initPageName?: string;
	initUser?: string;
}>();

const tab = ref('settings');
const author = ref<Misskey.entities.User | null>($i);
const readonly = ref(false);
const page = ref<Misskey.entities.Page | null>(null);
const pageId = ref<string | null>(null);
const currentName = ref<string | null>(null);
const title = ref('');
const summary = ref<string | null>(null);
const name = ref(Date.now().toString());
const validTextFields = computed(() => name.value.trim() !== '' && Array.from(name.value.trim()).length <= 256 &&
	(title.value === page.value?.title || Array.from(title.value.trim()).length <= Misskey.CONTENT_LIMITS.articleTitle) &&
	(summary.value === page.value?.summary || Array.from(summary.value ?? '').length <= Misskey.CONTENT_LIMITS.articleSummary));
const eyeCatchingImage = ref<Misskey.entities.DriveFile | null>(null);
const eyeCatchingImageId = ref<string | null>(null);
const {
	model: font,
	def: fontDef,
} = useMkSelect({
	items: [
		{ label: i18n.ts._pages.fontSansSerif, value: 'sans-serif' },
		{ label: i18n.ts._pages.fontSerif, value: 'serif' },
	],
	initialValue: 'sans-serif',
});
const content = ref<Misskey.entities.Page['content']>([]);
const contentText = computed(() => collectText(content.value));
const contentLength = computed(() => Array.from(contentText.value).length);
const alignCenter = ref(false);
const hideTitleWhenPinned = ref(false);
const pendingAction = ref<'save' | 'duplicate' | 'delete' | null>(null);
const pageActive = inject(DI.pageActive, ref(true));
let active = true;
let pageGeneration = 0;
watch(pageActive, value => { if (!value) pageGeneration++; }, { flush: 'sync' });
watch(() => [props.initPageId, props.initPageName, props.initUser], () => { pageGeneration++; }, { flush: 'sync' });
onActivated(() => { active = true; });
onDeactivated(() => { active = false; pageGeneration++; });
onBeforeUnmount(() => { active = false; pageGeneration++; });

function isCurrent(generation: number) {
	return active && pageActive.value && generation === pageGeneration;
}

provide('readonly', readonly.value);

watch(eyeCatchingImageId, async () => {
	if (eyeCatchingImageId.value == null) {
		eyeCatchingImage.value = null;
	} else {
		eyeCatchingImage.value = await misskeyApi('drive/files/show', {
			fileId: eyeCatchingImageId.value,
		});
	}
});

function getSaveOptions() {
	return {
		title: title.value === page.value?.title ? title.value : title.value.trim(),
		name: name.value.trim(),
		summary: summary.value,
		font: font.value,
		script: '',
		hideTitleWhenPinned: hideTitleWhenPinned.value,
		alignCenter: alignCenter.value,
		content: deepClone(content.value),
		variables: [],
		eyeCatchingImageId: eyeCatchingImageId.value,
	} satisfies Misskey.entities.PagesCreateRequest;
}

function collectText(blocks: Misskey.entities.Page['content']): string {
	return blocks.map(block => ('text' in block && typeof block.text === 'string' ? block.text : '') +
		('children' in block && Array.isArray(block.children) ? collectText(block.children) : '')).join('');
}

async function save() {
	if (pendingAction.value !== null || readonly.value || !validTextFields.value || !active || !pageActive.value) return;
	if (contentLength.value > Misskey.CONTENT_LIMITS.articleText && contentText.value !== collectText(page.value?.content ?? [])) {
		os.toast(i18n.tsx.inputTooLong({ limit: Misskey.CONTENT_LIMITS.articleText }), 'error');
		return;
	}
	const options = getSaveOptions();
	const draft = deepClone(options);
	const id = pageId.value;
	const target = [props.initPageId, props.initPageName, props.initUser];
	const generation = pageGeneration;
	pendingAction.value = 'save';
	try {
		if (id) {
			await os.apiWithDialog('pages/update', { pageId: id, ...options }, undefined, {
				'2298a392-d4a1-44c5-9ebb-ac1aeaa5a9ab': { title: i18n.ts.somethingHappened, text: i18n.ts._pages.nameAlreadyExists },
			});
			if (!deepEqual(target, [props.initPageId, props.initPageName, props.initUser])) return;
			currentName.value = options.name;
			if (page.value) page.value = { ...page.value, ...options } as Misskey.entities.Page;
		} else {
			const created = await os.apiWithDialog('pages/create', { ...options }, undefined, {
				'4650348e-301c-499a-83c9-6aa988c66bc1': { title: i18n.ts.somethingHappened, text: i18n.ts._pages.nameAlreadyExists },
			});
			if (!deepEqual(target, [props.initPageId, props.initPageName, props.initUser])) return;
			const unchanged = deepEqual(getSaveOptions(), draft);
			page.value = created;
			pageId.value = created.id;
			currentName.value = created.name;
			if (!isCurrent(generation)) return;
			if (unchanged) {
				mainRouter.replace('/pages/edit/:initPageId', { params: { initPageId: created.id } });
			}
		}
		if (isCurrent(generation)) os.toast(i18n.ts.saved, 'success');
	} catch {
		// apiWithDialog 已提示错误，保留当前草稿以便重试。
	} finally {
		pendingAction.value = null;
	}
}

async function del() {
	if (pendingAction.value !== null || !pageId.value || readonly.value || !active || !pageActive.value) return;
	const id = pageId.value;
	const generation = pageGeneration;
	pendingAction.value = 'delete';
	try {
		const { canceled } = await os.confirm({ type: 'warning', text: i18n.tsx.deleteAreYouSure({ x: title.value.trim() }) });
		if (canceled || !isCurrent(generation)) return;
		await os.apiWithDialog('pages/delete', { pageId: id });
		if (!isCurrent(generation)) return;
		os.toast(i18n.ts.deleteSucceeded, 'success');
		mainRouter.replace('/pages');
	} catch {
		// apiWithDialog 已提示错误。
	} finally {
		pendingAction.value = null;
	}
}

async function duplicate() {
	if (pendingAction.value !== null || !pageId.value || !active || !pageActive.value) return;
	const draft = getSaveOptions();
	const options = { ...draft, title: i18n.tsx._pages.duplicateTitle({ title: title.value }).trim(), name: (name.value + '-copy').trim() };
	if (options.name === '' || Array.from(options.title).length > Misskey.CONTENT_LIMITS.articleTitle || Array.from(options.summary ?? '').length > Misskey.CONTENT_LIMITS.articleSummary || Array.from(options.name).length > 256 || contentLength.value > Misskey.CONTENT_LIMITS.articleText) {
		os.toast(i18n.ts._article.invalidArticle, 'error');
		return;
	}
	const generation = pageGeneration;
	pendingAction.value = 'duplicate';
	try {
		const created = await os.apiWithDialog('pages/create', { ...options }, undefined, {
			'4650348e-301c-499a-83c9-6aa988c66bc1': { title: i18n.ts.somethingHappened, text: i18n.ts._pages.nameAlreadyExists },
		});
		if (!isCurrent(generation)) return;
		os.toast(i18n.ts.created, 'success');
		if (!deepEqual(getSaveOptions(), draft)) return;
		mainRouter.push('/pages/edit/:initPageId', { params: { initPageId: created.id } });
	} catch {
		// 副本失败不改原稿，也不切换编辑目标。
	} finally {
		pendingAction.value = null;
	}
}

async function add() {
	const { canceled, result: type } = await os.select({
		title: i18n.ts._pages.chooseBlock,
		items: getPageBlockList(),
	});
	if (canceled || type == null) return;

	const id = genId();

	// TODO: page-editor.el.section.vueのと共通化
	if (type === 'text') {
		content.value.push({
			id,
			type,
			text: '',
		});
	} else if (type === 'section') {
		content.value.push({
			id,
			type,
			title: '',
			children: [],
		});
	} else if (type === 'image') {
		content.value.push({
			id,
			type,
			fileId: null,
		});
	} else if (type === 'note') {
		content.value.push({
			id,
			type,
			detailed: false,
			note: null,
		});
	}
}

function setEyeCatchingImage(ev: PointerEvent) {
	selectFile({
		anchorElement: ev.currentTarget ?? ev.target,
		multiple: false,
	}).then(file => {
		if (!file) return;
		eyeCatchingImageId.value = file.id;
	});
}

function removeEyeCatchingImage() {
	eyeCatchingImageId.value = null;
}

async function init() {
	if (props.initPageId) {
		page.value = await misskeyApi('pages/show', {
			pageId: props.initPageId,
		});
	} else if (props.initPageName && props.initUser) {
		page.value = await misskeyApi('pages/show', {
			name: props.initPageName,
			username: props.initUser,
		});
		readonly.value = true;
	}

	if (page.value) {
		if (isArticle(page.value) && !readonly.value) {
			mainRouter.replace('/articles/edit/:articleId', { params: { articleId: page.value.id } });
			return;
		}
		author.value = page.value.user;
		pageId.value = page.value.id;
		title.value = page.value.title;
		name.value = page.value.name;
		currentName.value = page.value.name;
		summary.value = page.value.summary;
		font.value = page.value.font;
		hideTitleWhenPinned.value = page.value.hideTitleWhenPinned;
		alignCenter.value = page.value.alignCenter;
		content.value = deepClone(page.value.content);
		eyeCatchingImageId.value = page.value.eyeCatchingImageId;
	} else {
		const id = genId();
		content.value = [{
			id,
			type: 'text',
			text: 'Hello World!',
		}];
	}
}

init();

const headerActions = computed(() => []);

const headerTabs = computed(() => [{
	key: 'settings',
	title: i18n.ts._pages.pageSetting,
	icon: 'ti ti-settings',
}, {
	key: 'contents',
	title: i18n.ts._pages.contents,
	icon: 'ti ti-note',
}]);

definePage(() => ({
	title: props.initPageId ? i18n.ts._pages.editPage
	: props.initPageName && props.initUser ? i18n.ts._pages.readPage
	: i18n.ts._pages.newPage,
	icon: 'ti ti-pencil',
}));
</script>

<style lang="scss" module>
.contents {
	position: relative;
	&:global {
		> .add {
			margin: 16px auto 0 auto;
		}
	}
}
</style>

<style lang="scss" scoped>
.jqqmcavi {
	margin-bottom: 16px;

	> .button {
		& + .button {
			margin-left: 8px;
		}
	}
}

.gwbmwxkm {
	position: relative;

	> header {
		> .title {
			z-index: 1;
			margin: 0;
			padding: 0 16px;
			line-height: 42px;
			font-size: 0.9em;
			font-weight: bold;
			box-shadow: 0 1px rgba(#000, 0.07);

			> i {
				margin-right: 6px;
			}

			&:empty {
				display: none;
			}
		}

		> .buttons {
			position: absolute;
			z-index: 2;
			top: 0;
			right: 0;

			> button {
				padding: 0;
				width: 42px;
				font-size: 0.9em;
				line-height: 42px;
			}
		}
	}

	> section {
		padding: 0 32px 32px 32px;

		@media (max-width: 500px) {
			padding: 0 16px 16px 16px;
		}

		> .view {
			display: inline-block;
			margin: 16px 0 0 0;
			font-size: 14px;
		}

		> .content {
			margin-bottom: 16px;
		}

		> .eyeCatch {
			margin-bottom: 16px;

			> div {
				> img {
					max-width: 100%;
				}
			}
		}
	}
}

.qmuvgica {
	padding: 16px;

	> .variables {
		margin-bottom: 16px;
	}

	> .add {
		margin-bottom: 16px;
	}
}
</style>

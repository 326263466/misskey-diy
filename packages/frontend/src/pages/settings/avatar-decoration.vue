<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<SearchMarker path="/settings/avatar-decoration" :label="i18n.ts.avatarDecorations" :keywords="['avatar', 'icon', 'decoration']" icon="ti ti-sparkles">
	<div>
		<div v-if="!loading && !loadError" class="_gaps">
			<MkAvatar :class="$style.avatar" :user="$i" forceShowDecoration/>

			<div v-if="$i.avatarDecorations.length > 0" :class="$style.current" class="_gaps_s">
				<div>{{ i18n.ts.inUse }}</div>

				<div :class="$style.decorations">
					<XDecoration
						v-for="(avatarDecoration, i) in $i.avatarDecorations"
						:decoration="avatarDecorations.find(d => d.id === avatarDecoration.id) ?? { id: '', url: '', name: '?', roleIdsThatCanBeUsedThisDecoration: [] }"
						:angle="avatarDecoration.angle"
						:flipH="avatarDecoration.flipH"
						:offsetX="avatarDecoration.offsetX"
						:offsetY="avatarDecoration.offsetY"
						:active="true"
						@click="openAttachedDecoration(i)"
					/>
				</div>

				<MkButton danger @click="detachAllDecorations">{{ i18n.ts.detachAll }}</MkButton>
			</div>
			<MkFoldableSection v-for="category in Object.keys(visibleDecorations)" :key="category" :expanded="true">
				<template #header>{{ category || i18n.ts.uncategorized }}</template>
				<div :class="$style.decorations">
					<XDecoration
						v-for="avatarDecoration in visibleDecorations[category]"
						:key="avatarDecoration.id"
						:decoration="avatarDecoration"
						@click="openDecoration(avatarDecoration)"
					/>
				</div>
			</MkFoldableSection>
			<template v-if="visibleCount < orderedDecorations.length">
				<div v-if="!rendering && active && pageActive" v-appear.scroll="revealDecorations" :class="$style.sentinel" aria-hidden="true"></div>
				<MkButton :disabled="rendering || !active || !pageActive" @click="revealDecorations">{{ i18n.ts.loadMore }}</MkButton>
			</template>
		</div>
		<MkError v-else-if="loadError" @retry="load"/>
		<div v-else>
			<MkLoading/>
		</div>
	</div>
</SearchMarker>
</template>

<script lang="ts" setup>
import { ref, defineAsyncComponent, computed, inject, nextTick, onActivated, onBeforeUnmount, onDeactivated, shallowRef } from 'vue';
import * as Misskey from 'misskey-js';
import XDecoration from './avatar-decoration.decoration.vue';
import MkButton from '@/components/MkButton.vue';
import MkFoldableSection from '@/components/MkFoldableSection.vue';
import * as os from '@/os.js';
import { misskeyApi } from '@/utility/misskey-api.js';
import { i18n } from '@/i18n.js';
import { ensureSignin } from '@/i.js';
import { updateCurrentAccount } from '@/accounts.js';
import { definePage } from '@/page.js';
import { groupAvatarDecorations } from '@/utility/group-avatar-decorations.js';
import { enqueueProfileSave } from '@/utility/profile-save.js';
import { DI } from '@/di.js';

const XDialog = defineAsyncComponent(() => import('./avatar-decoration.dialog.vue'));
const $i = ensureSignin();

const loading = ref(false);
const loadError = ref(false);
const avatarDecorations = shallowRef<Misskey.entities.GetAvatarDecorationsResponse>([]);
const groupedDecorations = computed(() => groupAvatarDecorations(avatarDecorations.value));
const orderedDecorations = computed(() => Object.values(groupedDecorations.value).flat());
const batchSize = 24;
const visibleCount = ref(batchSize);
// 先按完整分类排序，续显只追加卡片，不把新项插到已浏览的位置。
const visibleDecorations = computed(() => groupAvatarDecorations(orderedDecorations.value.slice(0, visibleCount.value)));
const rendering = ref(false);
const active = ref(true);
const pageActive = inject(DI.pageActive, ref(true));
let disposed = false;

async function load() {
	if (loading.value || disposed) return;
	loading.value = true;
	loadError.value = false;
	try {
		const result = await misskeyApi('get-avatar-decorations');
		if (disposed) return;
		avatarDecorations.value = result;
		visibleCount.value = batchSize;
	} catch {
		if (!disposed) loadError.value = true;
	} finally {
		if (!disposed) loading.value = false;
	}
}

async function revealDecorations() {
	if (disposed || !active.value || !pageActive.value || rendering.value || loading.value || loadError.value) return;
	rendering.value = true;
	visibleCount.value = Math.min(orderedDecorations.value.length, visibleCount.value + batchSize);
	await nextTick();
	if (!disposed) rendering.value = false;
}

void load();
onActivated(() => { active.value = true; });
onDeactivated(() => { active.value = false; });
onBeforeUnmount(() => { disposed = true; active.value = false; });

let dialogOpen = false;

function openAttachedDecoration(index: number) {
	openDecoration(avatarDecorations.value.find(d => d.id === $i.avatarDecorations[index].id) ?? { id: '', url: '', name: '?', roleIdsThatCanBeUsedThisDecoration: [] }, index);
}

async function openDecoration(avatarDecoration: {
	id: string;
	url: string;
	name: string;
	roleIdsThatCanBeUsedThisDecoration: string[];
	scale?: number;
}, index?: number) {
	// 弹窗组件异步加载，遮罩出现前连点会打开多个。
	if (dialogOpen) return;
	dialogOpen = true;
	const originalDecorations = JSON.stringify($i.avatarDecorations);

	function canEditAttachedDecoration(): boolean {
		if (JSON.stringify($i.avatarDecorations) === originalDecorations) return true;
		// The dialog index may now identify a different decoration. Ask for a fresh edit.
		void os.alert({ type: 'error', title: i18n.ts.error, text: i18n.ts.tryAgain });
		return false;
	}

	const { dispose } = os.popup(XDialog, {
		decoration: avatarDecoration,
		usingIndex: index ?? null,
	}, {
		'attach': async (payload, complete) => {
			await saveDecoration(async () => {
				const decoration = {
					id: avatarDecoration.id,
					url: avatarDecoration.url,
					angle: payload.angle,
					flipH: payload.flipH,
					offsetX: payload.offsetX,
					offsetY: payload.offsetY,
				};
				const user = await os.apiWithDialog('i/update', {
					avatarDecorations: [decoration],
				});
				updateCurrentAccount({ avatarDecorations: user.avatarDecorations });
				return true;
			}, complete);
		},
		'update': async (payload, complete) => {
			await saveDecoration(async () => {
				if (!canEditAttachedDecoration()) return false;
				const decoration = {
					id: avatarDecoration.id,
					url: avatarDecoration.url,
					angle: payload.angle,
					flipH: payload.flipH,
					offsetX: payload.offsetX,
					offsetY: payload.offsetY,
				};
				const update = [...$i.avatarDecorations];
				update[index!] = decoration;
				const user = await os.apiWithDialog('i/update', {
					avatarDecorations: update,
				});
				updateCurrentAccount({ avatarDecorations: user.avatarDecorations });
				return true;
			}, complete);
		},
		'detach': async (complete) => {
			await saveDecoration(async () => {
				if (!canEditAttachedDecoration()) return false;
				const update = [...$i.avatarDecorations];
				update.splice(index!, 1);
				const user = await os.apiWithDialog('i/update', {
					avatarDecorations: update,
				});
				updateCurrentAccount({ avatarDecorations: user.avatarDecorations });
				return true;
			}, complete);
		},
		closed: () => {
			dispose();
			dialogOpen = false;
		},
	});
}

async function saveDecoration(save: () => Promise<boolean>, complete?: (saved: boolean) => void) {
	let result: boolean;
	try {
		result = await enqueueProfileSave(save);
	} catch {
		// apiWithDialog 已显示错误，保留编辑内容供重试。
		complete?.(false);
		return;
	}
	complete?.(result);
	if (result) os.toast(i18n.ts.saved, 'success');
}

function detachAllDecorations() {
	os.confirm({
		type: 'warning',
		text: i18n.ts.areYouSure,
	}).then(async ({ canceled }) => {
		if (canceled) return;
		await enqueueProfileSave(async () => {
			const user = await os.apiWithDialog('i/update', {
				avatarDecorations: [],
			});
			updateCurrentAccount({ avatarDecorations: user.avatarDecorations });
		}).then(() => {
			os.toast(i18n.ts.removed, 'success');
		}, () => {}); // 失败提示由 apiWithDialog 处理
	});
}

definePage(() => ({
	title: i18n.ts.avatarDecorations,
	icon: 'ti ti-sparkles',
}));
</script>

<style lang="scss" module>
.sentinel { height: 1px; }

.avatar {
	display: inline-block;
	width: 72px;
	height: 72px;
	margin: 16px auto;
}

.current {
	background: var(--MI_THEME-panel);
	padding: var(--MI-cardPadding);
	border-radius: var(--MI-radius);
}

.decorations {
	display: grid;
	grid-template-columns: repeat(auto-fill, minmax(min(140px, 100%), 1fr));
	grid-gap: 12px;
}
</style>

<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<div :class="[$style.root, { [$style.inWindow]: inWindow }]">
	<MkDrive :initialFolder="routeFolder" :canGoBack="router.canGoBack.value" :autoHeight="!inWindow" contentCard controlledNavigation @cd="folder = $event" @navigate="navigateFolder" @openFile="openFile" @back="goBack">
		<template #content>
			<NestedRouterView :initialRoute="initialRoute"/>
		</template>
	</MkDrive>
</div>
</template>

<script lang="ts" setup>
import { computed, inject, ref, shallowRef, watch } from 'vue';
import type * as Misskey from 'misskey-js';
import type { PathResolvedResult } from '@/lib/nirax.js';
import MkDrive from '@/components/MkDrive.vue';
import { i18n } from '@/i18n.js';
import { navigationIcons } from '@/navigation-icons.js';
import { definePage } from '@/page.js';
import { useRouter } from '@/router.js';

const router = useRouter();
const inWindow = inject('inWindow', false);

function isDriveRoute(resolved: PathResolvedResult) {
	return resolved.route.path === '/my' && resolved.child?.route.path === '/drive';
}

// 使用完整父路由，让文件网格切换时保留文件夹导航和工具栏。
const initialRoute = isDriveRoute(router.current) ? router.current : router.resolve('/my/drive')!;
const currentRoute = shallowRef(initialRoute);
const routeFolder = computed(() => {
	const folderId = currentRoute.value.child?.child?.props.get('folder');
	return typeof folderId === 'string' ? folderId : null;
});

watch(router.currentRef, resolved => {
	if (isDriveRoute(resolved)) currentRoute.value = resolved;
}, { flush: 'sync' });

const folder = ref<Misskey.entities.DriveFolder | null>(null);

// 只有用户点击写入历史；请求完成和浏览器前进后退只同步内容。
function navigateFolder(folderId: string | null) {
	const resolved = router.currentRef.value;
	if (!isDriveRoute(resolved)) return;
	const currentPath = resolved._parsedRoute.fullPath.split(/[?#]/)[0];
	const path = folderId ? `/my/drive/folder/${encodeURIComponent(folderId)}` : '/my/drive';
	if (currentPath === path) return;
	if (folderId) router.push('/my/drive/folder/:folder', { params: { folder: folderId } });
	else router.push('/my/drive');
}

function goBack() {
	if (!isDriveRoute(router.currentRef.value)) return;
	if (router.canGoBack.value) router.back();
	else if (folder.value != null) {
		const parentId = folder.value.parentId;
		if (parentId) router.replace('/my/drive/folder/:folder', { params: { folder: parentId } });
		else router.replace('/my/drive');
	}
}

function openFile(file: Misskey.entities.DriveFile) {
	if (!isDriveRoute(router.currentRef.value)) return;
	router.push('/my/drive/file/:fileId', { params: { fileId: file.id } });
}

definePage(() => ({
	title: folder.value ? folder.value.name : i18n.ts.drive,
	documentTitle: routeFolder.value ? folder.value?.id === routeFolder.value ? folder.value.name : null : undefined,
	icon: navigationIcons.drive,
	hideHeader: true,
}), { titleForChildren: true });
</script>

<style lang="scss" module>
.root {
	min-height: 0;
}

.root:not(.inWindow) {
	--MI-pageStickyOffset: var(--MI-pageScrollReach, 0px);
}

.inWindow {
	height: calc(100cqh - var(--MI-pageBottomInset, var(--MI-pageGap)));
}
</style>

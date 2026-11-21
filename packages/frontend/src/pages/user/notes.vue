<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<div class="_pageBody">
	<div>
		<MkStickyContainer>
			<template #header>
				<div :class="{ [$style.tabBar]: toolbarTarget == null }">
					<MkPaginationControl :paginator="tab === 'featured' ? featuredPaginator : notesPaginator" :card="toolbarTarget == null" :toolbarTarget="toolbarTarget">
						<template #header>
							<MkTabs
								v-model:tab="tab"
								:tabs="[
									{ key: 'featured', title: i18n.ts.featured },
									{ key: 'notes', title: i18n.ts.notes },
									{ key: 'all', title: i18n.ts.all },
									{ key: 'files', title: i18n.ts.withFiles },
								]"
							/>
						</template>
					</MkPaginationControl>
				</div>
			</template>
			<MkNotesTimeline v-if="tab === 'featured'" :noGap="true" :paginator="featuredPaginator" :withControl="false" :plain="plain" :class="{ [$style.tl]: !plain }" pageEmpty/>
			<MkNotesTimeline v-else :noGap="true" :paginator="notesPaginator" :withControl="false" :plain="plain" :class="{ [$style.tl]: !plain }" pageEmpty/>
		</MkStickyContainer>
	</div>
</div>
</template>

<script lang="ts" setup>
import { ref, computed, markRaw } from 'vue';
import * as Misskey from 'misskey-js';
import MkNotesTimeline from '@/components/MkNotesTimeline.vue';
import MkPaginationControl from '@/components/MkPaginationControl.vue';
import MkTabs from '@/components/MkTabs.vue';
import { i18n } from '@/i18n.js';
import { Paginator } from '@/utility/paginator.js';

const props = withDefaults(defineProps<{
	user: Misskey.entities.UserDetailed;
	toolbarTarget?: HTMLElement | null;
	plain?: boolean;
}>(), {
	toolbarTarget: null,
	plain: false,
});

const tab = ref<'featured' | 'notes' | 'all' | 'files'>('all');

const featuredPaginator = markRaw(new Paginator('users/featured-notes', {
	limit: 10,
	params: {
		userId: props.user.id,
	},
}));

const notesPaginator = markRaw(new Paginator('users/notes', {
	limit: 10,
	computedParams: computed(() => ({
		userId: props.user.id,
		withRenotes: tab.value === 'all',
		withReplies: tab.value === 'all',
		withChannelNotes: tab.value === 'all',
		withFiles: tab.value === 'files',
	})),
}));

</script>

<style lang="scss" module>
.tabBar {
	padding-bottom: calc(var(--MI-margin) / 2);
	background: var(--MI_THEME-bg);
}

.tl {
	background: var(--MI_THEME-bg);
	border-radius: var(--MI-radius);
	overflow: clip;
}
</style>

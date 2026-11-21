<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<MkStickyContainer :class="$style.root">
	<template #header>
		<MkPageHeader hideTitle embedded>
			<template #actions>
				<MkPaginationControl :paginator="tab === 'featured' ? featuredPaginator : notesPaginator" inHeader style="width: 100%;">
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
			</template>
		</MkPageHeader>
	</template>
	<MkNotesTimeline v-if="tab === 'featured'" :noGap="true" :paginator="featuredPaginator" :pullToRefresh="false" :withControl="false"/>
	<MkNotesTimeline v-else :noGap="true" :paginator="notesPaginator" :pullToRefresh="false" :withControl="false"/>
</MkStickyContainer>
</template>

<script lang="ts" setup>
import { ref, computed, markRaw } from 'vue';
import * as Misskey from 'misskey-js';
import MkNotesTimeline from '@/components/MkNotesTimeline.vue';
import MkPaginationControl from '@/components/MkPaginationControl.vue';
import MkTabs from '@/components/MkTabs.vue';
import { i18n } from '@/i18n.js';
import { Paginator } from '@/utility/paginator.js';

const props = defineProps<{
	user: Misskey.entities.UserDetailed;
}>();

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

defineExpose({
	reload: () => (tab.value === 'featured' ? featuredPaginator : notesPaginator).reload(),
});
</script>

<style lang="scss" module>
.root {
	border-radius: var(--MI-radius);
	overflow: clip;
}
</style>

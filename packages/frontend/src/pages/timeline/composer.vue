<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<section ref="section" class="_panel" :class="$style.composer" :aria-label="i18n.ts._postForm.post" data-testid="timeline-composer">
	<MkPostForm :key="revision" ref="form" v-bind="context" :resumeDraft="resumeDraft" :fixed="!contextual" :timelineComposer="primary" :sessionPersisted="persisted" freezeAfterPosted @sessionChange="save" @posted="reset" @cancel="cancel" @esc="contextual && cancel()"/>
</section>
</template>

<script lang="ts" setup>
import { computed, inject, nextTick, ref, shallowRef, useTemplateRef, watch } from 'vue';
import type { PostFormProps } from '@/types/post-form.js';
import type { PostComposerDraft } from '@/utility/post-composer-session.js';
import MkPostForm from '@/components/MkPostForm.vue';
import { DI } from '@/di.js';
import { i18n } from '@/i18n.js';
import { mainRouter, useRouter } from '@/router.js';
import { deepEqual } from '@/utility/deep-equal.js';
import { clearPostComposerSession, readPostComposerSession, savePostComposerSession, timelinePostRequest } from '@/utility/post-composer-session.js';

const props = defineProps<{ accountId: string }>();
const primary = useRouter() === mainRouter;
const active = inject(DI.pageActive, ref(true));
const saved = primary ? readPostComposerSession(props.accountId) : null;
const context = shallowRef<PostFormProps>(saved?.props ?? {});
const resumeDraft = shallowRef(saved?.draft);
const contextual = computed(() => Object.values(context.value).some(value => value != null));
const persisted = ref(false);
const revision = ref(0);
const section = useTemplateRef('section');
const form = useTemplateRef('form');
let deciding = false;

function save(draft: PostComposerDraft) {
	if (primary) persisted.value = savePostComposerSession(props.accountId, { props: context.value, draft });
}

function reset(next: PostFormProps = {}) {
	if (primary) clearPostComposerSession(props.accountId);
	context.value = next;
	resumeDraft.value = undefined;
	persisted.value = false;
	revision.value++;
}

async function switchTo(next: PostFormProps): Promise<boolean> {
	if (deciding || !form.value || !active.value) return false;
	deciding = true;
	try {
		if (!await form.value.canClose(false) || !active.value) return false;
		form.value?.abortUploader();
		reset(next);
		await nextTick();
		return true;
	} finally { deciding = false; }
}

function cancel() {
	void switchTo({});
}

watch([active, form, timelinePostRequest], async ([visible, editor, request]) => {
	if (!primary || !visible || !editor || !request) return;
	timelinePostRequest.value = null;
	if (Object.keys(request).length && !deepEqual({ ...request }, { ...context.value }) && !await switchTo(request)) return;
	if (active.value && !deciding) {
		section.value?.scrollIntoView({ block: 'nearest' });
		form.value?.focus();
	}
}, { immediate: true, flush: 'post' });
</script>

<style lang="scss" module>
.composer { margin-bottom: var(--MI-pageHeaderGap); }
</style>

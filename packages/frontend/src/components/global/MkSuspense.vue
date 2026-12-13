<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<!-- 加载完成后不再包一层 div，页面根组件才能直接占满路由容器并负责滚动 -->
<template v-if="!pending && resolved">
	<slot :result="result as T"></slot>
</template>
<div v-else-if="!pending">
	<div :class="$style.error">
		<slot name="error" :error="error">
			<div><i class="ti ti-alert-triangle"></i> {{ i18n.ts.somethingHappened }}</div>
			<div v-if="error">{{ JSON.stringify(error) }}</div>
			<MkButton inline style="margin-top: 16px;" @click="retry"><i class="ti ti-refresh"></i> {{ i18n.ts.retry }}</MkButton>
		</slot>
	</div>
</div>
<!-- 内容先挂载，加载节点在同一次更新末尾移除。 -->
<MkLoading v-if="pending" :page="page" :fillHeight="page" :data-content-loading="page ? '' : undefined"/>
</template>

<script lang="ts" setup generic="T extends unknown">
import { onBeforeUnmount, ref, watch } from 'vue';
import MkButton from '@/components/MkButton.vue';
import { i18n } from '@/i18n.js';

const props = defineProps<{
	p: () => Promise<T>;
	page?: boolean;
}>();

const emit = defineEmits<{
	(ev: 'resolved', result: T): void;
}>();

const pending = ref(true);
const resolved = ref(false);
const result = ref<T | null>(null);
const error = ref<unknown>(null);

let requestId = 0;

async function process() {
	const request = ++requestId;
	pending.value = true;
	resolved.value = false;
	error.value = null;
	try {
		const value = await props.p();
		if (request !== requestId) return;
		resolved.value = true;
		result.value = value;
		emit('resolved', value);
	} catch (cause) {
		if (request === requestId) error.value = cause;
	} finally {
		// 迟到的响应不能结束新请求的加载状态。
		if (request === requestId) pending.value = false;
	}
}

onBeforeUnmount(() => { requestId++; });

watch(() => props.p, () => {
	process();
}, {
	immediate: true,
});

const retry = () => {
	process();
};
</script>

<style lang="scss" module>
.error {
	padding: 16px;
	text-align: center;
}
</style>

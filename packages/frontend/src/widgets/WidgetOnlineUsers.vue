<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<div data-testid="mkw-onlineUsers" :class="[$style.root, { _panel: !widgetProps.transparent, [$style.pad]: !widgetProps.transparent }]">
	<span v-if="onlineUsersCount !== null" :class="$style.text">
		<I18n :src="i18n.ts.onlineUsersCount" textTag="span">
			<template #n><b style="color: #41b781;">{{ number(onlineUsersCount) }}</b></template>
		</I18n>
	</span>
	<MkLoading v-else-if="fetching" mini/>
	<MkError v-else-if="loadFailed" @retry="tick"/>
	<MkResult v-else type="empty"/>
</div>
</template>

<script lang="ts" setup>
import { ref } from 'vue';
import { useWidgetPropsManager } from './widget.js';
import type { WidgetComponentEmits, WidgetComponentExpose, WidgetComponentProps } from './widget.js';
import type { FormWithDefault, GetFormResultType } from '@/utility/form.js';
import { misskeyApiGet } from '@/utility/misskey-api.js';
import { useInterval } from '@@/js/use-interval.js';
import { i18n } from '@/i18n.js';
import number from '@/filters/number.js';

const name = 'onlineUsers';

const widgetPropsDef = {
	transparent: {
		type: 'boolean',
		label: i18n.ts._widgetOptions.transparent,
		default: true,
	},
} satisfies FormWithDefault;

type WidgetProps = GetFormResultType<typeof widgetPropsDef>;

const props = defineProps<WidgetComponentProps<WidgetProps>>();
const emit = defineEmits<WidgetComponentEmits<WidgetProps>>();

const { widgetProps, configure } = useWidgetPropsManager(name,
	widgetPropsDef,
	props,
	emit,
);

const onlineUsersCount = ref<number | null>(null);
const fetching = ref(true);
const loadFailed = ref(false);
let requestInProgress = false;

async function tick() {
	if (requestInProgress) return;
	requestInProgress = true;
	fetching.value = onlineUsersCount.value === null;
	loadFailed.value = false;
	try {
		const res = await misskeyApiGet('get-online-users-count');
		onlineUsersCount.value = res.count;
	} catch {
		loadFailed.value = true;
	} finally {
		fetching.value = false;
		requestInProgress = false;
	}
}

useInterval(tick, 1000 * 15, {
	immediate: true,
	afterMounted: true,
});

defineExpose<WidgetComponentExpose>({
	name,
	configure,
	id: props.widget ? props.widget.id : null,
});
</script>

<style lang="scss" module>
.root {
	text-align: center;

	&.pad {
		padding: var(--MI-cardPadding, 18px);
	}
}

.text {
	color: var(--MI_THEME-fgTransparentWeak);
}
</style>

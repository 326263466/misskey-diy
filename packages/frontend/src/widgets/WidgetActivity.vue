<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<MkContainer :showHeader="widgetProps.showHeader" :naked="widgetProps.transparent" data-testid="mkw-activity" class="mkw-activity">
	<template #icon><i class="ti ti-chart-line"></i></template>
	<template #header>{{ i18n.ts._widgets.activity }}</template>
	<template #func="{ buttonStyleClass }"><button class="_button _iconButton" :class="buttonStyleClass" @click="toggleView()"><i class="ti ti-selector"></i></button></template>

	<div>
		<template v-if="activity && activity.length > 0">
			<XCalendar v-show="widgetProps.view === 0" :activity="activity"/>
			<XChart v-show="widgetProps.view === 1" :activity="activity"/>
		</template>
		<MkLoading v-else-if="fetching"/>
		<MkError v-else-if="loadFailed" @retry="fetchActivity"/>
		<MkResult v-else type="empty"/>
	</div>
</MkContainer>
</template>

<script lang="ts" setup>
import { ref } from 'vue';
import { useWidgetPropsManager } from './widget.js';
import type { WidgetComponentProps, WidgetComponentEmits, WidgetComponentExpose } from './widget.js';
import XCalendar from './WidgetActivity.calendar.vue';
import XChart from './WidgetActivity.chart.vue';
import type { FormWithDefault, GetFormResultType } from '@/utility/form.js';
import { misskeyApiGet } from '@/utility/misskey-api.js';
import MkContainer from '@/components/MkContainer.vue';
import { ensureSignin } from '@/i.js';
import { i18n } from '@/i18n.js';

const $i = ensureSignin();

const name = 'activity';

const widgetPropsDef = {
	showHeader: {
		type: 'boolean',
		label: i18n.ts._widgetOptions.showHeader,
		default: true,
	},
	transparent: {
		type: 'boolean',
		label: i18n.ts._widgetOptions.transparent,
		default: false,
	},
	view: {
		type: 'number',
		default: 0,
		hidden: true,
	},
} satisfies FormWithDefault;

type WidgetProps = GetFormResultType<typeof widgetPropsDef>;

const props = defineProps<WidgetComponentProps<WidgetProps>>();
const emit = defineEmits<WidgetComponentEmits<WidgetProps>>();

const { widgetProps, configure, save } = useWidgetPropsManager(name,
	widgetPropsDef,
	props,
	emit,
);

const activity = ref<{
	total: number;
	notes: number;
	replies: number;
	renotes: number;
}[] | null>(null);
const fetching = ref(true);
const loadFailed = ref(false);
let requestInProgress = false;

const toggleView = () => {
	if (widgetProps.view === 1) {
		widgetProps.view = 0;
	} else {
		widgetProps.view++;
	}
	save();
};

async function fetchActivity() {
	if (requestInProgress) return;
	requestInProgress = true;
	fetching.value = !activity.value?.length;
	loadFailed.value = false;
	try {
		const res = await misskeyApiGet('charts/user/notes', {
			userId: $i.id,
			span: 'day',
			limit: 7 * 21,
		});
		activity.value = res.diffs.normal.map((_, i) => ({
			total: res.diffs.normal[i] + res.diffs.reply[i] + res.diffs.renote[i],
			notes: res.diffs.normal[i],
			replies: res.diffs.reply[i],
			renotes: res.diffs.renote[i],
		}));
	} catch {
		loadFailed.value = true;
	} finally {
		fetching.value = false;
		requestInProgress = false;
	}
}

void fetchActivity();

defineExpose<WidgetComponentExpose>({
	name,
	configure,
	id: props.widget ? props.widget.id : null,
});
</script>

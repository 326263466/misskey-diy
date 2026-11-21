<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<MkContainer :showHeader="widgetProps.showHeader" data-testid="mkw-federation" class="mkw-federation">
	<template #icon><i class="ti ti-whirl"></i></template>
	<template #header>{{ i18n.ts._widgets.federation }}</template>

	<div class="wbrkwalb">
		<TransitionGroup v-if="instances.length > 0" tag="div" :name="prefer.s.animation ? 'chart' : ''" class="instances">
			<div v-for="(instance, i) in instances" :key="instance.id" class="instance">
				<img :src="getInstanceIcon(instance)" alt=""/>
				<div class="body">
					<MkA class="a" :to="`/instance-info/${instance.host}`" behavior="window" :title="instance.host">{{ instance.host }}</MkA>
					<p>{{ instance.softwareName || '?' }} {{ instance.softwareVersion }}</p>
				</div>
				<MkMiniChart v-if="(charts[i]?.length ?? 0) > 1" class="chart" :src="charts[i]"/>
			</div>
		</TransitionGroup>
		<MkLoading v-else-if="fetching"/>
		<MkError v-else-if="loadFailed" @retry="fetchInstances"/>
		<MkResult v-else type="empty"/>
	</div>
</MkContainer>
</template>

<script lang="ts" setup>
import { ref } from 'vue';
import * as Misskey from 'misskey-js';
import { useInterval } from '@@/js/use-interval.js';
import { useWidgetPropsManager } from './widget.js';
import type { WidgetComponentEmits, WidgetComponentExpose, WidgetComponentProps } from './widget.js';
import type { FormWithDefault, GetFormResultType } from '@/utility/form.js';
import MkContainer from '@/components/MkContainer.vue';
import MkMiniChart from '@/components/MkMiniChart.vue';
import { misskeyApi, misskeyApiGet } from '@/utility/misskey-api.js';
import { i18n } from '@/i18n.js';
import { getProxiedImageUrlNullable } from '@/utility/media-proxy.js';
import { prefer } from '@/preferences.js';

const name = 'federation';

const widgetPropsDef = {
	showHeader: {
		type: 'boolean',
		label: i18n.ts._widgetOptions.showHeader,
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

const instances = ref<Misskey.entities.FederationInstance[]>([]);
const charts = ref<number[][]>([]);
const fetching = ref(true);
const loadFailed = ref(false);
let requestInProgress = false;

async function fetchInstances() {
	if (requestInProgress) return;
	requestInProgress = true;
	fetching.value = instances.value.length === 0;
	loadFailed.value = false;
	try {
		const fetchedInstances = await misskeyApi('federation/instances', {
			sort: '+latestRequestReceivedAt',
			pageSize: 5,
		});
		// 单项图表失败不阻断实例列表。
		const fetchedCharts = await Promise.all(fetchedInstances.items.map(i => misskeyApiGet('charts/instance', { host: i.host, limit: 16, span: 'hour' })
			.then(chart => chart.requests.received).catch(() => [])));
		instances.value = fetchedInstances.items;
		charts.value = fetchedCharts;
	} catch {
		loadFailed.value = true;
	} finally {
		fetching.value = false;
		requestInProgress = false;
	}
}

useInterval(fetchInstances, 1000 * 60, {
	immediate: true,
	afterMounted: true,
});

function getInstanceIcon(instance: Misskey.entities.FederationInstance): string {
	return getProxiedImageUrlNullable(instance.iconUrl, 'preview') ?? getProxiedImageUrlNullable(instance.faviconUrl, 'preview') ?? '/client-assets/dummy.png';
}

defineExpose<WidgetComponentExpose>({
	name,
	configure,
	id: props.widget ? props.widget.id : null,
});
</script>

<style lang="scss" scoped>
.wbrkwalb {
	$bodyTitleHieght: 18px;
	$bodyInfoHieght: 16px;

	overflow: hidden;

	> .instances {
		.chart-move {
			transition: transform 1s ease;
		}

		> .instance {
			display: flex;
			align-items: center;
				padding: 14px var(--MI-cardPadding, 18px);
				border-bottom: var(--MI-divider);

			> img {
				display: block;
				width: ($bodyTitleHieght + $bodyInfoHieght);
				height: ($bodyTitleHieght + $bodyInfoHieght);
				object-fit: cover;
				border-radius: 4px;
				margin-right: 8px;
			}

			> .body {
				flex: 1;
				overflow: hidden;
				font-size: 0.9em;
				color: var(--MI_THEME-fg);
				padding-right: 8px;

				> .a {
					display: block;
					width: 100%;
					white-space: nowrap;
					overflow: hidden;
					text-overflow: ellipsis;
					line-height: $bodyTitleHieght;
				}

				> p {
					margin: 0;
					font-size: 75%;
					color: var(--MI_THEME-fgTransparentWeak);
					line-height: $bodyInfoHieght;
					white-space: nowrap;
					overflow: hidden;
					text-overflow: ellipsis;
				}
			}

			> .chart {
				height: 30px;
			}
		}
	}
}
</style>

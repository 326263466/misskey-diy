<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<MkCustomStatusIcon v-if="status === 'custom'" :icon="icon"/>
<span v-else :class="[$style.root, $style[status], { [$style.plain]: plain }]" aria-hidden="true">
	<i :class="[glyph, $style.glyph]"></i>
</span>
</template>

<script lang="ts" setup>
import { computed } from 'vue';
import MkCustomStatusIcon from '@/components/MkCustomStatusIcon.vue';
import type { CustomStatusIcon, StatusIconStatus } from '@/utility/status-icons.js';

const props = defineProps<{
	status: StatusIconStatus;
	icon?: CustomStatusIcon | null;
	plain?: boolean;
}>();

const glyph = computed(() => {
	switch (props.status) {
		case 'online': return 'ti ti-circle-filled';
		case 'away': return 'ti ti-clock';
		case 'busy': return 'ti ti-minus';
		case 'doNotDisturb': return 'ti ti-ban';
		case 'invisible': return 'ti ti-eye-off';
		case 'offline': return 'ti ti-circle';
		default: return 'ti ti-dots';
	}
});
</script>

<style lang="scss" module>
.root {
	--MI-statusColor: var(--MI_THEME-fg);

	display: inline-flex;
	flex-shrink: 0;
	align-items: center;
	justify-content: center;
	// Consumers size this through --MI-statusIconSize so nothing can collide with the width.
	width: var(--MI-statusIconSize, 1em);
	aspect-ratio: 1 / 1;
	container-type: inline-size;
	border-radius: 50%;
	vertical-align: middle;
	color: color-mix(in srgb, var(--MI-statusColor) 15%, var(--MI_THEME-fg));
	background: color-mix(in srgb, var(--MI-statusColor) 18%, var(--MI_THEME-panel));
	line-height: 1;
}

.glyph {
	width: 70cqi;
	height: 70cqi;
	font-size: 70cqi;
}

.online {
	--MI-statusColor: var(--MI_THEME-success);
}

.away {
	--MI-statusColor: var(--MI_THEME-warn);
}

.busy,
.doNotDisturb {
	--MI-statusColor: var(--MI_THEME-error);
}

.plain {
	--MI-statusGradient: none;

	color: var(--MI-statusForeground, var(--MI_THEME-fgOnAccent));
	background: var(--MI-statusColor);
	background-image: var(--MI-statusGradient);

	&.online {
		--MI-statusColor: var(--MI-statusOnline, var(--MI_THEME-success));
		--MI-statusGradient: linear-gradient(var(--MI-statusOnlineStart), var(--MI-statusOnlineEnd));
	}

	&.away {
		--MI-statusColor: var(--MI-statusAway, var(--MI_THEME-fg));
		--MI-statusGradient: linear-gradient(var(--MI-statusAwayStart), var(--MI-statusAwayEnd));
	}

	&.busy,
	&.doNotDisturb {
		--MI-statusColor: var(--MI-statusBusy, var(--MI_THEME-error));
		--MI-statusGradient: linear-gradient(var(--MI-statusBusyStart), var(--MI-statusBusyEnd));
	}

	&.invisible {
		--MI-statusColor: var(--MI-statusInvisible, var(--MI_THEME-warn));
		--MI-statusGradient: linear-gradient(140deg, var(--MI-statusInvisibleStart), var(--MI-statusInvisibleEnd));
	}

	// 离线用纯灰色实心圆点，与在线的实心圆点同一形态，只靠颜色区分。
	&.offline,
	&.unknown {
		--MI-statusColor: var(--MI-statusOffline, var(--MI_THEME-fgTransparentWeak));
		--MI-statusGradient: none;
	}

	&.online > .glyph,
	&.offline > .glyph,
	&.unknown > .glyph {
		visibility: hidden;
	}
}
</style>

<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<SearchMarker path="/settings/deck" :label="i18n.ts.switchUi" :texts="[i18n.ts.default, i18n.ts.deck]" :keywords="['deck', 'ui']" icon="ti ti-columns" class="_gaps_m">
	<div :class="$style.layouts" role="group" :aria-label="i18n.ts.switchUi">
		<button
			v-for="(layout, name) in uiOptions" :key="name"
			type="button" class="_button" :class="$style.layout"
			:aria-pressed="layout.active"
			@click="!layout.active && layout.action()"
		>
			<span :class="$style.preview" :data-layout="name" aria-hidden="true">
				<span v-for="column in 3" :key="column"></span>
			</span>
			<span>{{ layout.text }}</span>
		</button>
	</div>

	<div v-if="uiOptions.deck.active" class="_gaps_m">
		<hr>

		<SearchMarker :keywords="['sync', 'profiles', 'devices']">
			<MkSwitch :modelValue="profilesSyncEnabled" @update:modelValue="changeProfilesSyncEnabled">
				<template #label><i class="ti ti-cloud-cog"></i> <SearchLabel>{{ i18n.ts._deck.enableSyncBetweenDevicesForProfiles }}</SearchLabel></template>
			</MkSwitch>
		</SearchMarker>

		<hr>

		<SearchMarker :keywords="['ui', 'root', 'page']">
			<MkPreferenceContainer k="deck.useSimpleUiForNonRootPages">
				<MkSwitch v-model="useSimpleUiForNonRootPages">
					<template #label><SearchLabel>{{ i18n.ts._deck.useSimpleUiForNonRootPages }}</SearchLabel></template>
				</MkSwitch>
			</MkPreferenceContainer>
		</SearchMarker>

		<SearchMarker :keywords="['default', 'navigation', 'behaviour', 'window']">
			<MkPreferenceContainer k="deck.navWindow">
				<MkSwitch v-model="navWindow">
					<template #label><SearchLabel>{{ i18n.ts.defaultNavigationBehaviour }}</SearchLabel>: {{ i18n.ts.openInWindow }}</template>
				</MkSwitch>
			</MkPreferenceContainer>
		</SearchMarker>

		<SearchMarker :keywords="['always', 'show', 'main', 'column']">
			<MkPreferenceContainer k="deck.alwaysShowMainColumn">
				<MkSwitch v-model="alwaysShowMainColumn">
					<template #label><SearchLabel>{{ i18n.ts._deck.alwaysShowMainColumn }}</SearchLabel></template>
				</MkSwitch>
			</MkPreferenceContainer>
		</SearchMarker>

		<SearchMarker :keywords="['post', 'form', 'channel', 'column']">
			<MkPreferenceContainer k="showFixedPostFormInChannel">
				<MkSwitch v-model="showFixedPostFormInChannel">
					<template #label><SearchLabel>{{ i18n.ts.showFixedPostFormInChannel }}</SearchLabel></template>
				</MkSwitch>
			</MkPreferenceContainer>
		</SearchMarker>

		<SearchMarker :keywords="['column', 'align']">
			<MkPreferenceContainer k="deck.columnAlign">
				<MkRadios
					v-model="columnAlign"
					:options="[
						{ value: 'left', label: i18n.ts.left },
						{ value: 'center', label: i18n.ts.center },
					]"
				>
					<template #label><SearchLabel>{{ i18n.ts._deck.columnAlign }}</SearchLabel></template>
				</MkRadios>
			</MkPreferenceContainer>
		</SearchMarker>

		<SearchMarker :keywords="['menu', 'position']">
			<MkPreferenceContainer k="deck.menuPosition">
				<MkRadios
					v-model="menuPosition"
					:options="[
						{ value: 'right', label: i18n.ts.right },
						{ value: 'bottom', label: i18n.ts.bottom },
					]"
				>
					<template #label><SearchLabel>{{ i18n.ts._deck.deckMenuPosition }}</SearchLabel></template>
				</MkRadios>
			</MkPreferenceContainer>
		</SearchMarker>

		<SearchMarker :keywords="['navbar', 'position']">
			<MkPreferenceContainer k="deck.navbarPosition">
				<MkRadios
					v-model="navbarPosition"
					:options="[
						{ value: 'left', label: i18n.ts.left },
						{ value: 'top', label: i18n.ts.top },
						{ value: 'bottom', label: i18n.ts.bottom },
					]"
				>
					<template #label><SearchLabel>{{ i18n.ts._deck.navbarPosition }}</SearchLabel></template>
				</MkRadios>
			</MkPreferenceContainer>
		</SearchMarker>

		<SearchMarker :keywords="['column', 'gap', 'margin']">
			<MkPreferenceContainer k="deck.columnGap">
				<MkRange v-model="columnGap" :min="3" :max="100" :step="1" :continuousUpdate="true">
					<template #label><SearchLabel>{{ i18n.ts._deck.columnGap }}</SearchLabel></template>
				</MkRange>
			</MkPreferenceContainer>
		</SearchMarker>

		<SearchMarker :keywords="['wallpaper']">
			<MkPreferenceContainer k="deck.wallpaper">
				<MkButton v-if="wallpaper == null" @click="setWallpaper"><SearchLabel>{{ i18n.ts.setWallpaper }}</SearchLabel></MkButton>
				<MkButton v-else @click="wallpaper = null">{{ i18n.ts.removeWallpaper }}</MkButton>
			</MkPreferenceContainer>
		</SearchMarker>
	</div>
</SearchMarker>
</template>

<script lang="ts" setup>
import { ref, watch } from 'vue';
import MkSwitch from '@/components/MkSwitch.vue';
import MkRadios from '@/components/MkRadios.vue';
import MkRange from '@/components/MkRange.vue';
import MkButton from '@/components/MkButton.vue';
import { i18n } from '@/i18n.js';
import { uiOptions } from '@/navbar.js';
import { definePage } from '@/page.js';
import { prefer } from '@/preferences.js';
import MkPreferenceContainer from '@/components/MkPreferenceContainer.vue';
import { selectFile } from '@/utility/drive.js';
import { suggestReload } from '@/utility/reload-suggest.js';

const navWindow = prefer.model('deck.navWindow');
const useSimpleUiForNonRootPages = prefer.model('deck.useSimpleUiForNonRootPages');
const alwaysShowMainColumn = prefer.model('deck.alwaysShowMainColumn');
const showFixedPostFormInChannel = prefer.model('showFixedPostFormInChannel');
const columnAlign = prefer.model('deck.columnAlign');
const columnGap = prefer.model('deck.columnGap');
const menuPosition = prefer.model('deck.menuPosition');
const navbarPosition = prefer.model('deck.navbarPosition');
const wallpaper = prefer.model('deck.wallpaper');

watch(wallpaper, () => {
	suggestReload();
});

function setWallpaper(ev: PointerEvent) {
	selectFile({
		anchorElement: ev.currentTarget ?? ev.target,
		multiple: false,
	}).then(file => {
		if (!file) return;
		wallpaper.value = file.url;
	});
}

const profilesSyncEnabled = ref(prefer.isSyncEnabled('deck.profiles'));

function changeProfilesSyncEnabled(value: boolean) {
	if (value) {
		prefer.enableSync('deck.profiles').then((res) => {
			if (res == null) return;
			if (res.enabled) profilesSyncEnabled.value = true;
		});
	} else {
		prefer.disableSync('deck.profiles');
		profilesSyncEnabled.value = false;
	}
}

definePage(() => ({
	title: i18n.ts.switchUi,
	icon: 'ti ti-columns',
}));
</script>

<style lang="scss" module>
.layouts {
	display: grid;
	grid-template-columns: repeat(2, minmax(0, 1fr));
	gap: 12px;
}

.layout {
	display: flex;
	flex-direction: column;
	align-items: center;
	gap: 12px;
	padding: 16px 8px;
	border: var(--MI-divider);
	border-radius: var(--MI-radius);
	overflow-wrap: anywhere;

	&:hover {
		border-color: var(--MI_THEME-accent);
	}

	&[aria-pressed="true"] {
		color: var(--MI_THEME-accent);
		background: var(--MI_THEME-accentedBg);
		border-color: currentColor;
		box-shadow: inset 0 0 0 1px currentColor;
		font-weight: bold;
	}
}

.preview {
	display: grid;
	grid-template-columns: repeat(3, 1fr);
	gap: 4px;
	width: min(144px, 90%);
	aspect-ratio: 1.8;

	> span {
		border-radius: 3px;
		background: color-mix(in srgb, currentColor 14%, transparent);

		&::before {
			content: '';
			display: block;
			width: 65%;
			height: 3px;
			margin: 8px auto 0;
			border-radius: 2px;
			background: currentColor;
			box-shadow: 0 7px, 0 14px;
			opacity: 0.3;
		}
	}

	&[data-layout="default"] {
		grid-template-columns: 1fr 3fr 1.5fr;
		grid-template-rows: 14% 1fr;

		&::before {
			content: '';
			grid-column: 1 / -1;
			border-radius: 3px;
			background: currentColor;
			opacity: 0.6;
		}
	}

	&[data-layout="deck"] > span {
		border-top: 9px solid color-mix(in srgb, currentColor 60%, transparent);
	}
}
</style>

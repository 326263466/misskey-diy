<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<Transition
	:enterActiveClass="$style.transition_zoom_enterActive"
	:leaveActiveClass="$style.transition_zoom_leaveActive"
	:enterFromClass="$style.transition_zoom_enterFrom"
	:leaveToClass="$style.transition_zoom_leaveTo"
	:moveClass="$style.transition_zoom_move"
	mode="out-in"
>
	<XGameDetailShell v-if="!gameStarted" game="bubble">
		<template #actions>
			<div :class="$style.setup">
				<h2 :class="$style.heading">{{ i18n.ts._gameDetail.startPlaying }}</h2>
				<MkSelect v-model="gameMode" :items="gameModeDef">
					<template #label>{{ i18n.ts._gameDetail.gameMode }}</template>
				</MkSelect>
				<MkButton primary large rounded full @click="start">{{ i18n.ts.start }}</MkButton>
				<div :class="$style.soundSettings">
					<MkSwitch v-model="mute">
						<template #label>{{ i18n.ts._mediaControls.mute }}</template>
					</MkSwitch>
				</div>
			</div>
		</template>

		<XGameDetailRules :rules="[
			i18n.ts._bubbleGame._howToPlay.section1,
			i18n.ts._bubbleGame._howToPlay.section2,
			i18n.ts._bubbleGame._howToPlay.section3,
		]">
			<template #footer>
				<div :class="$style.credits">
					<h3 :class="$style.creditHeading">{{ i18n.ts._bubbleGame.credits }}</h3>
					<p>{{ i18n.tsx._bubbleGame.illustrationCredit({ name: '@poteriri@misskey.io' }) }}</p>
					<p>BGM: @ys@misskey.design</p>
				</div>
			</template>
		</XGameDetailRules>

		<template #secondary>
			<h2 :class="$style.heading">{{ i18n.tsx.lastNDays({ n: 7 }) }} {{ i18n.ts.ranking }}</h2>
			<p :class="$style.rankingMode">{{ i18n.ts._bubbleGame._modes[gameMode] }}</p>
			<div :class="$style.rankingBody" :aria-busy="rankingState === 'loading'">
				<MkLoading v-if="rankingState === 'loading'" :class="$style.rankingState"/>
				<div v-else-if="rankingState === 'failed'" :class="$style.rankingState" role="status">
					<p>{{ i18n.ts._gameDetail.rankingFailed }}</p>
					<MkButton small rounded @click="rankingRefresh++">{{ i18n.ts.retry }}</MkButton>
				</div>
				<ol v-else-if="ranking.length" :class="$style.rankingList" role="list">
					<li v-for="(record, index) in ranking" :key="record.id" :class="$style.rankingRecord">
						<span :class="$style.position">{{ index + 1 }}</span>
						<span :class="$style.player">
							<MkAvatar v-if="record.user" :link="true" :class="$style.avatar" :user="record.user"/>
							<MkUserName v-if="record.user" :class="$style.userName" :user="record.user" :nowrap="true"/>
							<span v-else>{{ i18n.ts.unknown }}</span>
						</span>
						<b :class="$style.score">{{ record.score.toLocaleString() }} <span :class="$style.scoreUnit">{{ getScoreUnit(gameMode) }}</span></b>
					</li>
				</ol>
				<p v-else :class="$style.rankingState" role="status">{{ i18n.ts._gameDetail.rankingEmpty }}</p>
			</div>
		</template>
	</XGameDetailShell>
	<XGame v-else :gameMode="gameMode" :mute="mute" @end="onGameEnd"/>
</Transition>
</template>

<script lang="ts" setup>
import { ref, watch } from 'vue';
import * as Misskey from 'misskey-js';
import XGame from './drop-and-fusion.game.vue';
import XGameDetailShell from '@/pages/game-detail-shell.vue';
import XGameDetailRules from '@/pages/game-detail-rules.vue';
import { definePage } from '@/page.js';
import MkButton from '@/components/MkButton.vue';
import { i18n } from '@/i18n.js';
import { useMkSelect } from '@/composables/use-mkselect.js';
import MkSelect from '@/components/MkSelect.vue';
import MkSwitch from '@/components/MkSwitch.vue';
import { misskeyApiGet } from '@/utility/misskey-api.js';

const {
	model: gameMode,
	def: gameModeDef,
} = useMkSelect({
	items: [
		{ label: i18n.ts._bubbleGame._modes.normal, value: 'normal' },
		{ label: i18n.ts._bubbleGame._modes.square, value: 'square' },
		{ label: i18n.ts._bubbleGame._modes.yen, value: 'yen' },
		{ label: i18n.ts._bubbleGame._modes.sweets, value: 'sweets' },
	],
	initialValue: 'normal',
});
const gameStarted = ref(false);
const mute = ref(false);
const ranking = ref<Misskey.entities.BubbleGameRankingResponse>([]);
const rankingState = ref<'loading' | 'loaded' | 'failed'>('loading');
const rankingRefresh = ref(0);

watch([gameMode, rankingRefresh], async ([mode], _previous, onCleanup) => {
	let cancelled = false;
	onCleanup(() => { cancelled = true; });
	ranking.value = [];
	rankingState.value = 'loading';

	try {
		const records = await misskeyApiGet('bubble-game/ranking', { gameMode: mode });
		if (cancelled) return;
		ranking.value = records;
		rankingState.value = 'loaded';
	} catch {
		if (!cancelled) rankingState.value = 'failed';
	}
}, { immediate: true });

function getScoreUnit(gameMode: string) {
	return gameMode === 'normal' ? 'pt' :
		gameMode === 'square' ? 'pt' :
		gameMode === 'yen' ? '円' :
		gameMode === 'sweets' ? 'kcal' :
		'' as never;
}

function start() {
	gameStarted.value = true;
}

function onGameEnd() {
	gameStarted.value = false;
}

definePage(() => ({
	title: i18n.ts.bubbleGame,
	icon: 'ti ti-device-gamepad',
}));
</script>

<style lang="scss" module>
.transition_zoom_move,
.transition_zoom_enterActive,
.transition_zoom_leaveActive {
	transition: opacity 0.5s cubic-bezier(0,.5,.5,1), transform 0.5s cubic-bezier(0,.5,.5,1) !important;
}
.transition_zoom_enterFrom,
.transition_zoom_leaveTo {
	opacity: 0;
	transform: scale(0.8);
}

.heading {
	margin: 0;
	font-size: 1.08em;
	font-weight: 700;
	line-height: 1.5;
}

.setup {
	display: flex;
	flex-direction: column;
	gap: 22px;
}

.soundSettings {
	display: flex;
	flex-direction: column;
	gap: 10px;
	padding-top: 18px;
	border-top: var(--MI-divider);
}

.credits {
	font-size: 0.75em;
	line-height: 1.8;
	overflow-wrap: anywhere;

	p {
		margin: 2px 0 0;
		opacity: 0.65;
	}
}

.creditHeading {
	margin: 0 0 6px;
	font-size: 1em;
	font-weight: 600;
}

.rankingMode {
	margin: 4px 0 16px;
	font-size: 0.8em;
	line-height: 1.6;
	opacity: 0.65;
}

.rankingBody {
	min-height: 220px;
}

.rankingState {
	display: flex;
	flex-direction: column;
	align-items: center;
	justify-content: center;
	gap: 16px;
	box-sizing: border-box;
	min-height: 220px;
	margin: 0;
	padding: 24px 0;
	font-size: 0.85em;
	line-height: 1.8;
	text-align: center;
	color: var(--MI_THEME-fg);

	p {
		margin: 0;
		opacity: 0.7;
	}
}

.rankingList {
	display: flex;
	flex-direction: column;
	max-height: 320px;
	margin: 0;
	padding: 0 4px 0 0;
	list-style: none;
	overflow-y: auto;
	overscroll-behavior: contain;
	scrollbar-gutter: stable;
}

.rankingRecord {
	display: grid;
	grid-template-columns: 16px minmax(0, 1fr) auto;
	align-items: center;
	gap: 8px;
	min-height: 44px;
	font-size: 0.8em;

	& + & {
		border-top: var(--MI-divider);
	}
}

.position {
	font-size: 0.9em;
	font-weight: 600;
	font-variant-numeric: tabular-nums;
	text-align: center;
	opacity: 0.55;
}

.player {
	display: flex;
	align-items: center;
	gap: 7px;
	min-width: 0;
}

.avatar {
	flex-shrink: 0;
	width: 26px;
	height: 26px;
}

.userName {
	min-width: 0;
	overflow: hidden;
	text-overflow: ellipsis;
}

.score {
	font-variant-numeric: tabular-nums;
	white-space: nowrap;
}

.scoreUnit {
	font-size: 0.75em;
	font-weight: 400;
	opacity: 0.65;
}

@media (prefers-reduced-motion: reduce) {
	.transition_zoom_move,
	.transition_zoom_enterActive,
	.transition_zoom_leaveActive {
		transition: none !important;
	}

	.transition_zoom_enterFrom,
	.transition_zoom_leaveTo {
		transform: none;
	}
}
</style>

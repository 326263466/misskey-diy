<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<PageWithHeader hideHeader>
	<ul class="_pageBody" :class="$style.directory" :aria-label="i18n.ts.games">
		<li v-for="game in games" :key="game.id" :class="$style.item">
			<MkA :to="game.to" :class="[$style.card, $style[game.id]]" :aria-label="game.name">
				<XGameCardArt :game="game.id" :class="$style.art" aria-hidden="true"/>
				<div :class="$style.shade" aria-hidden="true"></div>
				<img :src="game.logo" :class="$style.logo" alt="" aria-hidden="true" decoding="async"/>
				<div :class="$style.content">
					<span :class="$style.mode">{{ game.mode }}</span>
					<h2 :class="$style.name">{{ game.name }}</h2>
					<p :class="$style.description">{{ game.description }}</p>
					<span :class="$style.action">{{ i18n.ts._games.play }}</span>
				</div>
			</MkA>
		</li>
	</ul>
</PageWithHeader>
</template>

<script lang="ts" setup>
import { i18n } from '@/i18n.js';
import { definePage } from '@/page.js';
import XGameCardArt from '@/pages/game-card-art.vue';

const games = [
	{
		id: 'bubble' as const,
		to: '/bubble-game',
		name: i18n.ts.bubbleGame,
		description: i18n.ts._games.bubbleGameDescription,
		mode: i18n.ts._games.singlePlayer,
		logo: '/client-assets/drop-and-fusion/logo.png',
	},
	{
		id: 'reversi' as const,
		to: '/reversi',
		name: i18n.ts._reversi.reversi,
		description: i18n.ts._games.reversiDescription,
		mode: i18n.ts._games.multiplayer,
		logo: '/client-assets/reversi/logo.png',
	},
];

definePage(() => ({
	title: i18n.ts.games,
	icon: 'ti ti-device-gamepad',
}));
</script>

<style lang="scss" module>
.directory {
	display: grid;
	grid-template-columns: repeat(2, minmax(0, 1fr));
	gap: calc(var(--MI-margin) * 1.25);
	margin: 0;
	padding-inline: 0;
	list-style: none;
}

.item {
	min-width: 0;
}

.card {
	--card-tint: var(--MI_THEME-accent);
	--card-surface: oklch(from var(--card-tint) .22 .04 h);
	--card-text: oklch(from var(--MI_THEME-fgOnAccent) .98 .004 h);
	position: relative;
	display: flex;
	flex-direction: column;
	justify-content: flex-end;
	width: 100%;
	min-width: 0;
	box-sizing: border-box;
	aspect-ratio: 6 / 5;
	min-height: 390px;
	overflow: hidden;
	isolation: isolate;
	border-radius: calc(var(--MI-radius) * 1.5);
	background: var(--card-surface);
	color: var(--card-text);
	box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--card-text) 10%, transparent), 0 8px 22px var(--MI_THEME-shadow);
	transition: transform .2s ease, box-shadow .2s ease;

	&:hover {
		color: var(--card-text);
		text-decoration: none;
	}
}

.reversi {
	--card-tint: var(--MI_THEME-success);
}

.card:focus-visible {
	outline: 2px solid var(--MI_THEME-focus);
	outline-offset: 3px;
}

.art {
	position: absolute;
	inset: 0;
	z-index: 0;
}

.shade {
	position: absolute;
	inset: 0;
	z-index: 1;
	background: linear-gradient(to top, var(--card-surface) 3%, color-mix(in srgb, var(--card-surface) 94%, transparent) 25%, transparent 72%);
	pointer-events: none;
}

.logo {
	position: absolute;
	inset: 20px auto auto 22px;
	z-index: 2;
	width: 132px;
	height: 66px;
	object-fit: contain;
	pointer-events: none;
}

.content {
	position: relative;
	z-index: 2;
	display: flex;
	flex-direction: column;
	align-items: flex-start;
	gap: 9px;
	min-width: 0;
	padding: 26px;
}

.mode {
	color: color-mix(in srgb, var(--card-text) 66%, transparent);
	font-size: .8rem;
	font-weight: 500;
	letter-spacing: .08em;
}

.name {
	max-width: 100%;
	margin: 0;
	font-size: clamp(1.5rem, 2.7cqw, 1.85rem);
	font-weight: 700;
	line-height: 1.25;
	letter-spacing: -.025em;
	overflow-wrap: anywhere;
}

.description {
	max-width: 34em;
	margin: 0;
	color: color-mix(in srgb, var(--card-text) 78%, transparent);
	font-size: .9rem;
	line-height: 1.6;
}

.action {
	display: inline-flex;
	align-items: center;
	justify-content: center;
	min-height: 42px;
	margin-top: 9px;
	padding: 0 23px;
	border-radius: calc(var(--MI-radius) * .75);
	background: var(--card-text);
	color: var(--card-surface);
	font-size: .875rem;
	font-weight: 600;
	line-height: 1.5;
}

@media (hover: hover) and (prefers-reduced-motion: no-preference) {
	.card:hover {
		transform: translateY(-4px);
		box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--card-text) 22%, transparent), 0 16px 32px var(--MI_THEME-shadow);
	}
}

@container (max-width: 620px) {
	.directory {
		grid-template-columns: minmax(0, 1fr);
		padding-top: var(--MI-margin);
		padding-inline: var(--MI-margin);
	}

	.card {
		min-height: 380px;
		aspect-ratio: 1 / 1;
	}

	.content { padding: 22px; }
	.logo { inset: 18px auto auto 20px; width: 120px; height: 60px; }
}

@media (prefers-reduced-motion: reduce) {
	.card { transition: none; }
}
</style>

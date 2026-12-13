<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<PageWithHeader hideHeader :class="$style.root">
	<ul class="_pageBody" :class="$style.directory" :aria-label="i18n.ts.games">
		<li v-for="game in games" :key="game.id" :class="$style.item">
			<MkA :to="game.to" :class="$style.card" :aria-label="game.name">
				<div :class="$style.iconBox" aria-hidden="true">
					<img :src="game.logo" :class="$style.logo" alt="" decoding="async"/>
				</div>
				<div :class="$style.content">
					<div :class="$style.head">
						<h2 :class="$style.name">{{ game.name }}</h2>
						<span :class="$style.mode">{{ game.mode }}</span>
					</div>
					<p :class="$style.description">{{ game.description }}</p>
					<span :class="$style.action">{{ i18n.ts._games.play }}<i class="ti ti-chevron-right" aria-hidden="true"></i></span>
				</div>
			</MkA>
		</li>
	</ul>
</PageWithHeader>
</template>

<script lang="ts" setup>
import { i18n } from '@/i18n.js';
import { definePage } from '@/page.js';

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
.root {
	min-width: 0;
	container: games-directory / inline-size;
}

.directory {
	display: grid;
	grid-template-columns: repeat(2, minmax(0, 1fr));
	gap: var(--MI-cardGap);
	margin: 0;
	list-style: none;
}

.item {
	min-width: 0;
}

.card {
	display: flex;
	align-items: flex-start;
	gap: 16px;
	width: 100%;
	height: 100%;
	min-width: 0;
	box-sizing: border-box;
	padding: var(--MI-cardPadding);
	border-radius: var(--MI-cardRadius);
	background: var(--MI_THEME-panel);
	color: var(--MI_THEME-fg);
	transition: box-shadow .18s ease;

	&:hover {
		box-shadow: 0 0 12px var(--MI_THEME-shadow);
		color: var(--MI_THEME-fg);
		text-decoration: none;

		.name {
			color: var(--MI_THEME-accent);
		}
	}

	&:focus-visible {
		outline: 2px solid var(--MI_THEME-focus);
		outline-offset: 2px;
	}
}

.iconBox {
	display: grid;
	place-items: center;
	flex-shrink: 0;
	width: 72px;
	height: 72px;
	padding: 10px;
	box-sizing: border-box;
	border-radius: calc(var(--MI-radius) * 1.25);
	background: var(--MI_THEME-panelHighlight);
}

.logo {
	display: block;
	width: 100%;
	height: 100%;
	object-fit: contain;
	pointer-events: none;
}

.content {
	display: flex;
	flex: 1;
	flex-direction: column;
	align-items: flex-start;
	gap: 6px;
	min-width: 0;
	height: 100%;
}

.head {
	display: flex;
	flex-wrap: wrap;
	align-items: center;
	gap: 8px;
	min-width: 0;
}

.name {
	max-width: 100%;
	margin: 0;
	color: var(--MI_THEME-fgHighlighted);
	font-size: 1.08rem;
	font-weight: 600;
	line-height: 1.4;
	overflow-wrap: anywhere;
	transition: color .15s ease;
}

.mode {
	padding: 1px 8px;
	border-radius: var(--MI-radius);
	background: var(--MI_THEME-panelHighlight);
	color: var(--MI_THEME-fgTransparentWeak);
	font-size: .85rem;
	line-height: 1.5;
}

.description {
	margin: 0;
	color: var(--MI_THEME-fgTransparent);
	font-size: .95rem;
	line-height: 1.55;
}

.action {
	display: inline-flex;
	align-items: center;
	gap: 4px;
	margin-top: auto;
	padding-top: 6px;
	color: var(--MI_THEME-accent);
	font-size: .92rem;
	font-weight: 500;
	line-height: 1.4;
}

@container games-directory (max-width: 640px) {
	.directory {
		grid-template-columns: minmax(0, 1fr);
	}
}

@media (prefers-reduced-motion: reduce) {
	.card,
	.name { transition: none; }
}
</style>

<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<PageWithHeader hideHeader :class="$style.page">
	<div class="_pageBody" :class="[$style.root, $style[game]]">
		<div :class="$style.layout">
			<nav :class="$style.navigation">
				<MkA to="/games" :class="$style.back">{{ i18n.ts._gameDetail.backToGames }}</MkA>
			</nav>
			<div :class="$style.columns">
				<section :class="$style.hero" :aria-label="gameInfo.name">
					<XGameCardArt :game="game" aria-hidden="true"/>
					<div :class="$style.shade" aria-hidden="true"></div>
					<img :src="gameInfo.logo" :class="$style.logo" alt="" aria-hidden="true" decoding="async"/>
					<div :class="$style.introduction">
						<span :class="$style.mode">{{ gameInfo.mode }}</span>
						<h1 :class="$style.title">{{ gameInfo.name }}</h1>
						<p :class="$style.description">{{ gameInfo.description }}</p>
					</div>
				</section>
				<div :class="$style.sidebar">
					<section :class="$style.actions">
						<slot name="actions"></slot>
					</section>
					<aside :class="$style.secondary">
						<slot name="secondary"></slot>
					</aside>
				</div>
				<section :class="$style.main">
					<slot></slot>
				</section>
			</div>
		</div>
	</div>
</PageWithHeader>
</template>

<script lang="ts" setup>
import { computed } from 'vue';
import { i18n } from '@/i18n.js';
import XGameCardArt from '@/pages/game-card-art.vue';

const props = defineProps<{
	game: 'bubble' | 'reversi';
}>();

const gameInfo = computed(() => props.game === 'bubble' ? {
	name: i18n.ts.bubbleGame,
	description: i18n.ts._games.bubbleGameDescription,
	mode: i18n.ts._games.singlePlayer,
	logo: '/client-assets/drop-and-fusion/logo.png',
} : {
	name: i18n.ts._reversi.reversi,
	description: i18n.ts._games.reversiDescription,
	mode: i18n.ts._games.multiplayer,
	logo: '/client-assets/reversi/logo.png',
});
</script>

<style lang="scss" module>
.page:global(._pageScrollable) {
	background: none;
}

.root {
	--detail-tint: var(--MI_THEME-accent);
	--detail-surface: oklch(from var(--detail-tint) .22 .04 h);
	--detail-text: oklch(from var(--MI_THEME-fgOnAccent) .98 .004 h);
}

.reversi {
	--detail-tint: var(--MI_THEME-success);
}

.layout {
	display: flex;
	flex-direction: column;
	gap: 22px;
	min-width: 0;
}

.navigation {
	display: flex;
	align-items: center;
	min-height: 28px;
}

.back {
	display: inline-flex;
	align-items: center;
	min-height: 32px;
	color: var(--MI_THEME-fgTransparentWeak);
	font-size: .85rem;
	font-weight: 500;

	&:hover { color: var(--MI_THEME-fg); }
	&:focus-visible {
		outline: 2px solid var(--MI_THEME-focus);
		outline-offset: 3px;
	}
}

.columns {
	display: grid;
	grid-template-columns: minmax(0, 1fr) 296px;
	grid-template-areas: "hero sidebar" "main sidebar";
	grid-template-rows: min-content auto;
	align-items: start;
	gap: 22px;
	min-width: 0;
}

.sidebar {
	grid-area: sidebar;
	display: flex;
	flex-direction: column;
	gap: 22px;
	min-width: 0;
}

.hero {
	grid-area: hero;
	position: relative;
	display: flex;
	align-items: flex-end;
	min-height: 350px;
	min-width: 0;
	box-sizing: border-box;
	overflow: clip;
	isolation: isolate;
	border: 1px solid color-mix(in srgb, var(--detail-text) 10%, transparent);
	border-radius: calc(var(--MI-radius) * 1.5);
	background: var(--detail-surface);
	color: var(--detail-text);
}

.shade {
	position: absolute;
	inset: 0;
	z-index: 1;
	background: linear-gradient(to top, var(--detail-surface) 2%, color-mix(in srgb, var(--detail-surface) 94%, transparent) 24%, transparent 75%);
	pointer-events: none;
}

.logo {
	position: absolute;
	inset: 24px auto auto 26px;
	z-index: 2;
	width: 132px;
	height: 66px;
	object-fit: contain;
	pointer-events: none;
}

.introduction {
	position: relative;
	z-index: 2;
	display: flex;
	flex-direction: column;
	align-items: flex-start;
	gap: 10px;
	min-width: 0;
	padding: 30px;
}

.mode {
	color: color-mix(in srgb, var(--detail-text) 68%, transparent);
	font-size: .78rem;
	font-weight: 500;
	letter-spacing: .08em;
}

.title {
	margin: 0;
	font-size: clamp(1.8rem, 3.2cqw, 2.5rem);
	line-height: 1.2;
	letter-spacing: -.03em;
	overflow-wrap: anywhere;
}

.description {
	max-width: 31em;
	margin: 0;
	color: color-mix(in srgb, var(--detail-text) 80%, transparent);
	font-size: .9rem;
	line-height: 1.7;
}

.actions,
.main,
.secondary {
	min-width: 0;
	padding: 24px;
	border: var(--MI-divider);
	border-radius: calc(var(--MI-radius) * 1.5);
	background: var(--MI_THEME-panel);
}

.main {
	grid-area: main;
}

@container (max-width: 820px) {
	.layout {
		gap: 18px;
	}

	.columns {
		display: flex;
		flex-direction: column;
		align-items: stretch;
		gap: 18px;
	}

	.sidebar {
		display: contents;
	}

	.hero {
		min-height: 310px;
		order: 0;
	}

	.actions,
	.main,
	.secondary {
		padding: 22px;
	}

	.actions {
		order: 1;
	}

	.main { order: 2; }
	.secondary { order: 3; }
}

@container (max-width: 620px) {
	.layout {
		padding: var(--MI-pageTopInset, 12px) var(--MI-margin) 0;
		gap: 14px;
	}

	.columns { gap: 18px; }
	.hero { min-height: 290px; }
	.introduction { padding: 24px; }
	.logo { inset: 18px auto auto 20px; width: 112px; height: 56px; }
	.title { font-size: 1.8rem; }
}
</style>

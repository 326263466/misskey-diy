<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<div :class="[$style.root, $style[game]]">
	<template v-if="game === 'bubble'">
		<div :class="$style.bubbleOrbit"></div>
		<div :class="$style.bubbleFrame">
			<img src="/client-assets/drop-and-fusion/frame-dark.svg" :class="$style.frameTexture" alt="" draggable="false"/>
			<div :class="$style.bubbleBowl">
				<span
					v-for="piece in bubblePieces"
					:key="piece.image"
					:class="$style.bubblePiece"
					:style="{ left: `${piece.x}%`, bottom: `${piece.y}%`, width: `${piece.size}%`, transform: `rotate(${piece.tilt}deg)` }"
				>
					<img :src="`/client-assets/drop-and-fusion/normal_monos/${piece.image}.png`" alt="" draggable="false" decoding="async"/>
				</span>
			</div>
		</div>
		<span :class="[$style.floatingPiece, $style.bubbleFloatFront]">
			<img src="/client-assets/drop-and-fusion/normal_monos/exploding_head.png" alt="" draggable="false" decoding="async"/>
		</span>
		<span :class="[$style.floatingPiece, $style.bubbleFloatBack]">
			<img src="/client-assets/drop-and-fusion/normal_monos/heart_suit.png" alt="" draggable="false" decoding="async"/>
		</span>
	</template>
	<template v-else>
		<div :class="$style.reversiHalo"></div>
		<div :class="$style.reversiBoard">
			<div :class="$style.reversiCells">
				<span v-for="cell in reversiCells" :key="cell.id" :class="[$style.reversiCell, { [$style.reversiCellAlternate]: cell.alternate }]">
					<img v-if="cell.stone !== '.'" :src="`/client-assets/reversi/stone_${cell.stone}.png`" alt="" draggable="false" decoding="async"/>
				</span>
			</div>
		</div>
		<span :class="[$style.floatingPiece, $style.reversiFloatBlack]">
			<img src="/client-assets/reversi/stone_b.png" alt="" draggable="false" decoding="async"/>
		</span>
		<span :class="[$style.floatingPiece, $style.reversiFloatWhite]">
			<img src="/client-assets/reversi/stone_w.png" alt="" draggable="false" decoding="async"/>
		</span>
	</template>
</div>
</template>

<script lang="ts" setup>
defineProps<{
	game: 'bubble' | 'reversi';
}>();

const bubblePieces = [
	{ image: 'smiling_face_with_hearts', x: -1, y: 1, size: 32, tilt: -12 },
	{ image: 'grinning_squinting_face', x: 28, y: 0, size: 35, tilt: 9 },
	{ image: 'smiling_face_with_sunglasses', x: 61, y: 0, size: 38, tilt: -10 },
	{ image: 'cold_face', x: 4, y: 23, size: 44, tilt: -8 },
	{ image: 'pleading_face', x: 53, y: 26, size: 37, tilt: 14 },
	{ image: 'zany_face', x: 28, y: 49, size: 39, tilt: -16 },
	{ image: 'face_with_open_mouth', x: 63, y: 68, size: 24, tilt: 10 },
];

const reversiCells = [
	'........',
	'...bw...',
	'..bbww..',
	'.bbwwbw.',
	'.bwbww..',
	'..bww...',
	'...wb...',
	'........',
].flatMap((row, y) => [...row].map((stone, x) => ({ id: y * 8 + x, stone, alternate: (x + y) % 2 === 0 })));
</script>

<style lang="scss" module>
.root {
	--art-shadow: oklch(from var(--MI_THEME-accent) 0.1 0.025 275 / 0.6);
	position: absolute;
	inset: 0;
	overflow: clip;
	pointer-events: none;
	user-select: none;
	isolation: isolate;

	img {
		display: block;
		width: 100%;
		height: 100%;
		object-fit: contain;
	}
}

.bubble {
	--art-light: oklch(from var(--MI_THEME-accent) 0.62 0.19 284 / 0.55);
	background: radial-gradient(ellipse at 74% 16%, var(--art-light), transparent 66%);
}

.bubbleOrbit {
	position: absolute;
	width: 80%;
	aspect-ratio: 1;
	right: -19%;
	top: -16%;
	border: 1px solid oklch(from var(--MI_THEME-accent) 0.72 0.12 288 / 0.22);
	border-radius: 50%;
	box-shadow: 0 0 0 28px oklch(from var(--MI_THEME-accent) 0.7 0.12 288 / 0.05);
}

.bubbleFrame {
	position: absolute;
	top: -14%;
	right: 5%;
	width: 57%;
	aspect-ratio: 3 / 4;
	border-radius: 10px;
	transform: perspective(900px) rotateX(8deg) rotateY(-12deg) rotateZ(11deg);
	box-shadow: 14px 22px 30px var(--art-shadow);
}

.frameTexture {
	position: absolute;
	inset: 0;
}

.bubbleBowl {
	position: absolute;
	left: 5.56%;
	top: 16.67%;
	width: 88.88%;
	height: 79.16%;
	overflow: clip;
}

.bubblePiece {
	position: absolute;
	aspect-ratio: 1;
	border-radius: 50%;
	box-shadow: 0 4px 7px var(--art-shadow);
}

.floatingPiece {
	position: absolute;
	aspect-ratio: 1;
	border-radius: 50%;
	box-shadow: 5px 15px 24px var(--art-shadow);
}

.bubbleFloatFront {
	left: 11%;
	top: 15%;
	width: 25%;
	transform: rotate(-18deg);
}

.bubbleFloatBack {
	right: -3%;
	top: 32%;
	width: 20%;
	transform: rotate(16deg);
}

.reversi {
	--art-light: oklch(from var(--MI_THEME-accent) 0.57 0.15 155 / 0.6);
	--board-edge: oklch(from var(--MI_THEME-warn) 0.3 0.055 64);
	--board-rim: oklch(from var(--MI_THEME-warn) 0.44 0.075 66);
	--board-dark: oklch(from var(--MI_THEME-accent) 0.23 0.055 156);
	--board-cell: oklch(from var(--MI_THEME-accent) 0.47 0.11 153);
	--board-cell-alt: oklch(from var(--MI_THEME-accent) 0.45 0.1 154);
	background: radial-gradient(ellipse at 75% 18%, var(--art-light), transparent 68%);
}

.reversiHalo {
	position: absolute;
	width: 82%;
	aspect-ratio: 1;
	top: -20%;
	right: -17%;
	border: 1px solid oklch(from var(--MI_THEME-accent) 0.78 0.1 155 / 0.2);
	border-radius: 50%;
}

.reversiBoard {
	position: absolute;
	right: -5%;
	top: -12%;
	width: 78%;
	aspect-ratio: 1;
	box-sizing: border-box;
	padding: 3.4%;
	border: 1px solid var(--board-rim);
	border-radius: 6%;
	background: linear-gradient(145deg, var(--board-rim), var(--board-edge));
	transform: perspective(950px) rotateX(35deg) rotateY(-8deg) rotateZ(-20deg);
	box-shadow:
		0 7px 0 var(--board-edge),
		10px 24px 34px var(--art-shadow),
		inset 0 1px 0 oklch(from var(--MI_THEME-warn) 0.7 0.065 64 / 0.6);
}

.reversiCells {
	display: grid;
	grid-template-columns: repeat(8, 1fr);
	gap: 1px;
	width: 100%;
	height: 100%;
	padding: 1px;
	box-sizing: border-box;
	border-radius: 2%;
	overflow: clip;
	background: var(--board-dark);
	box-shadow: inset 0 0 0 1px var(--board-dark);
}

.reversiCell {
	display: grid;
	place-items: center;
	min-width: 0;
	aspect-ratio: 1;
	background: var(--board-cell);

	img {
		width: 88%;
		height: 88%;
		border-radius: 50%;
		box-shadow: 1px 3px 3px var(--art-shadow);
	}
}

.reversiCellAlternate {
	background: var(--board-cell-alt);
}

.reversiFloatBlack {
	left: 12%;
	top: 17%;
	width: 19%;
	transform: perspective(300px) rotateX(14deg) rotateZ(15deg);
}

.reversiFloatWhite {
	right: 8%;
	top: 49%;
	width: 23%;
	transform: perspective(300px) rotateX(18deg) rotateZ(-12deg);
}
</style>

<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<span :class="[$style.root, $style[icon ?? 'add'], { [$style.animated]: prefer.s.animation }]" :data-custom-status-icon="icon ?? 'add'" aria-hidden="true">
	<i :class="[glyphs[icon ?? 'add'], $style.glyph]"></i>
</span>
</template>

<script lang="ts" setup>
import type { CustomStatusIcon } from '@/utility/status-icons.js';
import { prefer } from '@/preferences.js';

const glyphs = {
	add: 'ti ti-plus',
	coffee: 'ti ti-coffee',
	music: 'ti ti-music',
	gamepad: 'ti ti-device-gamepad-2',
	briefcase: 'ti ti-briefcase',
	book: 'ti ti-book',
	moon: 'ti ti-moon',
	heart: 'ti ti-heart',
	plane: 'ti ti-plane',
	food: 'ti ti-tools-kitchen-2',
	home: 'ti ti-home',
	pet: 'ti ti-paw',
	code: 'ti ti-code',
	focus: 'ti ti-focus-2',
	film: 'ti ti-movie',
	car: 'ti ti-car',
	vacation: 'ti ti-beach',
	exercise: 'ti ti-barbell',
	sun: 'ti ti-sun',
	cloud: 'ti ti-cloud',
	battery: 'ti ti-battery-charging',
	chat: 'ti ti-message-circle',
	celebrate: 'ti ti-confetti',
	gift: 'ti ti-gift',
	handshake: 'ti ti-heart-handshake',
} satisfies Record<CustomStatusIcon | 'add', string>;

defineProps<{
	icon?: CustomStatusIcon | null;
}>();
</script>

<style lang="scss" module>
.root {
	--MI-customStatusStart: var(--MI-statusCustomStart);
	--MI-customStatusEnd: var(--MI-statusCustomEnd);

	display: inline-flex;
	flex-shrink: 0;
	align-items: center;
	justify-content: center;
	width: var(--MI-statusIconSize, 1em);
	aspect-ratio: 1;
	container-type: inline-size;
	border-radius: 50%;
	background-color: var(--MI-customStatusEnd);
	background-image: linear-gradient(var(--MI-customStatusStart), var(--MI-customStatusEnd));
	color: var(--MI-statusForeground);
	vertical-align: middle;
	line-height: 1;
	pointer-events: none;
}

.glyph {
	width: 70cqi;
	height: 70cqi;
	font-size: 70cqi;
}

.coffee {
	--MI-customStatusStart: var(--MI-statusCoffeeStart);
	--MI-customStatusEnd: var(--MI-statusCoffeeEnd);
}

.music {
	--MI-customStatusStart: var(--MI-statusMusicStart);
	--MI-customStatusEnd: var(--MI-statusMusicEnd);
}

.gamepad {
	--MI-customStatusStart: var(--MI-statusGamepadStart);
	--MI-customStatusEnd: var(--MI-statusGamepadEnd);
}

.briefcase {
	--MI-customStatusStart: var(--MI-statusBriefcaseStart);
	--MI-customStatusEnd: var(--MI-statusBriefcaseEnd);
}

.book {
	--MI-customStatusStart: var(--MI-statusBookStart);
	--MI-customStatusEnd: var(--MI-statusBookEnd);
}

.moon {
	--MI-customStatusStart: var(--MI-statusMoonStart);
	--MI-customStatusEnd: var(--MI-statusMoonEnd);
}

.heart {
	--MI-customStatusStart: var(--MI-statusHeartStart);
	--MI-customStatusEnd: var(--MI-statusHeartEnd);
}

.plane {
	--MI-customStatusStart: var(--MI-statusPlaneStart);
	--MI-customStatusEnd: var(--MI-statusPlaneEnd);
}

.food {
	--MI-customStatusStart: var(--MI-statusInvisibleStart);
	--MI-customStatusEnd: var(--MI-statusInvisibleEnd);
}

.home {
	--MI-customStatusStart: var(--MI-statusBookStart);
	--MI-customStatusEnd: var(--MI-statusBookEnd);
}

.pet {
	--MI-customStatusStart: var(--MI-statusCoffeeStart);
	--MI-customStatusEnd: var(--MI-statusCoffeeEnd);
}

.code {
	--MI-customStatusStart: var(--MI-statusGamepadStart);
	--MI-customStatusEnd: var(--MI-statusGamepadEnd);
}

.focus {
	--MI-customStatusStart: var(--MI-statusMoonStart);
	--MI-customStatusEnd: var(--MI-statusMoonEnd);
}

.film {
	--MI-customStatusStart: var(--MI-statusMusicStart);
	--MI-customStatusEnd: var(--MI-statusMusicEnd);
}

.car {
	--MI-customStatusStart: var(--MI-statusBriefcaseStart);
	--MI-customStatusEnd: var(--MI-statusBriefcaseEnd);
}

.vacation {
	--MI-customStatusStart: var(--MI-statusInvisibleStart);
	--MI-customStatusEnd: var(--MI-statusInvisibleEnd);
}

.exercise {
	--MI-customStatusStart: var(--MI-statusBookStart);
	--MI-customStatusEnd: var(--MI-statusBookEnd);
}

.sun {
	--MI-customStatusStart: var(--MI-statusSunStart);
	--MI-customStatusEnd: var(--MI-statusSunEnd);
}

.cloud {
	--MI-customStatusStart: var(--MI-statusAwayStart);
	--MI-customStatusEnd: var(--MI-statusAwayEnd);
}

.battery {
	--MI-customStatusStart: var(--MI-statusBookStart);
	--MI-customStatusEnd: var(--MI-statusBookEnd);
}

.chat {
	--MI-customStatusStart: var(--MI-statusPlaneStart);
	--MI-customStatusEnd: var(--MI-statusPlaneEnd);
}

.celebrate {
	--MI-customStatusStart: var(--MI-statusSunStart);
	--MI-customStatusEnd: var(--MI-statusSunEnd);
}

.gift {
	--MI-customStatusStart: var(--MI-statusHeartStart);
	--MI-customStatusEnd: var(--MI-statusHeartEnd);
}

.handshake {
	--MI-customStatusStart: var(--MI-statusCoffeeStart);
	--MI-customStatusEnd: var(--MI-statusCoffeeEnd);
}

// 只移动现成图标，尊重全局动画开关和减少动态效果偏好。
@media (prefers-reduced-motion: no-preference) {
	.animated:not([data-custom-status-icon="add"]) {
		.glyph {
			animation: statusSway 4s ease-in-out infinite;
		}

		&.coffee .glyph,
		&.battery .glyph,
		&.book .glyph,
		&.focus .glyph,
		&.moon .glyph,
		&.vacation .glyph {
			animation: none;
		}

		&.car .glyph {
			animation: statusDrive 2.8s ease-in-out infinite;
		}

		&.plane .glyph {
			animation: statusTakeoff 3.6s ease-in-out infinite;
		}

		&.exercise .glyph {
			animation: statusLift 3s ease-in-out infinite;
		}
	}
}

@keyframes statusSway {
	0%, 100% { transform: rotate(0); }
	30% { transform: rotate(-7deg); }
	65% { transform: rotate(5deg); }
}

@keyframes statusDrive {
	0%, 100% { transform: translate(0, 0); }
	30% { transform: translate(-3cqi, -1cqi); }
	65% { transform: translate(3cqi, -2cqi); }
}

@keyframes statusTakeoff {
	0%, 100% { transform: translate(0, 0); }
	50% { transform: translate(4cqi, -6cqi); }
}

@keyframes statusLift {
	0%, 100% { transform: translateY(0); }
	50% { transform: translateY(-5cqi); }
}
</style>
